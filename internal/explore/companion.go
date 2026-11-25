package explore

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/koraai/koraai/internal/ports"
)

// Service is the explorer: the profile, and the companion that drives it.
type Service struct {
	// Profile is the starting profile; Current() is the one in use, which
	// SetProfile replaces (e.g. once a supplier's hotels are mapped).
	Profile   *Profile
	Model     ports.ModelProvider // nil = rule-based companion only
	Guard     ports.Guard         // nil = no input guard
	ModelName string
	Fallback  string
	Effort    string
	Log       *slog.Logger

	// Hotels is the bookable inventory mapped onto the map hotels (nil = off).
	Hotels ports.HotelInventory
	// PriceIncreasePct lets a prebook substitute a dearer rate up to this
	// much; the user is told when it does.
	PriceIncreasePct int
	// Currency for supplier rates (the market display currency).
	Currency string

	mu        sync.Mutex
	downUntil time.Time // after a model failure, answer by rules for a while
	cur       atomic.Pointer[Profile]
}

// Current is the profile in use.
func (s *Service) Current() *Profile {
	if p := s.cur.Load(); p != nil {
		return p
	}
	return s.Profile
}

// SetProfile replaces the profile in use, safely for concurrent readers.
func (s *Service) SetProfile(p *Profile) { s.cur.Store(p) }

// modelCooldown keeps the companion snappy while the model is unavailable
// (quota, outage): rules answer at once instead of waiting on retries.
const modelCooldown = 2 * time.Minute

// Turn is one line of the companion conversation the client keeps.
type Turn struct {
	Role string `json:"role"` // user | companion
	Text string `json:"text"`
}

// TurnInput is one message to the companion.
type TurnInput struct {
	City    string `json:"city"`
	Message string `json:"message"`
	Locale  string `json:"locale"`
	// Focus is the place or hotel the traveller has selected, if any.
	Focus   string `json:"focus,omitempty"`
	History []Turn `json:"history,omitempty"`
}

// Suggestion is a follow-up chip: a message for the companion, or a command
// the client runs directly (no model).
type Suggestion struct {
	Label   string   `json:"label"`
	Message string   `json:"message,omitempty"`
	Command *Command `json:"command,omitempty"`
}

// Event is one NDJSON line of a turn.
type Event struct {
	Type string `json:"type"` // thinking | action | say.delta | say | suggestions | done | error
	Data any    `json:"data,omitempty"`
}

// Typed errors for the handler.
var (
	ErrBlocked     = errors.New("blocked by guardrail")
	ErrBadMessage  = errors.New("message must be 1 to 500 characters")
	ErrUnknownCity = errors.New("unknown city")
	errUngrounded  = errors.New("no grounded answer")
)

const (
	maxToolCalls = 4
	maxHistory   = 8
)

// Resolve runs commands without the model (clicks in the explorer).
func (s *Service) Resolve(cmds []Command, locale string) ([]Action, string, []Suggestion, error) {
	var acts []Action
	var says []string
	for _, c := range cmds {
		a, _, say, err := s.Current().Exec(c, locale)
		if err != nil {
			return nil, "", nil, err
		}
		acts = append(acts, a)
		if say != "" {
			says = append(says, say)
		}
	}
	return acts, strings.Join(says, " "), s.suggest(acts, "", locale), nil
}

// Turn answers one message. Actions stream out as soon as they are
// resolved, then the companion's words, sentence by sentence; every number
// it says must come from a tool result (otherwise the sentence is dropped
// and the templated line stands in).
func (s *Service) Turn(ctx context.Context, in TurnInput, emit func(Event)) error {
	msg := strings.TrimSpace(in.Message)
	if n := len([]rune(msg)); n == 0 || n > 500 {
		return ErrBadMessage
	}
	if _, ok := s.Current().City(in.City); !ok {
		return ErrUnknownCity
	}
	if in.Locale != "id" {
		in.Locale = "en"
	}
	if s.Guard != nil {
		res, err := s.Guard.Inbound(ctx, ports.GuardInbound{System: "Rihla 3D explorer companion", Messages: []ports.GuardMessage{{Role: "user", Content: msg}}})
		if errors.Is(err, ports.ErrGuardBlocked) {
			return ErrBlocked
		}
		if err != nil {
			return fmt.Errorf("%w: guard unavailable", ErrBlocked) // fail closed at the input
		}
		if len(res.Messages) > 0 {
			msg = res.Messages[len(res.Messages)-1].Content
		}
	}
	in.Message = msg
	emit(Event{Type: "thinking"})

	s.mu.Lock()
	down := time.Now().Before(s.downUntil)
	s.mu.Unlock()
	if s.Model == nil || down {
		return s.ruleTurn(in, emit)
	}
	if err := s.modelTurn(ctx, in, emit); err != nil {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if !errors.Is(err, errUngrounded) {
			s.mu.Lock()
			s.downUntil = time.Now().Add(modelCooldown)
			s.mu.Unlock()
		}
		s.log().Warn("explore companion: model failed; rule-based answer", "err", err)
		return s.ruleTurn(in, emit)
	}
	return nil
}

func (s *Service) log() *slog.Logger {
	if s.Log != nil {
		return s.Log
	}
	return slog.Default()
}

// ruleTurn answers without a model: intent rules over the profile.
func (s *Service) ruleTurn(in TurnInput, emit func(Event)) error {
	cmds := s.Current().Intent(in.Message, in.City, in.Focus, in.Locale)
	var acts []Action
	var says []string
	for _, c := range cmds {
		a, _, say, err := s.Current().Exec(c, in.Locale)
		if err != nil {
			continue
		}
		acts = append(acts, a)
		emit(Event{Type: "action", Data: a})
		if say != "" {
			says = append(says, say)
		}
	}
	text := strings.Join(says, " ")
	if text == "" {
		text = t3(in.Locale,
			"I can fly you to any landmark, draw a walking route, show what's within 1 km of a hotel, or take you on a guided tour. Try one of the suggestions below.",
			"Saya bisa membawa Anda ke landmark mana pun, menggambar rute jalan kaki, menunjukkan apa saja dalam 1 km dari hotel, atau mengajak tur berpemandu. Coba salah satu saran di bawah.")
	}
	emit(Event{Type: "say.delta", Data: map[string]string{"text": text}})
	emit(Event{Type: "say", Data: map[string]string{"text": text}})
	emit(Event{Type: "suggestions", Data: s.suggest(acts, in.City, in.Locale)})
	emit(Event{Type: "done", Data: map[string]any{"mode": "rules"}})
	return nil
}

func (s *Service) modelTurn(ctx context.Context, in TurnInput, emit func(Event)) error {
	ctx, cancel := context.WithTimeout(ctx, 45*time.Second)
	defer cancel()
	instr := s.instructions()
	input := s.input(in)
	// The first call decides the actions; if the model is slow or out of
	// quota, the rules answer instead of keeping the traveller waiting.
	planCtx, cancelPlan := context.WithTimeout(ctx, 15*time.Second)
	defer cancelPlan()
	gen, err := s.Model.Generate(planCtx, ports.GenerateRequest{
		Role: "companion", Model: s.ModelName, FallbackModel: s.Fallback, Instructions: instr, Input: input,
		Tools: companionTools, ParallelTools: true, MaxOutputTokens: 1200, ReasoningEffort: s.Effort, CacheKey: "explore-companion-v1",
	})
	if err != nil {
		return err
	}
	allowed := numbersIn(in.Message)
	s.catalogueNumbers(allowed)
	var acts []Action
	var says []string
	calls := gen.ToolCalls
	if len(calls) > maxToolCalls {
		calls = calls[:maxToolCalls]
	}
	// The results go back as one plain message: the speaking call has no
	// tools, so it cannot move the map again or loop.
	var res strings.Builder
	res.WriteString("[map actions done — results]\n")
	for _, c := range calls {
		out := s.runTool(c, in, &acts, &says, emit)
		addNumbers(allowed, out)
		fmt.Fprintf(&res, "%s → %s\n", c.Name, out)
	}
	// Safety net: what the traveller plainly asked for (a route, a ring,
	// hotels, a price, a tour, the walk) happens even if the model forgot
	// the tool, so the companion never talks about an action it did not take.
	for _, c := range s.Current().Intent(in.Message, in.City, in.Focus, in.Locale) {
		onlyScene := !covered(acts, "fly") && len(acts) == countTypes(acts, "city", "time")
		if (!netOps[c.Op] && !(c.Op == "fly" && onlyScene)) || covered(acts, c.Op) {
			continue
		}
		a, digest, say, err := s.Current().Exec(c, in.Locale)
		if err != nil {
			continue
		}
		acts = append(acts, a)
		if say != "" {
			says = append(says, say)
		}
		emit(Event{Type: "action", Data: a})
		b, _ := json.Marshal(digest)
		addNumbers(allowed, string(b))
		fmt.Fprintf(&res, "%s → %s\n", c.Op, b)
	}
	speak := func(text *string) *grounder {
		return newGrounder(allowed, s.cleaner(), func(sentence string) {
			*text += sentence
			emit(Event{Type: "say.delta", Data: map[string]string{"text": sentence}})
		})
	}
	if len(acts) == 0 {
		// A plain answer (a question about a place, a greeting).
		text := ""
		ground := speak(&text)
		ground.write(gen.Text)
		ground.flush()
		if strings.TrimSpace(text) == "" {
			return errUngrounded
		}
		s.finish(in, strings.TrimSpace(text), nil, nil, ground.dropped, emit)
		return nil
	}
	var done []string
	for _, a := range acts {
		done = append(done, s.describe(a, in.Locale))
	}
	fmt.Fprintf(&res, "\nOn screen now: %s. First answer what the traveller actually asked, in their terms, then speak about exactly these and nothing else: no tool calls, no claims of other actions, no lists, no ids or field names, at most three short sentences. Numbers only from these results.", strings.Join(done, ", "))
	input = append(input, ports.Message(ports.RoleUser, res.String()))
	text := ""
	ground := speak(&text)
	_, err = s.Model.Stream(ctx, ports.GenerateRequest{
		Role: "companion", Model: s.ModelName, FallbackModel: s.Fallback, Instructions: instr, Input: input,
		MaxOutputTokens: 900, ReasoningEffort: s.Effort, CacheKey: "explore-companion-v1",
	}, ground.write)
	ground.flush()
	if err != nil && text == "" {
		s.log().Warn("explore companion: speaking call failed; templated lines", "err", err)
	}
	s.finish(in, strings.TrimSpace(text), acts, says, ground.dropped, emit)
	return nil
}

// netOps are the requests the rule safety net may add to a model turn.
var netOps = map[string]bool{"route": true, "radius": true, "hotels": true, "food": true, "handoff": true, "tour": true, "walk": true}

// describe says in words what an action put on screen, for the speaking call.
func (s *Service) describe(a Action, locale string) string {
	switch a.Type {
	case "fly":
		if pt, ok := s.Current().Point(a.Target, locale); ok {
			return "the camera and you over " + pt.Name
		}
		return "the camera on a new place"
	case "route":
		return "a " + a.Mode + " route drawn from " + a.From.Name + " to " + a.To.Name
	case "radius":
		return fmt.Sprintf("a %d m ring around %s", a.RadiusM, a.Center.Name)
	case "hotels":
		return fmt.Sprintf("%d hotels marked on the map", len(a.IDs))
	case "pois":
		return fmt.Sprintf("%d places to eat marked on the map", len(a.IDs))
	case "handoff":
		return "a button to open the trip planner, which will price it (nothing priced yet)"
	case "tour":
		return "a guided tour starting"
	case "walk":
		return "the 3D walk at Mount Uhud opening"
	case "city":
		return "the view switched to " + a.City
	case "time":
		return "the light set to " + a.Time
	}
	return a.Type
}

func countTypes(acts []Action, types ...string) int {
	n := 0
	for _, a := range acts {
		for _, t := range types {
			if a.Type == t {
				n++
			}
		}
	}
	return n
}

func covered(acts []Action, op string) bool {
	if op == "food" {
		op = "pois"
	}
	for _, a := range acts {
		if a.Type == op {
			return true
		}
	}
	return false
}

// cleaner strips what must never reach the traveller: catalogue ids and
// tool names, markdown emphasis and list bullets.
func (s *Service) cleaner() func(string) string {
	names := map[string]bool{}
	for _, t := range companionTools {
		names[t.Name] = true
	}
	for _, p := range s.Current().Places {
		names[p.ID] = true
	}
	for _, h := range s.Current().Hotels {
		names[h.ID] = true
	}
	for _, t := range s.Current().Tours {
		names[t.ID] = true
	}
	return func(x string) string {
		x = parenRe.ReplaceAllStringFunc(x, func(m string) string {
			if names[strings.Trim(strings.TrimSpace(m), "()")] {
				return ""
			}
			return m
		})
		x = toolRe.ReplaceAllStringFunc(x, func(m string) string {
			if names[m] {
				return ""
			}
			return m
		})
		x = fieldRe.ReplaceAllString(x, "")
		x = strings.NewReplacer("**", "", "__", "", "`", "").Replace(x)
		return bulletRe.ReplaceAllString(x, "$1")
	}
}

var (
	parenRe  = regexp.MustCompile(`\s*\([a-z0-9_-]+\)`)
	toolRe   = regexp.MustCompile(`\b[a-z]+_[a-z_]+\b`)
	fieldRe  = regexp.MustCompile(`\s*\((?:[a-z_]+:\s*[^)]*,?\s*)+\)`)
	bulletRe = regexp.MustCompile(`(^|\n)[ \t]*([-*•]|\d+[.)])[ \t]+`)
)

// catalogueNumbers are the figures the prompt itself carries (hotel walks,
// tower heights): code-provided, so the companion may repeat them.
func (s *Service) catalogueNumbers(m map[float64]bool) {
	for _, h := range s.Current().Hotels {
		addNumbers(m, strconv.Itoa(h.WalkM))
	}
	for _, p := range s.Current().Places {
		if p.Height > 0 {
			addNumbers(m, strconv.Itoa(int(p.Height)))
		}
	}
}

func (s *Service) finish(in TurnInput, text string, acts []Action, says []string, dropped int, emit func(Event)) {
	if text == "" {
		// The model said nothing usable: the templated lines speak instead.
		text = strings.Join(firstStrings(says, 2), " ")
		if text == "" {
			text = t3(in.Locale, "Here you are.", "Silakan.")
		}
		emit(Event{Type: "say.delta", Data: map[string]string{"text": text}})
	}
	if dropped > 0 {
		s.log().Info("explore companion: ungrounded sentences dropped", "count", dropped)
	}
	emit(Event{Type: "say", Data: map[string]string{"text": text}})
	emit(Event{Type: "suggestions", Data: s.suggest(acts, in.City, in.Locale)})
	emit(Event{Type: "done", Data: map[string]any{"mode": "model"}})
}

// runTool maps a tool call to a command, executes it and returns the
// model-facing output. Failures are structured so the model can recover.
func (s *Service) runTool(c ports.ToolCall, in TurnInput, acts *[]Action, says *[]string, emit func(Event)) string {
	var a struct {
		Target   string   `json:"target"`
		Zoom     string   `json:"zoom"`
		From     string   `json:"from"`
		To       string   `json:"to"`
		Mode     string   `json:"mode"`
		Center   string   `json:"center"`
		RadiusM  int      `json:"radius_m"`
		City     string   `json:"city"`
		MaxWalkM int      `json:"max_walk_m"`
		MinStars int      `json:"min_stars"`
		Area     string   `json:"area"`
		Limit    int      `json:"limit"`
		Tour     string   `json:"tour"`
		Zone     string   `json:"zone"`
		Time     string   `json:"time"`
		Prompt   string   `json:"prompt"`
		Label    string   `json:"label"`
		IDs      []string `json:"ids"`
		Near     string   `json:"near"`
		Name     string   `json:"name"`
		Cuisine  string   `json:"cuisine"`
		Budget   string   `json:"budget"`
		Query    string   `json:"query"`
	}
	if err := json.Unmarshal(c.Arguments, &a); err != nil {
		return `{"ok":false,"error":"arguments must be a JSON object matching the schema"}`
	}
	var cmd Command
	switch c.Name {
	case "show_place":
		cmd = Command{Op: "fly", Target: a.Target, Zoom: a.Zoom}
	case "show_route":
		cmd = Command{Op: "route", From: a.From, To: a.To, Mode: a.Mode}
	case "show_radius":
		cmd = Command{Op: "radius", Target: a.Center, RadiusM: a.RadiusM}
	case "find_hotels":
		city := a.City
		if city == "" {
			city = in.City
		}
		cmd = Command{Op: "hotels", City: city, MaxWalkM: a.MaxWalkM, MinStars: a.MinStars, Area: a.Area, Limit: a.Limit, Label: a.Label,
			Target: a.Near, Query: a.Name, RadiusM: a.RadiusM}
	case "find_food":
		cmd = Command{Op: "food", City: in.City, Target: a.Near, Cuisine: a.Cuisine, Band: a.Budget, RadiusM: a.RadiusM, Limit: a.Limit, Label: a.Label}
	case "search_place":
		cmd = Command{Op: "search", City: in.City, Query: a.Query}
	case "switch_view":
		cmd = Command{Op: "city", City: a.City}
	case "set_time":
		cmd = Command{Op: "time", Time: a.Time}
	case "start_tour":
		cmd = Command{Op: "tour", Tour: a.Tour}
	case "start_walk":
		cmd = Command{Op: "walk", Zone: a.Zone}
	case "offer_planning":
		cmd = Command{Op: "handoff", Prompt: a.Prompt, Label: a.Label}
	case "highlight":
		cmd = Command{Op: "highlight", Target: strings.Join(a.IDs, ","), Label: a.Label}
	default:
		return `{"ok":false,"error":"unknown tool"}`
	}
	act, digest, say, err := s.Current().Exec(cmd, in.Locale)
	if err != nil {
		b, _ := json.Marshal(map[string]any{"ok": false, "error": err.Error(), "hint": "use only ids from the catalogue"})
		return string(b)
	}
	*acts = append(*acts, act)
	if say != "" {
		*says = append(*says, say)
	}
	emit(Event{Type: "action", Data: act})
	b, _ := json.Marshal(digest)
	return string(b)
}

func (s *Service) input(in TurnInput) []ports.InputItem {
	var items []ports.InputItem
	h := in.History
	if len(h) > maxHistory {
		h = h[len(h)-maxHistory:]
	}
	for _, t := range h {
		text := strings.TrimSpace(t.Text)
		if text == "" {
			continue
		}
		if r := []rune(text); len(r) > 600 {
			text = string(r[:600])
		}
		role := ports.RoleUser
		if t.Role == "companion" {
			role = ports.RoleAssistant
		}
		items = append(items, ports.Message(role, text))
	}
	ctxLine := "Current view: " + in.City
	if c, ok := s.Current().City(in.City); ok {
		ctxLine += " (" + c.Name.EN + ")"
	}
	if pt, ok := s.Current().Point(in.Focus, "en"); ok {
		ctxLine += fmt.Sprintf(". Selected on the map: %s (%s, id %s)", pt.Name, pt.Kind, pt.ID)
	}
	lang := "English"
	if in.Locale == "id" {
		lang = "Indonesian"
	}
	ctxLine += ". Reply in " + lang + "."
	items = append(items, ports.Message(ports.RoleUser, "[context] "+ctxLine+"\n\n"+in.Message))
	return items
}

// instructions is the stable prompt prefix: the role, the rules and the
// whole catalogue (cache-friendly: it does not change between turns).
func (s *Service) instructions() string {
	var b strings.Builder
	b.WriteString(companionPrompt)
	b.WriteString("\n\n## Catalogue (use only these ids)\n")
	for _, c := range s.Current().Cities {
		fmt.Fprintf(&b, "\n### %s — %s\n", c.ID, c.Name.EN)
		for _, p := range s.Current().Places {
			if p.City != c.ID {
				continue
			}
			approx := ""
			if p.Approx {
				approx = ", approximate position"
			}
			walk := ""
			if p.Walk != "" {
				walk = ", walkable in 3D: " + p.Walk
			}
			fmt.Fprintf(&b, "- %s: %s (%s%s%s)\n", p.ID, p.Name.EN, p.Kind, approx, walk)
		}
		var areas []string
		for _, a := range s.Current().Areas {
			if a.City == c.ID {
				areas = append(areas, a.Name)
			}
		}
		if len(areas) > 0 {
			fmt.Fprintf(&b, "Hotel areas: %s\n", strings.Join(areas, "; "))
		}
		hotels, food, parks := 0, 0, 0
		for _, h := range s.Current().Hotels {
			if h.City == c.ID {
				hotels++
			}
		}
		for _, x := range s.Current().Pois {
			if x.City == c.ID {
				switch {
				case isFood(x.Kind):
					food++
				case x.Kind == "park":
					parks++
				}
			}
		}
		if hotels+food+parks > 0 {
			fmt.Fprintf(&b, "Real places on the map (OpenStreetMap): %d hotels, %d places to eat, %d parks — find them with find_hotels, find_food or search_place; their ids come from those results.\n", hotels, food, parks)
		}
	}
	b.WriteString("\nTours: ")
	for i, t := range s.Current().Tours {
		if i > 0 {
			b.WriteString("; ")
		}
		fmt.Fprintf(&b, "%s (%s, %s)", t.ID, t.City, t.Title.EN)
	}
	b.WriteString("\nWalkable 3D zones: ")
	for _, w := range s.Current().Walks {
		fmt.Fprintf(&b, "%s (%s) ", w.ID, w.Title.EN)
	}
	b.WriteString("\nCurated paths: ")
	for _, p := range s.Current().Paths {
		fmt.Fprintf(&b, "%s→%s by %s; ", p.From, p.To, p.Mode)
	}
	return b.String()
}

const companionPrompt = `You are Rihla, a warm travel companion who flies with the traveller over a live 3D map of Makkah, Madinah and the Hijaz. You are not a chatbot in a box: you move the map. Whenever showing helps, call the tools — fly to the place, draw the route, ring the radius, mark the hotels — then speak briefly about what is now on screen.

Rules:
- Act first: every turn calls at least one tool. If the traveller asks for several things (a route and a radius, say), call every matching tool in the same turn.
- Use only ids from the catalogue or from earlier tool results (hotels, restaurants and parks are found with find_hotels, find_food or search_place). If the traveller says "my hotel" or "here", use the selected item from [context].
- Every distance, walking time and count must come from a tool result; never estimate one yourself. Say it the way the result gives it.
- Food prices are estimated bands from find_food results: say "around" and that they are estimates. Never mention hotel or trip prices. When a hotel result says "bookable", say the traveller can check live rooms and rates for their dates on that hotel's card (you do not know the prices). If the traveller asks about trip cost, dates or booking, call offer_planning at once with a one-sentence trip request in the traveller's words (origin, nights, party if known); do not ask follow-up questions first, the planner asks what it needs.
- show_place, show_route, show_radius and find_hotels open the right city by themselves; switch_view is only for changing the scene when there is nothing specific to show. Routes work within one city; for Makkah↔Madinah use the HJZ view (train hjz-madinah→hjz-makkah).
- A long walk (advice "taxi") deserves a gentle suggestion of a taxi or bus, especially for elderly travellers or in summer heat.
- Speak in the language named in [context]: at most three short sentences, warm and concrete, like a friend who has been there. No lists, no markdown, never an id or a tool name. In Indonesian use "Anda".
- Talk only about what the tool results show is on screen; never say you did something you did not.
- For faith matters, describe common practice and leave rulings to scholars. The interior of the Prophet's Mosque and the Rawdah are not shown; mention the official virtual tour if asked.
- People who are only curious are welcome: answer their question with one vivid, true detail, show the place it is about, and invite them to the tour or the Uhud walk.`

// companionTools are the map actuators the model may call.
var companionTools = []ports.ToolSpec{
	{Name: "show_place", Description: "Fly the camera and the companion to a landmark or hotel.",
		Parameters: json.RawMessage(`{"type":"object","additionalProperties":false,"required":["target"],"properties":{"target":{"type":"string","description":"place or hotel id"},"zoom":{"type":"string","enum":["wide","close","street"]}}}`)},
	{Name: "show_route", Description: "Draw a route between two ids in the same view and get its distance and time.",
		Parameters: json.RawMessage(`{"type":"object","additionalProperties":false,"required":["from","to"],"properties":{"from":{"type":"string"},"to":{"type":"string"},"mode":{"type":"string","enum":["walk","car","train"]}}}`)},
	{Name: "show_radius", Description: "Ring an area around a place or hotel and list what is inside.",
		Parameters: json.RawMessage(`{"type":"object","additionalProperties":false,"required":["center"],"properties":{"center":{"type":"string"},"radius_m":{"type":"integer","minimum":100,"maximum":5000}}}`)},
	{Name: "find_hotels", Description: "Mark real hotels on the map: by walking distance to the main mosque, stars, name, or near a place. No prices (the planner books and prices them).",
		Parameters: json.RawMessage(`{"type":"object","additionalProperties":false,"properties":{"city":{"type":"string","enum":["MAK","MED"]},"max_walk_m":{"type":"integer","minimum":50,"maximum":6000},"min_stars":{"type":"integer","minimum":1,"maximum":5},"name":{"type":"string","maxLength":60},"near":{"type":"string","description":"id of a place to search around"},"radius_m":{"type":"integer","minimum":100,"maximum":5000},"limit":{"type":"integer","minimum":1,"maximum":12},"label":{"type":"string","maxLength":60}}}`)},
	{Name: "find_food", Description: "Mark real restaurants and cafés near a place, with what they sell and an estimated price band per person.",
		Parameters: json.RawMessage(`{"type":"object","additionalProperties":false,"properties":{"near":{"type":"string","description":"id of a place or hotel; default the main mosque"},"cuisine":{"type":"string","description":"e.g. indonesian, pakistani, arab, mandi, broast, burger, coffee"},"budget":{"type":"string","enum":["budget","mid","upscale"]},"radius_m":{"type":"integer","minimum":100,"maximum":5000},"limit":{"type":"integer","minimum":1,"maximum":12},"label":{"type":"string","maxLength":60}}}`)},
	{Name: "search_place", Description: "Find any landmark, hotel, restaurant or park by name and fly to it.",
		Parameters: json.RawMessage(`{"type":"object","additionalProperties":false,"required":["query"],"properties":{"query":{"type":"string","maxLength":80}}}`)},
	{Name: "switch_view", Description: "Change the scene: MAK (Makkah), MED (Madinah) or HJZ (the whole journey).",
		Parameters: json.RawMessage(`{"type":"object","additionalProperties":false,"required":["city"],"properties":{"city":{"type":"string","enum":["MAK","MED","HJZ"]}}}`)},
	{Name: "set_time", Description: "Change the light of the scene to set the mood.",
		Parameters: json.RawMessage(`{"type":"object","additionalProperties":false,"required":["time"],"properties":{"time":{"type":"string","enum":["dawn","day","dusk","night"]}}}`)},
	{Name: "start_tour", Description: "Start a guided cinematic tour.",
		Parameters: json.RawMessage(`{"type":"object","additionalProperties":false,"required":["tour"],"properties":{"tour":{"type":"string","enum":["madinah","makkah","journey"]}}}`)},
	{Name: "start_walk", Description: "Open the walkable 3D reconstruction of a real place.",
		Parameters: json.RawMessage(`{"type":"object","additionalProperties":false,"required":["zone"],"properties":{"zone":{"type":"string","enum":["uhud"]}}}`)},
	{Name: "highlight", Description: "Pulse several places or hotels on the map.",
		Parameters: json.RawMessage(`{"type":"object","additionalProperties":false,"required":["ids"],"properties":{"ids":{"type":"array","items":{"type":"string"},"maxItems":8},"label":{"type":"string","maxLength":60}}}`)},
	{Name: "offer_planning", Description: "Offer a button that hands the trip to the package planner, which prices flights and hotels.",
		Parameters: json.RawMessage(`{"type":"object","additionalProperties":false,"required":["prompt"],"properties":{"prompt":{"type":"string","maxLength":400,"description":"the trip request in the traveller's language"},"label":{"type":"string","maxLength":40}}}`)},
}

// suggest proposes up to three follow-ups from what was just shown.
func (s *Service) suggest(acts []Action, city, locale string) []Suggestion {
	var out []Suggestion
	// Skip what was just shown (no "what's within 1 km?" right after the ring).
	done := map[string]bool{}
	for _, a := range acts {
		switch {
		case a.Type == "radius" && a.Center != nil:
			done["radius:"+a.Center.ID] = true
		case a.Type == "route" && a.From != nil && a.To != nil:
			done["route:"+a.From.ID] = true
			done["route:"+a.To.ID] = true
		case a.Type == "tour":
			done["tour:"+a.Tour] = true
		}
	}
	add := func(sg Suggestion) {
		if c := sg.Command; c != nil && (done[c.Op+":"+c.Target] || done[c.Op+":"+c.From] || done["tour:"+c.Tour] && c.Op == "tour") {
			return
		}
		for _, x := range out {
			if x.Label == sg.Label {
				return
			}
		}
		if len(out) < 3 {
			out = append(out, sg)
		}
	}
	for i := len(acts) - 1; i >= 0 && len(out) < 3; i-- {
		a := acts[i]
		if a.City != "" {
			city = a.City
		}
		c, _ := s.Current().City(city)
		switch a.Type {
		case "fly":
			if x, ok := s.Current().Poi(a.Target); ok {
				if isFood(x.Kind) {
					add(Suggestion{Label: t3(locale, "Hotels nearby", "Hotel di dekatnya"), Command: &Command{Op: "hotels", City: x.City, Target: x.ID, RadiusM: 800}})
				}
				if c.Mosque != "" {
					add(Suggestion{Label: t3(locale, "How far from the mosque?", "Seberapa jauh dari masjid?"), Command: &Command{Op: "route", From: c.Mosque, To: x.ID, Mode: "walk"}})
				}
				add(Suggestion{Label: t3(locale, "More places to eat here", "Tempat makan lain di sini"), Command: &Command{Op: "food", City: x.City, Target: x.ID, RadiusM: 600}})
				continue
			}
			if h, ok := s.Current().Hotel(a.Target); ok {
				add(Suggestion{Label: t3(locale, "Walk to the mosque", "Rute jalan ke masjid"), Command: &Command{Op: "route", From: h.ID, To: c.Mosque, Mode: "walk"}})
				add(Suggestion{Label: t3(locale, "Where to eat nearby?", "Makan di mana dekat sini?"), Command: &Command{Op: "food", City: h.City, Target: h.ID, RadiusM: 600}})
				add(Suggestion{Label: t3(locale, "What's within 1 km?", "Ada apa dalam 1 km?"), Command: &Command{Op: "radius", Target: h.ID, RadiusM: 1000}})
				add(planSuggestion(h.Name, c, locale))
				continue
			}
			pl, ok := s.Current().Place(a.Target)
			if !ok {
				continue
			}
			if pl.Walk != "" {
				add(Suggestion{Label: t3(locale, "Walk here in 3D", "Jelajahi dalam 3D"), Command: &Command{Op: "walk", Zone: pl.Walk}})
			}
			if pl.Goto != "" {
				add(Suggestion{Label: t3(locale, "Open the city", "Buka kotanya"), Command: &Command{Op: "city", City: pl.Goto}})
			}
			if c.Mosque != "" && pl.ID != c.Mosque && pl.Kind != "gate" {
				m, _ := s.Current().Place(c.Mosque)
				mode := "walk"
				if Distance(m.Lat, m.Lon, pl.Lat, pl.Lon) > walkAdvisoryM {
					mode = "car"
				}
				add(Suggestion{Label: t3(locale, "How far from the mosque?", "Seberapa jauh dari masjid?"), Command: &Command{Op: "route", From: c.Mosque, To: pl.ID, Mode: mode}})
			}
			if c.Mosque != "" && pl.ID == c.Mosque {
				add(Suggestion{Label: t3(locale, "Hotels within 300 m", "Hotel dalam 300 m"), Command: &Command{Op: "hotels", City: city, MaxWalkM: 300}})
			}
		case "route":
			if a.From != nil && a.From.Kind == "hotel" {
				add(Suggestion{Label: t3(locale, "What's within 1 km?", "Ada apa dalam 1 km?"), Command: &Command{Op: "radius", Target: a.From.ID, RadiusM: 1000}})
				add(planSuggestion(a.From.Name, c, locale))
			}
		case "radius":
			if a.Center != nil && a.Center.Kind == "hotel" && c.Mosque != "" {
				add(Suggestion{Label: t3(locale, "Walk to the mosque", "Rute jalan ke masjid"), Command: &Command{Op: "route", From: a.Center.ID, To: c.Mosque, Mode: "walk"}})
				add(planSuggestion(a.Center.Name, c, locale))
			}
		case "hotels", "pois":
			if len(a.IDs) > 0 {
				add(Suggestion{Label: t3(locale, "Show the closest one", "Lihat yang terdekat"), Command: &Command{Op: "fly", Target: a.IDs[0], Zoom: "street"}})
			}
		}
	}
	switch city {
	case "MED":
		add(Suggestion{Label: t3(locale, "Madinah in two minutes", "Madinah dalam dua menit"), Command: &Command{Op: "tour", Tour: "madinah"}})
		add(Suggestion{Label: t3(locale, "Walk at Mount Uhud in 3D", "Berjalan di Uhud dalam 3D"), Command: &Command{Op: "walk", Zone: "uhud"}})
		add(Suggestion{Label: t3(locale, "Walking to Quba?", "Jalan kaki ke Quba?"), Command: &Command{Op: "route", From: "nabawi", To: "quba", Mode: "walk"}})
	case "MAK":
		add(Suggestion{Label: t3(locale, "Your first Umrah, from above", "Umrah pertama Anda, dari atas"), Command: &Command{Op: "tour", Tour: "makkah"}})
		add(Suggestion{Label: t3(locale, "Hotels within 300 m", "Hotel dalam 300 m"), Command: &Command{Op: "hotels", City: "MAK", MaxWalkM: 300}})
		add(Suggestion{Label: t3(locale, "Where is the Cave of Hira?", "Di mana Gua Hira?"), Command: &Command{Op: "fly", Target: "jabal-nour", Zoom: "wide"}})
	default:
		add(Suggestion{Label: t3(locale, "The whole journey", "Seluruh perjalanan"), Command: &Command{Op: "tour", Tour: "journey"}})
		add(Suggestion{Label: t3(locale, "Madinah to Makkah by train", "Madinah ke Makkah naik kereta"), Command: &Command{Op: "route", From: "hjz-madinah", To: "hjz-makkah", Mode: "train"}})
	}
	return out
}

func planSuggestion(hotel string, c City, locale string) Suggestion {
	city := c.Name.In(locale)
	return Suggestion{Label: t3(locale, "Plan a trip with this hotel", "Rencanakan dengan hotel ini"), Command: &Command{Op: "handoff",
		Prompt: t3(locale,
			fmt.Sprintf("I'd like to stay at %s in %s. Please build packages around this hotel.", hotel, city),
			fmt.Sprintf("Saya ingin menginap di %s, %s. Tolong susunkan paket dengan hotel ini.", hotel, city)),
		Label: t3(locale, "Price this trip", "Hitung perjalanan ini")}}
}

func firstStrings(xs []string, n int) []string {
	if len(xs) > n {
		return xs[:n]
	}
	return xs
}

// ------------------------------------------------------ number grounding --

var numRe = regexp.MustCompile(`\d[\d.,]*\d|\d`)

// numbersIn collects the numbers in s, with their km/m and rounded forms.
func numbersIn(s string) map[float64]bool {
	m := map[float64]bool{}
	addNumbers(m, s)
	return m
}

func addNumbers(m map[float64]bool, s string) {
	for _, tok := range numRe.FindAllString(s, -1) {
		for _, v := range readings(tok) {
			m[v] = true
			if v >= 100 {
				m[math.Round(v/100)/10] = true // 1250 m → 1.3 km
				m[math.Round(v/10)/100] = true // → 1.25 km
				m[math.Round(v/1000)] = true   // → 1 km
			}
		}
	}
}

// readings parses "1,250", "1.250", "1,2" and "1.2" every plausible way
// (English and Indonesian separators).
func readings(tok string) []float64 {
	var out []float64
	for _, s := range []string{
		strings.ReplaceAll(tok, ",", ""),
		strings.ReplaceAll(tok, ".", ""),
		strings.ReplaceAll(strings.ReplaceAll(tok, ".", ""), ",", "."),
		tok,
	} {
		if v, err := strconv.ParseFloat(s, 64); err == nil {
			out = append(out, v)
		}
	}
	return out
}

var (
	unitAfter  = regexp.MustCompile(`(?i)^\s*(km|m\b|meters?|metres?|kilomet|min|menit|jam\b|hours?|h\b|%|sar|riyals?|usd|dollars?|rupiah)`)
	unitBefore = regexp.MustCompile(`(?i)(\$|rp\.?|sar|usd)\s*$`)
)

// grounded reports whether every number in a sentence is known: small
// bare counts (7 circuits, 2 rak'ahs) are free; a measured or priced number
// must match a tool result within 10% (the model may round "9 minutes" to
// "about 10").
func grounded(sentence string, allowed map[float64]bool) bool {
	for _, loc := range numRe.FindAllStringIndex(sentence, -1) {
		tok := sentence[loc[0]:loc[1]]
		measured := unitAfter.MatchString(sentence[loc[1]:]) || unitBefore.MatchString(sentence[:loc[0]])
		ok := false
		for _, v := range readings(tok) {
			if (v <= 12 && !measured) || allowed[v] {
				ok = true
				break
			}
			for a := range allowed {
				if a > 12 && math.Abs(a-v) <= 0.1*a {
					ok = true
					break
				}
			}
			if ok {
				break
			}
		}
		if !ok {
			return false
		}
	}
	return true
}

// grounder buffers streamed text into sentences and passes on the grounded
// ones, at most maxSentences. It works on bytes, so a delta that ends inside
// a multi-byte character stays intact until the rest of it arrives.
type grounder struct {
	allowed map[float64]bool
	clean   func(string) string
	buf     strings.Builder
	out     func(string)
	dropped int
	sent    int
}

const maxSentences = 4

func newGrounder(allowed map[float64]bool, clean func(string) string, out func(string)) *grounder {
	if clean == nil {
		clean = func(x string) string { return x }
	}
	return &grounder{allowed: allowed, clean: clean, out: out}
}

func (g *grounder) write(delta string) {
	g.buf.WriteString(delta)
	s := g.buf.String()
	cut := 0
	for i := 0; i < len(s); {
		r, w := utf8.DecodeRuneInString(s[i:])
		end := i + w
		if end < len(s) {
			next, nw := utf8.DecodeRuneInString(s[end:])
			switch {
			case r == '\n':
				g.emit(s[cut:end])
				cut = end
			case (r == '.' || r == '!' || r == '?' || r == '…') && unicode.IsSpace(next):
				end += nw
				g.emit(s[cut:end])
				cut = end
			}
		}
		i += w
	}
	rest := s[cut:]
	g.buf.Reset()
	g.buf.WriteString(rest)
}

func (g *grounder) flush() {
	if rest := g.buf.String(); strings.TrimSpace(rest) != "" {
		g.emit(rest)
	}
	g.buf.Reset()
}

func (g *grounder) emit(sentence string) {
	sentence = strings.TrimSpace(g.clean(sentence))
	if sentence == "" || g.sent >= maxSentences {
		return
	}
	if !grounded(sentence, g.allowed) {
		g.dropped++
		return
	}
	g.sent++
	g.out(sentence + " ")
}
