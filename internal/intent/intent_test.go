package intent

import (
	"context"
	"testing"

	"github.com/koraai/koraai/internal/adapters/fakes"
	"github.com/koraai/koraai/internal/ports"
)

func ans(choice string, conf float64) ports.Answer {
	return ports.Answer{Type: "choice", Choice: choice, Confidence: conf}
}

func TestClassify_Look(t *testing.T) {
	d := &fakes.Decider{Answers: map[string]ports.Answer{
		"action": ans("look", 0.9), "stage": ans("stays", 0.8), "focus": ans("food", 0.7),
		"city": ans("madinah", 0.6), "tier": ans("none", 0.9),
	}}
	r := Classify(context.Background(), d, Input{Text: "restoran dekat hotel di Madinah?", Stage: "flights"})
	if r.Action != "look" || r.Stage != "stays" || r.Focus != "food" || r.City != "MED" || r.Tier != "" || r.Source != "jev" {
		t.Fatalf("%+v", r)
	}
}

func TestClassify_UnsureGoesToPlanner(t *testing.T) {
	d := &fakes.Decider{Answers: map[string]ports.Answer{
		"action": ans("look", 0.4), "stage": ans("packages", 0.3), "focus": ans("none", 0.9),
		"city": ans("none", 0.9), "tier": ans("nyaman", 0.9),
	}}
	r := Classify(context.Background(), d, Input{Text: "hmm", Stage: "plan"})
	if r.Action != "change" || r.Stage != "plan" || r.Tier != "nyaman" {
		t.Fatalf("%+v", r)
	}
}

func TestClassify_NoJEV(t *testing.T) {
	r := Classify(context.Background(), &fakes.Decider{Err: fakes.ErrUnavailable}, Input{Text: "x", Stage: "nope"})
	if r.Action != "change" || r.Stage != "brief" || r.Source != "default" {
		t.Fatalf("%+v", r)
	}
	// A question about a place near the hotel is shown, not planned.
	d := &fakes.Decider{Answers: map[string]ports.Answer{
		"action": ans("ask", 0.8), "stage": ans("stays", 0.8), "focus": ans("cafe", 0.8),
		"city": ans("none", 0.9), "tier": ans("none", 0.9),
	}}
	if r := Classify(context.Background(), d, Input{Text: "ada kafe?"}); r.Action != "look" {
		t.Fatalf("%+v", r)
	}
}

func TestClassify_DayQuestionIsLook(t *testing.T) {
	d := &fakes.Decider{Answers: map[string]ports.Answer{
		"action": ans("change", 0.42), "stage": ans("plan", 0.6), "focus": ans("none", 0.9),
		"city": ans("none", 0.9), "tier": ans("none", 0.9),
	}}
	if r := Classify(context.Background(), d, Input{Text: "hari ke-8 ke mana saja?", Stage: "flights"}); r.Action != "look" || r.Stage != "plan" {
		t.Fatalf("%+v", r)
	}
	if r := Classify(context.Background(), d, Input{Text: "hari ke-8 tolong ganti ke ziarah Quba"}); r.Action != "change" {
		t.Fatalf("%+v", r)
	}
	if r := Classify(context.Background(), d, Input{Text: "berapa total paket nyaman?"}); r.Action != "look" {
		t.Fatalf("%+v", r)
	}
}

func TestDayRef(t *testing.T) {
	for _, s := range []string{"hari ke-8 ke mana?", "Hari 3", "day 7 plan", "hari ke 2"} {
		if !dayRef.MatchString(s) {
			t.Fatal(s)
		}
	}
	if dayRef.MatchString("berapa harinya?") || !changeWords.MatchString("tolong ganti hotel") || changeWords.MatchString("hotel saya di mana") {
		t.Fatal("regex")
	}
}

func TestClassify_NightsShowTheDays(t *testing.T) {
	d := &fakes.Decider{Answers: map[string]ports.Answer{
		"action": ans("change", 0.93), "stage": ans("flights", 0.6), "focus": ans("none", 0.9),
		"city": ans("makkah", 0.9), "tier": ans("none", 0.9),
	}}
	if r := Classify(context.Background(), d, Input{Text: "kurangi semalam di Makkah"}); r.Stage != "plan" || r.Action != "change" {
		t.Fatalf("%+v", r)
	}
}
