import { looks as baseLooks, type Theme } from "@wxbase/tokens";
import type { ReactNode } from "react";
import { MIC_KEYS, takenWords } from "./mic-keys";
import { useNoOne } from "./no-one";
import { usePhone } from "./phone";
import { readsNames, readsWays } from "./reads-ways";
import { Sentences } from "./sentences";
import { micKeyIds, type ModeSetting, modeSettings, type Settings, spacingIds } from "./settings";
import { SettingsChoice, SettingsGroup, StripWayChoice } from "./settings-panel";

// A person's own settings, in the rail. Its parts are in settings-panel.tsx, which other places draw from too. This comes after the page's
// start, step 2.65, in later.ts.

// Step 1.49: System follows the device's own light and dark.
const modeNames: Record<ModeSetting, string> = { light: "Light", dark: "Dark", system: "System" };
const spacingNames: Record<string, string> = { comfortable: "Comfortable", compact: "Compact" };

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
