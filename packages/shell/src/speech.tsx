import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import { aimedAt } from "./keys";

// Speech to text. Row A8: "Speech fills the ask box and any text field in the first build. Hands-free actions come later."
// From the planning doc: hold to talk, let go to drop the words in. Nothing sends until Enter.

/** What hears a person: the browser's own recognition, or a stand-in for the lab's tests. */
export type Recognizer = {
  start(listen: { onWords: (words: string) => void; onEnd: (words: string) => void; onError: (why: string) => void }): void;
  stop(): void;
};

type Result = { isFinal: boolean; 0: { transcript: string } };
type BrowserRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<Result> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
};

/** The browser's own speech recognition, or null in a browser without it. */
export function browserRecognizer(lang: string): Recognizer | null {
  const w = window as unknown as { SpeechRecognition?: new () => BrowserRecognition; webkitSpeechRecognition?: new () => BrowserRecognition };
  const Make = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Make) return null;
  let r: BrowserRecognition | null = null;
  return {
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
      rec.onerror = (e) => l.onError(e.error === "not-allowed" ? "The microphone is blocked. Allow it in the browser to talk." : "Speech stopped. Try again.");
      rec.onend = () => l.onEnd(final.trim());
      rec.start();
    },
    stop() {
      r?.stop();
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
  listening: boolean;
  /** The words so far, while listening. */
  words: string;
  error: string | null;
  /**
   * Starts hearing. Step 1.29: "ask" sends the words to the ask box, whatever field a person was in last. A phone's
   * bottom-row mic does, as Nate's note on phone-ask-box says: "my words land in its field".
   */
  start(into?: "ask"): void;
  stop(): void;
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
  const [words, setWords] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onFocus = (e: FocusEvent) => {
      // Door 13, row J5: a field in a Canvas is heard at the document as the Canvas's host, so read the event's path.
      const t = aimedAt(e);
      if (isTextField(t)) lastField.current = t;
    };
    document.addEventListener("focusin", onFocus);
    return () => document.removeEventListener("focusin", onFocus);
  }, []);

  const speech: Speech = {
    supported: recognizer !== null,
    listening,
    words,
    error,
    start(into) {
      if (!recognizer || listening) return;
      intoAsk.current = into === "ask";
      setError(null);
      setWords("");
      setListening(true);
      recognizer.start({
        onWords: setWords,
        onEnd(final) {
          setListening(false);
          setWords("");
          const target = !intoAsk.current && lastField.current?.isConnected ? lastField.current : askField.current;
          if (!target) return;
          if (final) insert(target, final);
          target.focus();
        },
        onError(why) {
          setListening(false);
          setError(why);
        },
      });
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
