"use client";
// The companion's voice (speech synthesis) and the traveller's (speech
// recognition), both from the browser; nothing is recorded or uploaded by us.

let current: SpeechSynthesisUtterance | null = null;

function pickVoice(locale: string): SpeechSynthesisVoice | undefined {
  const voices = typeof speechSynthesis !== "undefined" ? speechSynthesis.getVoices() : [];
  const lang = locale === "id" ? "id" : "en";
  return voices.find((v) => v.lang.toLowerCase().startsWith(lang) && /natural|google|online/i.test(v.name)) ?? voices.find((v) => v.lang.toLowerCase().startsWith(lang));
}

/** Speaks text; resolves when finished (immediately when unsupported). */
export function speak(text: string, locale: string): Promise<void> {
  if (typeof speechSynthesis === "undefined" || !text.trim()) return Promise.resolve();
  stopSpeaking();
  return new Promise((done) => {
    const u = new SpeechSynthesisUtterance(text.replace(/ﷺ/g, locale === "id" ? "shallallahu 'alaihi wasallam" : "peace be upon him"));
    u.lang = locale === "id" ? "id-ID" : "en-GB";
    const v = pickVoice(locale);
    if (v) u.voice = v;
    u.rate = 1;
    u.onend = u.onerror = () => {
      if (current === u) current = null;
      done();
    };
    current = u;
    speechSynthesis.speak(u);
  });
}

export function stopSpeaking() {
  if (typeof speechSynthesis === "undefined") return;
  current = null;
  speechSynthesis.cancel();
}

type Recognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function canListen(): boolean {
  return typeof window !== "undefined" && ("SpeechRecognition" in window || "webkitSpeechRecognition" in window);
}

/** Listens for one utterance; returns a stop function. */
export function listen(locale: string, onText: (t: string) => void, onEnd: () => void): () => void {
  const W = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const R = W.SpeechRecognition ?? W.webkitSpeechRecognition;
  if (!R) {
    onEnd();
    return () => {};
  }
  const r = new R();
  r.lang = locale === "id" ? "id-ID" : "en-US";
  r.interimResults = false;
  r.maxAlternatives = 1;
  r.onresult = (e) => {
    const t = e.results[0]?.[0]?.transcript;
    if (t) onText(t);
  };
  r.onend = onEnd;
  r.onerror = onEnd;
  r.start();
  return () => r.stop();
}
