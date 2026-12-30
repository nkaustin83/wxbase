"use client";
import { AppMount, type MountPlace, ShellPage } from "@wxbase/shell";
import { useState } from "react";
import { app, ownMode } from "./app";
import { EVERY, startSeam } from "./engine";

/** The rail's places, in order. Each one is a layout, and what it draws. */
const PLACES: MountPlace[] = [
  { id: "home", name: "Needs you", layout: "brief", rail: "home", back: "the Brief", brief: { checked: "the job list" } },
  { id: "jobs", name: "Jobs", layout: "collection", list: EVERY, empty: "No jobs yet." },
];

/** `id` and `name` are who your server says is signed in. What a person marks and picks is kept under that `id`. */
export function Workspace({ id, name }: { id: string; name: string }) {
  const [seam] = useState(startSeam);
  return (
    <ShellPage>
      <AppMount
        app={app}
        me={{ kind: "person", id, name }}
        seam={seam}
        ownMode={ownMode}
        // With no plug there is no agent and no chat. Give plug and agent, its name, once you have one.
        noAgent="This app has no agent yet."
        places={PLACES}
        // The way back. The old pages have a layout of their own, so a plain link and a whole load are right.
        foot={() => (
          // eslint-disable-next-line @next/next/no-html-link-for-pages
          <a href="/" className="inline-flex items-center px-2 text-sm text-rail-text-2 underline max-desk:min-h-[var(--wx-press-area)]">
            The old pages
          </a>
        )}
      />
    </ShellPage>
  );
}
