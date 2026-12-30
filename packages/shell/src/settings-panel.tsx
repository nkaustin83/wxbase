import { looks as baseLooks, type Theme } from "@wxbase/tokens";
import { cx } from "@wxbase/ui";
import { type ReactNode, useId } from "react";
import type { ModeSetting, Settings, StripWay } from "./settings";
import { micKeyIds, modeSettings, spacingIds, stripWays } from "./settings";
import { MIC_KEYS, takenWords } from "./mic-keys";
import { useNoOne } from "./no-one";
import { usePhone } from "./phone";
import { readsNames, readsWays } from "./reads-ways";
import { Sentences } from "./sentences";

// Settings, in the rail. Step 1.23. Nate on Dec 7: "It's a good time to build the settings menu and include the
// configuration options from the configuration bar with a toggle to show the bar or not." A person's own settings are the
// shell's, row L1: a look, light or dark, and spacing. Whatever else an app or the lab offers, it passes in, in the same
// parts, so the shell never knows the lab's switches. Planning's lean, asked as settings-groups.

// Step 1.49: System follows the device's own light and dark.
const modeNames: Record<ModeSetting, string> = { light: "Light", dark: "Dark", system: "System" };
const spacingNames: Record<string, string> = { comfortable: "Comfortable", compact: "Compact" };
const wayNames: Record<StripWay, string> = { strip: "Strip", count: "Count", none: "None" };
const wayHints: Record<StripWay, string> = {
  strip: "Each one by name.",
  count: "Numbered circles where there is an order. Names where there is none.",
  none: "Nothing under the top row.",
};

/** A group of settings, with its title and one line on whose they are. */
export function SettingsGroup({ title, hint, children }: { title: string; hint?: string | undefined; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} data-settings-group={title} className="grid gap-2">
      <div className="grid gap-px">
        <h3 id={id} className="m-0 text-sm font-label">
          {title}
        </h3>
        {hint ? (
          <p className="m-0 text-xs text-rail-text-2">
            <Sentences words={hint} />
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** One setting as a row of worded choices. The one that is on is pressed. */
export function SettingsChoice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly { id: T; name: string }[]; onChange: (v: T, at: Element) => void }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} data-setting={label} className="grid gap-1">
      <span id={id} className="text-xs text-rail-text-2">
        {label}
      </span>
      <div className="flex flex-wrap gap-1">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={o.id === value}
            onClick={(e) => onChange(o.id, e.currentTarget)}
            className={cx("wx-btn rounded-full border px-2 py-px text-sm max-desk:min-h-[var(--wx-press-area)]", o.id === value ? "border-text bg-text text-bg" : "border-border-2 bg-surface text-text hover:bg-bg-2")}
          >
            {o.name}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * The strip's way, row L1: Strip, Count, or None, with one line on what the pick shows. Settings and the filter icon's
 * menu both use it, so both show the same value. `where` says where the strip shows, when that needs saying.
 */
export function StripWayChoice({ label, value, onChange, where, inRail = false }: { label: string; value: StripWay; onChange: (way: StripWay) => void; where?: string; inRail?: boolean }) {
  return (
    <div className="grid gap-1">
      <SettingsChoice label={label} value={value} options={stripWays.map((w) => ({ id: w, name: wayNames[w] }))} onChange={onChange} />
      <p data-strip-hint="" className={cx("m-0 text-xs", inRail ? "text-rail-text-2" : "text-text-2")}>
        <Sentences words={where ? `${where} ${wayHints[value]}` : wayHints[value]} />
      </p>
    </div>
  );
}

/** A setting that is on or off, with its words and one line on what it does. */
export function SettingsSwitch({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (on: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-center gap-3">
      <span className="grid min-w-0 flex-1 gap-px">
        <span id={id} className="text-sm">
          {label}
        </span>
        <span data-hint="" className="text-xs text-rail-text-2">
          <Sentences words={hint} />
        </span>
      </span>
      <button type="button" role="switch" aria-checked={on} aria-labelledby={id} data-setting-switch={label} onClick={() => onChange(!on)} className="wx-btn flex shrink-0 items-center gap-1 text-xs text-rail-text-2">
        <span aria-hidden="true" className={cx("relative h-4 w-6 rounded-full border", on ? "border-text bg-text" : "border-border-2 bg-bg-2")}>
          <span className={cx("absolute top-px size-3 rounded-full", on ? "right-px bg-bg" : "left-px bg-text-2")} />
        </span>
        <span aria-hidden="true">{on ? "On" : "Off"}</span>
      </button>
    </div>
  );
}

/**
 * The rail's Settings. A person's own: a look, light or dark, and spacing, kept on this device for each person, row L1.
 * Then whatever the app passes in.
 */
/** `looks` are the looks there are: the base's, or a lookSet with the app's own. `hears` is whether this browser can hear: with false, no key to talk is offered. `inWindow`: in the desktop window, one key for the whole computer does it, and the window's own Settings changes it. */
export function SettingsPanel({ settings, onChange, more, looks = baseLooks, hears = true, inWindow = false, twoWays = false }: { settings: Settings; onChange: (next: Partial<Settings>) => void; more?: ReactNode; looks?: readonly Theme[]; hears?: boolean; inWindow?: boolean; twoWays?: boolean }) {
  const phone = usePhone();
  const noOne = useNoOne();
  return (
    <div data-settings="" className="grid gap-5">
      <SettingsGroup title="Yours">
        <SettingsChoice label="Look" value={settings.look} options={looks.map((l) => ({ id: l.id, name: l.name }))} onChange={(look) => onChange({ look })} />
        <SettingsChoice label="Mode" value={settings.mode} options={modeSettings.map((m) => ({ id: m, name: modeNames[m] }))} onChange={(mode) => onChange({ mode })} />
        <SettingsChoice label="Spacing" value={settings.spacing} options={spacingIds.map((s) => ({ id: s, name: spacingNames[s] ?? s }))} onChange={(spacing) => onChange({ spacing })} />
        {/* Step 2.49: only in an app that says things two ways. The same two names stand on what they change. */}
        {twoWays ? (
          <div className="grid gap-1">
            <SettingsChoice label="How much it says" value={settings.reads} options={readsWays.map((id) => ({ id, name: readsNames[id] }))} onChange={(reads) => onChange({ reads })} />
            <p className="m-0 text-xs text-rail-text-2">
              <Sentences words={settings.reads === "basic" ? "Short and plain." : "All of it."} />
            </p>
          </div>
        ) : null}
        {/* Step 1.27, Nate's note on strip-way-setting: Settings lists it, "with a line that says it shows on a phone and
            on a narrow stage. The filter menu stays the quick door. Both show the same value." */}
        <StripWayChoice label="Strip" value={settings.strip} onChange={(strip) => onChange({ strip })} where="Shows on a phone, and when the page is narrow." inRail />
        {/* Step 1.72, row A8: Nate's ruling, Dec 20, "Each person can change it in the settings." A phone has no such key.
            Step 1.78: beside it, who takes the key before this page hears it. */}
        {phone || !hears || inWindow ? null : (
          <div className="grid gap-1">
            <SettingsChoice label="Key to talk" value={settings.mic} options={micKeyIds.map((id) => ({ id, name: MIC_KEYS[id]?.press.join(" ") ?? "None" }))} onChange={(mic, at) => {
              onChange({ mic });
              // Step 2.50: kept all the same. It talks into any other box now, and into the ask box once something can answer.
              noOne?.tell(at);
            }} />
            <p className="m-0 text-xs text-rail-text-2">
              <Sentences words={["Hold it to talk into the box you are in.", takenWords(settings.mic, "settings")].filter(Boolean).join(" ")} />
            </p>
          </div>
        )}
      </SettingsGroup>
      {more}
    </div>
  );
}
