// Step 2.22: a press that tells the truth, and a few fields a person fills in before an action runs. Rows F1, J4 and S7a.
// A card and a record's page press the same way. A press the app refused says so, and what it was pressed on stays. An action
// that has a form opens it first, and the form's own verb is what runs it. Words typed in it and not sent stay on this device,
// by the thing and the action, so the card and the record's page hold the same ones.
import { type Action, around, type Form, type FormField, formProblem, type Pointer, type Ref, type Sentence, textOf } from "@wxbase/contracts";
import { Button, Notice, PickMenu } from "@wxbase/ui";
import { answered, NO_ANSWER, STILL_OUT } from "./answer";
import { type FormEvent, type KeyboardEvent, type ReactNode, type SyntheticEvent, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { EndsTogether } from "./ends-together";
import { Said } from "./mention";
import type { RailItem } from "./rail";
import { Sentences } from "./sentences";
import { floatKeyOf, holdsUnsent, keepUnsent, nameUnsent, unsentKey, type UnsentPlace, unsentOf } from "./unsent";

/** What was filled in, by each field's id. It goes to the app in the request's inputs. */
export type Inputs = Readonly<Record<string, string>>;

const FORM = "form/";
/** Where a form's words are kept on the device. */
export const formKey = (on: Pointer, action: string): string => `${FORM}${floatKeyOf(on)}/${action}`;
/** The action whose form holds these words, or null when they are not a form's. */
export const formActionOf = (p: UnsentPlace): string | null => (p.key.startsWith(FORM) && p.ref ? p.key.slice(FORM.length + floatKeyOf(p.ref).length + 1) : null);

/** The rail's rows for forms that hold words and are not on the page. A press goes to where the form is. */
export const formsInRail = (places: readonly UnsentPlace[], here: (on: Ref, action: string) => boolean, open: (on: Ref, action: string) => void): RailItem[] =>
  places.flatMap((p) => {
    const action = formActionOf(p);
    const on = p.ref;
    return action !== null && on && !here(on, action) ? [{ id: `unsent-${p.key}`, glyph: "✎", label: on.label, onSelect: () => open(on, action) }] : [];
  });

/** Why an app did not do it, said as not done. An app whose own words say so already says it once. */
export const notDone = (why: Sentence): Sentence => (/^not done\b/i.test(textOf(why)) ? why : around("Not done. ", why));
/**
 * Step 2.29, row S7a: what a press gives back when the app asked first. It was sent, and nothing is done until a person says yes, so
 * the words of its form stay kept. A no brings the form back with them.
 */
export const ASKED_FIRST = Symbol("asked first");
export type Pressed = Sentence | null | typeof ASKED_FIRST;

/** Why the last press was not done, beside what was pressed. */
export function NotDone({ says }: { says: Sentence }) {
  return (
    <p role="alert" data-not-done="" className="m-0 text-sm text-attn wrap-anywhere">
      <Said s={says} />
    </p>
  );
}

/** What each field starts with: the words kept for it, or the app's own. */
const startOf = (form: Form | undefined, key: string): Record<string, string> => Object.fromEntries((form?.fields ?? []).map((f) => [f.id, unsentOf(unsentKey(key, f.id)) || (f.starts ?? "")]));
/** What is sent: words with no space around them, and no field that was left empty. */
const filledIn = (values: Record<string, string>): Inputs => Object.fromEntries(Object.entries(values).flatMap(([k, v]) => (v.trim() ? [[k, v.trim()]] : [])));
/** It is done, so nothing of it waits any more. */
export const letGo = (on: Pointer, action: Action) => {
  for (const f of fieldsOf(action)) keepUnsent(unsentKey(formKey(on, action.id), f.id), "");
};
const firstBox = (form: HTMLFormElement | null, field?: string) => form?.querySelector<HTMLElement>(field ? `[data-field="${field}"]` : "[data-field]")?.focus();

const box = "w-full rounded-sm border border-border-2 bg-surface px-2 py-1 text-sm font-normal text-text";

const fieldsOf = (a: Action): readonly FormField[] => a.form?.fields ?? [];
/** What a field's box is described by: the line under its label, and what is wrong with it. */
const describedBy = (id: string, more: boolean, no: boolean): string | undefined => [more ? `${id}-more` : "", no ? `${id}-no` : ""].filter(Boolean).join(" ") || undefined;
const pickedLabel = (f: FormField, value: string): string => (f.kind === "pick" ? f.choices.find((c) => c.id === value)?.label : undefined) ?? "Pick one";

/** One field: its label, a line under it when the app gives one, its box, and what is wrong with it. */
function Field({ f, id, box: name, value, no, set }: { f: FormField; id: string; /** The name its words are kept under. */ box: string; value: string; no: string | null; set: (words: string) => void }) {
  const said = { id, "data-field": f.id, "aria-describedby": describedBy(id, !!f.more, !!no), "aria-invalid": no ? true : undefined };
  const typed = (e: SyntheticEvent<HTMLInputElement | HTMLTextAreaElement>) => set(e.currentTarget.value);
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-xs font-label text-text-2">
        {f.label}
        {f.required || f.starts ? null : <span className="font-normal">, if you like</span>}
      </label>
      {f.more ? (
        <p id={`${id}-more`} className="m-0 text-xs text-text-2">
          <Sentences words={f.more} />
        </p>
      ) : null}
      {f.kind === "pick" ? (
        <PickMenu {...said} label={`${pickedLabel(f, value)}. ${f.label}`} title={f.label} options={f.choices.map((c) => ({ id: c.id, name: c.label }))} value={value} onPick={set} className={`${box} justify-between`}>
          {pickedLabel(f, value)}
        </PickMenu>
      ) : f.long ? (
        <textarea {...said} data-wx-words={name} rows={3} value={value} onChange={typed} className={`${box} resize-y`} />
      ) : (
        <input {...said} data-wx-words={name} type="text" value={value} onChange={typed} className={box} />
      )}
      {no ? (
        <p id={`${id}-no`} role="alert" className="m-0 text-xs text-attn">
          <Sentences words={no} />
        </p>
      ) : null}
    </div>
  );
}

type ActionFormProps = {
  action: Action;
  on: Ref;
  busy: boolean;
  /** Whether a person just opened it, so it starts where they type. One that came back with its words does not take the cursor. */
  opened: boolean;
  /** Whether what it reaches is already said beside it, as a card says it. */
  noticed?: boolean | undefined;
  /** Step 2.65: whether it can be taken back, for an act on a whole group. */
  after?: string | undefined;
  onSend: (inputs: Inputs) => void;
  onClose: () => void;
};

/** The fields of an action that has a form, its verb, and a way to leave it for now. */
export function ActionForm({ action, on, busy, opened, noticed, after, onSend, onClose }: ActionFormProps) {
  const id = useId();
  const key = formKey(on, action.id);
  const at = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState(() => startOf(action.form, key));
  const [wrong, setWrong] = useState<{ field: string; says: string } | null>(null);
  // The rail names where words wait by what the form does and to what.
  const name = `${action.verb}: ${on.label}`;
  useEffect(() => nameUnsent(key, { ...on, label: name }), [key, on, name]);
  useEffect(() => {
    if (!opened) return;
    // The whole form, its verb too, and then the box a person types in. Under a long report it opened with its foot out of sight.
    at.current?.scrollIntoView({ block: "nearest" });
    firstBox(at.current);
  }, [opened]);
  const set = (field: string, starts: string | undefined, words: string) => {
    setValues((v) => ({ ...v, [field]: words }));
    setWrong(null);
    keepUnsent(unsentKey(key, field), words === starts ? "" : words);
  };
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const inputs = filledIn(values);
    const no = formProblem(action.form, inputs);
    setWrong(no);
    if (no) firstBox(at.current, no.field);
    else onSend(inputs);
  };
  const keys = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.defaultPrevented || e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      // The form's own Esc. A float over the page stays.
      e.preventDefault();
      onClose();
    }
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      at.current?.requestSubmit();
    }
  };
  return (
    <form ref={at} noValidate data-action-form={action.id} aria-label={name} onSubmit={send} onKeyDown={keys} className="grid scroll-mb-3 gap-3 border-t border-border pt-3">
      {action.form?.says ? (
        <p className="m-0 text-sm">
          <Sentences words={action.form.says} />
        </p>
      ) : null}
      {fieldsOf(action).map((f) => (
        <Field key={f.id} f={f} id={`${id}-${f.id}`} box={unsentKey(key, f.id)} value={values[f.id] ?? ""} no={wrong?.field === f.id ? wrong.says : null} set={(words) => set(f.id, f.starts, words)} />
      ))}
      {action.effect.reach === "outside" && !noticed ? <Notice kind="outside">Outside effect: {action.effect.what}.</Notice> : null}
      {after ? <p className="m-0 text-sm text-text-2">{after}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" tone="primary" verb disabled={busy} className="@max-wide:pointer-coarse:w-full">
          {action.verb}
        </Button>
        <Button tone="quiet" data-form-close="" disabled={busy} onClick={onClose} className="@max-wide:pointer-coarse:w-full">
          Not now
        </Button>
      </div>
    </form>
  );
}

const holding = <T extends { action: Action }>(all: readonly T[], on: Ref | undefined): T | undefined => all.find((t) => t.action.form && on && holdsUnsent(formKey(on, t.action.id)));

/**
 * One press at a time: whose form is open, what is on its way, and why the last press was not done. `send` gives back why it was
 * not done, null once it was, or ASKED_FIRST. A form whose words were kept is open when it is drawn again, so a reload brings both
 * back, and so does a no. `asks`: what was pressed here waits for a yes, so its form is put away until that comes.
 */
export function usePress<T extends { action: Action }>(on: Ref | undefined, all: readonly T[], send: (t: T, inputs: Inputs) => Promise<Pressed>, asks = false) {
  // Undefined until a person opens or leaves one here. Until then, the one that holds words is open.
  const [picked, setPicked] = useState<T | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState<Sentence | null>(null);
  const filling = picked === undefined ? (asks ? undefined : holding(all, on)) : (picked ?? undefined);
  // The press whose answer is waited for. One that comes after a newer press says nothing here: that one is what a person sees.
  const last = useRef(0);
  const run = async (t: T, inputs: Inputs) => {
    const mine = ++last.current;
    setBusy(true);
    setWhy(null);
    const no: Pressed = await answered(send(t, inputs), () => {
      if (last.current !== mine) return;
      setWhy(STILL_OUT);
      setBusy(false);
    }).catch(() => NO_ANSWER);
    if (no === null && on) letGo(on, t.action);
    if (last.current !== mine) return;
    setWhy(typeof no === "symbol" ? null : no);
    if (no === null) setPicked(null);
    if (no === ASKED_FIRST) setPicked(undefined);
    setBusy(false);
  };
  return {
    filling,
    opened: picked !== undefined,
    busy,
    why,
    /** A press on an action: its form opens, or it runs. */
    press: (t: T) => {
      setWhy(null);
      if (t.action.form && on) setPicked(t);
      else void run(t, {});
    },
    fill: (inputs: Inputs) => (filling ? void run(filling, inputs) : undefined),
    close: () => setPicked(null),
  };
}

const BELOW = "wx.pressed-below";
/** Whether this record's buttons were last pressed under its sections, in this tab. A reload then brings a form back there. */
const pressedBelow = (on: Pointer): boolean => {
  try {
    return window.sessionStorage.getItem(BELOW) === floatKeyOf(on);
  } catch {
    return false;
  }
};
const keepBelow = (on: Pointer, under: boolean) => {
  try {
    if (under) window.sessionStorage.setItem(BELOW, floatKeyOf(on));
    else window.sessionStorage.removeItem(BELOW);
  } catch {
    // No room in this tab. After a reload the form comes back under the title.
  }
};

export type RecordActionsProps = {
  on: Ref;
  actions: readonly Action[];
  act: (a: Action, inputs: Inputs) => Promise<Pressed>;
  asks?: Sentence | null | undefined;
  /** Step 2.31: the way to what waits for that yes, shown beside those words. A phone's work is behind a button at the bottom. */
  toWork?: (() => void) | undefined;
  /** One more button for the row's far end, as a record's Open its channel. */
  end?: ReactNode;
  /** Step 2.31, row S14: a place where the same buttons come again, under a long report on a phone. One press, whichever row it is in. */
  again?: HTMLElement | null | undefined;
};

/**
 * What can be done to a record, on its page: a button for each, the form of the one being filled in, and why the last was not done.
 * Step 2.29: `asks` says what was pressed here and waits for a yes. A press that asked first said nothing on this page.
 */
export function RecordActions({ on, actions, act, asks, toWork, end, again }: RecordActionsProps) {
  const all = actions.map((action) => ({ action }));
  const p = usePress(on, all, (t, inputs) => act(t.action, inputs), !!asks);
  // Which of the two rows was pressed last. What a press opens or says is under that one, where the person looks.
  const [below, setBelow] = useState(() => pressedBelow(on));
  const press = (t: { action: Action }, under: boolean) => {
    setBelow(under);
    keepBelow(on, under);
    p.press(t);
  };
  const row = (under: boolean) =>
    all.map((t) => (
      <Button key={t.action.id} disabled={p.busy} onClick={() => press(t, under)}>
        {t.action.verb}
      </Button>
    ));
  const said =
    p.why || p.filling || asks ? (
      <div data-actions-said="" className="order-last grid basis-full gap-2 pt-1 pb-2">
        {asks ? (
          <p role="status" data-asks-first="" className="m-0 text-sm text-text-2 wrap-anywhere">
            <Said s={asks} />
          </p>
        ) : null}
        {asks && toWork ? (
          <Button data-to-work="" className="justify-self-start" onClick={toWork}>
            Open the work
          </Button>
        ) : null}
        {p.filling ? <ActionForm key={p.filling.action.id} action={p.filling.action} on={on} busy={p.busy} opened={p.opened} onSend={p.fill} onClose={p.close} /> : null}
        {p.why ? <NotDone says={p.why} /> : null}
      </div>
    ) : null;
  const under = !!again && below;
  return (
    <>
      <EndsTogether rest={row(false)} end={end} />
      {under ? null : said}
      {again && (all.length || (under && said))
        ? createPortal(
            <>
              {row(true)}
              {under ? said : null}
            </>,
            again,
          )
        : null}
    </>
  );
}
