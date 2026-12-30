import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import type { WxHost } from "@wxbase/contracts";
import { aimedAt } from "./keys";

// Speech to text. Row A8: "Speech fills the ask box and any text field in the first build. Hands-free actions come later."
// From the planning doc: hold to talk, let go to drop the words in. Nothing sends until Enter.

/** What hears a person: the browser's own recognition, or a stand-in for the lab's tests. */
export type Listen = {
  onWords: (words: string) => void;
  onEnd: (words: string) => void;
  /** Step 2.25: `cannot` says that trying again will not help, so the mic shows it and the line stays. */
  onError: (why: string, cannot?: boolean) => void;
  /** Step 2.25: the mic is open now. One that calls it says so with `saysOpen`. */
  onOpen: () => void;
};
export type Recognizer = {
  /** Step 2.25: it calls onOpen once the mic is open, and the page says "Listening." only then. Left out, it says so at once. */
  saysOpen?: true;
  /**
   * Release 0.11.0: it writes in the box that has the cursor by itself, as the computer's own voice typing does. So the cursor goes in the
   * box before it starts, and stays there while the mic is held.
   */
  writes?: true;
  start(listen: Listen): void;
  stop(): void;
};

/**
 * Step 2.25: why the browser's speech stopped, in words that help. The service answers `network` when there is no internet, and
 * also in a desktop window, where it refuses each time. There, and on Windows, the person's own voice typing works: his pick on
 * window-mic-press, "Name the keys now, and open it in the desktop app".
 */
export function whyNoSpeech(error: string, at: { online: boolean; windows: boolean }): { says: string; cannot: boolean } {
  if (error === "not-allowed") return { says: "The microphone is blocked. Allow it in the browser to talk.", cannot: false };
  if (error === "audio-capture") return { says: "No microphone was found. Plug one in, then try again.", cannot: false };
  if (error === "no-speech") return { says: "Nothing was heard. Hold the mic and talk.", cannot: false };
  if (error === "network" && !at.online) return { says: "Talking needs the internet. Try again once you are back online.", cannot: false };
  if (error === "network" || error === "service-not-allowed" || error === "language-not-supported") return { says: `Talking does not work here.${at.windows ? " Press Windows and H." : ""}`, cannot: true };
  return { says: "Speech stopped. Try again.", cannot: false };
}
const here = () => ({ online: navigator.onLine, windows: /Windows/.test(navigator.userAgent) });

type Result = { isFinal: boolean; 0: { transcript: string } };
export type BrowserRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<Result> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start(): void;
  stop(): void;
};

/** The browser's own speech recognition, or null in a browser without it. */
export function browserRecognizer(lang: string, make?: new () => BrowserRecognition): Recognizer | null {
  const w = window as unknown as { SpeechRecognition?: new () => BrowserRecognition; webkitSpeechRecognition?: new () => BrowserRecognition };
  const Make = make ?? w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Make) return null;
  let r: BrowserRecognition | null = null;
  return {
    saysOpen: true,
    start(l) {
      const rec = new Make();
      r = rec;
      rec.lang = lang;
      rec.continuous = true;
      rec.interimResults = true;
      let final = "";
      rec.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i];
          if (!res) continue;
          if (res.isFinal) final += res[0].transcript;
          else interim += res[0].transcript;
        }
        l.onWords(`${final}${interim}`.trim());
      };
      rec.onstart = () => l.onOpen();
      rec.onerror = (e) => {
        const why = whyNoSpeech(e.error, here());
        l.onError(why.says, why.cannot);
      };
      rec.onend = () => l.onEnd(final.trim());
      rec.start();
    },
    stop() {
      r?.stop();
    },
  };
}

/**
 * Release 0.11.0, row A8, Nate's pick, Dec 26: "Windows own voice typing but also lets plan for a free speech model". In the desktop
 * window the mic presses the computer's own voice typing: once as it is held, and once more as it is let go. The words come to the box as
 * typed ones do. This is the door for a model of our own later.
 */
export function windowRecognizer(host: WxHost): Recognizer {
  const press = (m: { say: "hear"; stop?: true }) => void host.say(m).catch(() => undefined);
  let ending: ((words: string) => void) | null = null;
  return {
    writes: true,
    start(l) {
      ending = l.onEnd;
      press({ say: "hear" });
    },
    stop() {
      press({ say: "hear", stop: true });
      ending?.("");
      ending = null;
    },
  };
}

/** A stand-in that hears one sentence, a word at a time, and all of it when let go. For the lab's tests. */
export function standInRecognizer(hears: string, tick: number): Recognizer {
  let timers: ReturnType<typeof setTimeout>[] = [];
  let ending: ((words: string) => void) | null = null;
  return {
    start(l) {
      ending = l.onEnd;
      l.onOpen();
      const words = hears.split(" ");
      timers = words.map((_, i) => setTimeout(() => l.onWords(words.slice(0, i + 1).join(" ")), tick * (i + 1)));
    },
    stop() {
      timers.forEach(clearTimeout);
      timers = [];
      ending?.(hears);
      ending = null;
    },
  };
}

type Field = HTMLInputElement | HTMLTextAreaElement;
const TEXT_TYPES = new Set(["text", "search", "email", "url", "tel", ""]);
const isTextField = (t: EventTarget | null): t is Field =>
  (t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && TEXT_TYPES.has(t.type))) && !t.readOnly && !t.disabled;

/** The field that has the cursor now, in a Canvas too. */
const aimedNow = (): Element | null => {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el;
};

/** Puts words in a field at its caret, the way typing would, so the page's own state hears it. */
function insert(field: Field, words: string) {
  const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const set = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  const start = field.selectionStart ?? field.value.length;
  const end = field.selectionEnd ?? start;
  const before = field.value.slice(0, start);
  const pad = before && !/\s$/.test(before) ? " " : "";
  set?.call(field, `${before}${pad}${words}${field.value.slice(end)}`);
  field.dispatchEvent(new Event("input", { bubbles: true }));
  const caret = (before + pad + words).length;
  field.setSelectionRange(caret, caret);
}

export type Speech = {
  /** Can this browser hear at all. */
  supported: boolean;
  /** The mic is held, or its key is. */
  listening: boolean;
  /** Step 2.25: the mic is open and hears. Until then the browser may still be asking the person for it. */
  open: boolean;
  /** The words so far, while listening. */
  words: string;
  /** Why the last try heard nothing. It stays until the person types, talks, or tries again. */
  error: string | null;
  /** Step 2.25: talking was found not to work here, so trying again will not help. The mic shows it. */
  cannot: boolean;
  /**
   * Starts hearing. Step 1.29: "ask" sends the words to the ask box, whatever field a person was in last. A phone's
   * bottom-row mic does, as Nate's note on phone-ask-box says: "my words land in its field".
   */
  start(into?: "ask"): void;
  stop(): void;
  /** Release 0.11.0: what hears writes in the box by itself, so a press on the mic must not take the cursor from it. */
  writes: boolean;
  /** Puts the cursor where the words will land: the text field it is in, or the ask box. */
  place(into?: "ask"): Promise<void>;
  /** Step 2.50: whether words said now would land in the ask box, and not in a field the person was in. */
  landsInAsk(into?: "ask"): boolean;
  /** The ask box registers itself. Words go to the last text field a person was in, or here. */
  setAskField(el: Field | null): void;
};

const SpeechContext = createContext<Speech | null>(null);

/** Gives the page one way to talk. The words land in the last text field a person was in, or the ask box. */
export function SpeechProvider({ recognizer, children }: { recognizer: Recognizer | null; children: ReactNode }) {
  const lastField = useRef<Field | null>(null);
  const askField = useRef<Field | null>(null);
  const intoAsk = useRef(false);
  const [listening, setListening] = useState(false);
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Step 2.25: the words of a try that showed talking can't work here. The next press says them again at once, with no
  // "Listening." for half a second first. It still tries, so a service that is back is heard, and then this goes.
  const [cannot, setCannot] = useState<string | null>(null);

  useEffect(() => {
    const onFocus = (e: FocusEvent) => {
      // Door 13, row J5: a field in a Canvas is heard at the document as the Canvas's host, so read the event's path.
      const t = aimedAt(e);
      if (isTextField(t)) lastField.current = t;
    };
    // Step 2.25: what a person types is an answer to why nothing was heard, by hand or by Windows' own voice typing.
    const onType = () => setError(null);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("input", onType);
    return () => {
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("input", onType);
    };
  }, []);

  const place = async (into?: "ask") => {
    const at = aimedNow();
    if (into !== "ask" && isTextField(at)) return;
    // On a phone's width the ask box is in a sheet, which may only just have opened.
    for (let i = 0; i < 10 && !askField.current?.isConnected; i++) await new Promise((r) => requestAnimationFrame(r));
    askField.current?.focus();
  };
  const fieldNow = (askOnly: boolean): Field | null => (!askOnly && lastField.current?.isConnected ? lastField.current : askField.current);
  const speech: Speech = {
    landsInAsk: (into) => fieldNow(into === "ask") === askField.current,
    writes: !!recognizer?.writes,
    place,
    supported: recognizer !== null,
    listening,
    open,
    words,
    error,
    cannot: cannot !== null,
    start(into) {
      if (!recognizer || listening) return;
      intoAsk.current = into === "ask";
      setError(cannot);
      setWords("");
      setListening(true);
      setOpen(!recognizer.saysOpen);
      const hears: Listen = {
        onOpen: () => setOpen(true),
        onWords(heard) {
          setOpen(true);
          setWords(heard);
          if (!heard) return;
          setCannot(null);
          setError(null);
        },
        onEnd(final) {
          setListening(false);
          setOpen(false);
          setWords("");
          const target = fieldNow(intoAsk.current);
          if (!target) return;
          if (final) insert(target, final);
          target.focus();
        },
        onError(why, never = false) {
          setListening(false);
          setOpen(false);
          setError(why);
          setCannot(never ? why : null);
        },
      };
      if (recognizer.writes) void place(into).then(() => recognizer.start(hears));
      else recognizer.start(hears);
    },
    stop() {
      if (listening) recognizer?.stop();
    },
    setAskField(el) {
      askField.current = el;
    },
  };
  return <SpeechContext value={speech}>{children}</SpeechContext>;
}

export function useSpeech(): Speech {
  const s = useContext(SpeechContext);
  if (!s) throw new Error("useSpeech needs a SpeechProvider around it.");
  return s;
}
