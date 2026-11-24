"use client";
// The director turns the companion's actions into choreography: actions run
// one after another (fly, then draw, then ring), while the words stream in
// beside them. It also runs the scripted tours and the click commands.
import { api, ApiError, exploreTurn, type ExploreAction, type ExploreCommand, type ExploreProfile } from "@/lib/api/client";
import type { World } from "./engine/World";
import type { TimeOfDay } from "./engine/sky";
import { useExplore, type CityId } from "./store";
import { speak, stopSpeaking } from "./voice";

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class Director {
  private queue: Promise<void> = Promise.resolve();
  private abort: AbortController | null = null;
  private tourToken = 0;
  private next: (() => void) | null = null;

  constructor(
    private readonly world: World,
    private readonly profile: ExploreProfile,
    private readonly locale: () => "en" | "id",
    private readonly texts: { error: string; tourCta: string },
  ) {}

  private get s() {
    return useExplore.getState();
  }

  /** Builds a scene (deferred a frame so the loading veil can paint). */
  async openCity(id: CityId) {
    if (this.built === id) return;
    this.built = id;
    this.s.set({ city: id, selected: null, card: null, building: true });
    await wait(40);
    await this.world.setCity(id, this.s.time);
    this.s.set({ building: false });
  }

  private built: CityId | null = null;

  private enqueue(a: ExploreAction) {
    this.queue = this.queue.then(() => this.run(a)).catch(() => undefined);
    return this.queue;
  }

  private async ensureCity(city?: string) {
    if (city && city !== this.s.city && ["MAK", "MED", "HJZ"].includes(city)) await this.openCity(city as CityId);
  }

  private async run(a: ExploreAction) {
    switch (a.type) {
      case "city":
        await this.ensureCity(a.city);
        return;
      case "fly":
        await this.ensureCity(a.city);
        if (!a.target) return;
        this.s.set({ selected: a.target });
        this.world.select(a.target);
        await this.world.flyTo(a.target, a.zoom ?? "close");
        return;
      case "route":
        await this.ensureCity(a.city);
        this.s.set({ card: a });
        await this.world.showRoute(a);
        return;
      case "radius":
        await this.ensureCity(a.city);
        this.s.set({ card: a });
        await this.world.showRadius(a);
        return;
      case "hotels":
      case "pois":
        await this.ensureCity(a.city);
        this.s.set({ card: a });
        await this.world.markHotels(a.ids ?? []);
        return;
      case "highlight":
        this.world.highlight(a.ids ?? []);
        return;
      case "walk":
        await this.ensureCity("MED");
        this.s.set({ walk: a.zone ?? "uhud" });
        return;
      case "tour":
        if (a.tour) void this.tour(a.tour);
        return;
      case "time":
        if (a.time) this.setTime(a.time);
        return;
      case "handoff":
        if (a.prompt) this.s.set({ handoff: { prompt: a.prompt, label: a.label ?? this.texts.tourCta } });
        return;
      case "clear":
        this.world.clearOverlays();
        this.s.set({ card: null });
        return;
    }
  }

  setTime(t: TimeOfDay) {
    this.s.set({ time: t });
    this.world.setTime(t);
  }

  private voice(text: string) {
    if (this.s.voice) return speak(text, this.locale());
    return Promise.resolve();
  }

  /** A message to the companion (model with tools; rules as fallback). */
  async send(text: string) {
    const msg = text.trim();
    if (!msg || this.s.thinking) return;
    this.stopTour();
    this.abort?.abort();
    const ctrl = new AbortController();
    this.abort = ctrl;
    const history = this.s.history;
    this.s.remember({ role: "user", text: msg });
    this.s.set({ thinking: true, speech: "", suggestions: [], handoff: null });
    this.world.setThinking(true);
    stopSpeaking();
    let said = "";
    try {
      await exploreTurn(
        { city: this.s.city, message: msg, locale: this.locale(), focus: this.s.selected ?? undefined, history },
        (line) => {
          if (ctrl.signal.aborted) return;
          const d = line.data as Record<string, unknown> | undefined;
          switch (line.type) {
            case "action":
              void this.enqueue(line.data as ExploreAction);
              break;
            case "say.delta":
              said += String(d?.text ?? "");
              this.s.set({ speech: said });
              break;
            case "say":
              said = String(d?.text ?? said);
              this.s.set({ speech: said });
              break;
            case "suggestions":
              this.s.set({ suggestions: (line.data as never) ?? [] });
              break;
            case "error":
              if (!said) this.s.set({ speech: this.texts.error });
              break;
          }
        },
        ctrl.signal,
      );
    } catch (e) {
      if (!ctrl.signal.aborted) this.s.set({ speech: e instanceof ApiError && e.detail ? `${this.texts.error}` : this.texts.error });
    } finally {
      if (this.abort === ctrl) {
        this.s.set({ thinking: false });
        this.world.setThinking(false);
        if (said) {
          this.s.remember({ role: "companion", text: said });
          void this.voice(said);
        }
      }
    }
  }

  /** A click or suggestion: resolved by code, no model. */
  async command(c: ExploreCommand, opts: { quiet?: boolean } = {}) {
    // A click overrides a reply still on its way (its actions would be stale).
    if (this.abort) {
      this.abort.abort();
      this.abort = null;
      this.s.set({ thinking: false });
      this.world.setThinking(false);
    }
    if (c.op === "tour" && c.tour) return this.tour(c.tour);
    if (c.op === "walk") {
      this.stopTour();
      await this.ensureCity("MED");
      this.s.set({ walk: c.zone ?? "uhud" });
      return;
    }
    if (c.op === "handoff" && c.prompt) {
      this.s.set({ handoff: { prompt: c.prompt, label: c.label ?? this.texts.tourCta } });
    }
    this.stopTour();
    try {
      const r = await api.exploreResolve([c], this.locale());
      if (!opts.quiet && r.say) {
        this.s.set({ speech: r.say });
        this.s.remember({ role: "companion", text: r.say });
        void this.voice(r.say);
      }
      this.s.set({ suggestions: r.suggestions });
      for (const a of r.actions) await this.enqueue(a);
    } catch {
      this.s.set({ speech: this.texts.error });
    }
  }

  /** Selecting something on the map: fly to it and let the companion tell it. */
  select(id: string | null) {
    if (!id) {
      this.s.set({ selected: null });
      this.world.select(null);
      return;
    }
    if (id.startsWith("b:")) {
      // A building without a named place: described on the client.
      this.s.set({ selected: id });
      this.world.select(id);
      void this.world.flyTo(id, "street");
      return;
    }
    const zoom = id.startsWith("h-") || id.startsWith("osm-") ? "street" : "close";
    void this.command({ op: "fly", target: id, zoom });
  }

  // -------------------------------------------------------------- tours --

  stopTour() {
    this.tourToken++;
    this.next?.();
    this.next = null;
    if (this.s.tour) this.s.set({ tour: null });
  }

  nextStep() {
    stopSpeaking();
    this.next?.();
  }

  async tour(id: string) {
    const tour = this.profile.tours.find((t) => t.id === id);
    if (!tour) return;
    this.stopTour();
    const token = ++this.tourToken;
    const loc = this.locale();
    this.world.clearOverlays();
    this.s.set({ card: null, handoff: null, suggestions: [], tour: { id, step: 0, total: tour.steps.length } });
    await this.ensureCity(tour.city);
    for (let i = 0; i < tour.steps.length; i++) {
      if (token !== this.tourToken) return;
      const st = tour.steps[i]!;
      this.s.set({ tour: { id, step: i + 1, total: tour.steps.length }, selected: st.target });
      if (st.time) this.setTime(st.time);
      const text = loc === "id" ? st.say.id : st.say.en;
      this.s.set({ speech: text });
      const spoken = this.voice(text);
      this.world.select(st.target);
      this.world.highlight(st.highlight ?? []);
      await this.world.flyTo(st.target, st.zoom);
      if (token !== this.tourToken) return;
      const path = st.path ? this.profile.paths.find((p) => p.id === st.path) : undefined;
      if (path) await this.world.showRoute({ points: path.points, mode: path.mode });
      await Promise.race([
        Promise.all([wait(st.hold * 1000 - 2400), spoken]),
        new Promise<void>((r) => (this.next = r)),
      ]);
      this.next = null;
      if (token !== this.tourToken) return;
      this.world.clearOverlays();
    }
    if (token !== this.tourToken) return;
    this.s.set({
      tour: null,
      handoff: { prompt: loc === "id" ? tour.handoff.id : tour.handoff.en, label: this.texts.tourCta },
    });
  }

  dispose() {
    this.stopTour();
    this.abort?.abort();
    stopSpeaking();
  }
}
