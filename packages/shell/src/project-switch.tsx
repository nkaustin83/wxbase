import { PickMenu } from "@wxbase/ui";
import { useEffect, useRef } from "react";
import { usePhone } from "./phone";
// The type only. project.ts knows the places, and they know the shell, which draws this.
import type { ProjectNow } from "./project";

/** What names a project in a line: its scope, when it has one, or its name. */
export const lineOf = (p: { name: string; scope?: string | undefined }) => p.scope ?? p.name;

// A switch starts the page fresh, so the button that was pressed is gone with it. The next one takes focus, for a person who
// works by the keyboard. Kept out here, since nothing in the page lives through the switch.
let switched = false;

/**
 * Step 2.11, rows S1 and S7a, Nate's pick on rail-switch-foot: "Yes, both". The scope line under the app's name, as a button
 * that opens the app's projects. The rail draws it only when there are two or more.
 */
export function ProjectSwitch({ project }: { project: ProjectNow }) {
  const button = useRef<HTMLButtonElement>(null);
  const phone = usePhone();
  useEffect(() => {
    // On a phone the rail closes with the switch, so there is no button to look at.
    if (switched && !phone) button.current?.focus({ preventScroll: true });
    switched = false;
  }, [phone]);
  const now = project.all.find((p) => p.id === project.id);
  if (!now) return null;
  return (
    <PickMenu
      button={button}
      label={`${lineOf(now)}. Switch project`}
      title="Projects"
      value={project.id}
      options={project.all.map((p) => ({ id: p.id, name: p.name, ...(p.scope && p.scope !== p.name ? { more: p.scope } : {}) }))}
      onPick={(id) => {
        switched = id !== project.id;
        project.go(id);
      }}
      // The line is one small row. Its press area is as tall as the app's own two rows, over the name, which is no button.
      className="relative max-w-full justify-self-start rounded-sm text-xs text-rail-text-2 before:absolute before:-inset-x-2 before:-top-3 before:-bottom-2 hover:text-rail-text"
    >
      {lineOf(now)}
    </PickMenu>
  );
}
