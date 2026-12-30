"use client";
// The smallest page that draws the whole workspace. Copy this file and engine.ts into your app.
// It draws in a browser only. In Next.js, load it from another client file, with server drawing off:
//   const Workspace = dynamic(() => import("./workspace").then((m) => m.Workspace), { ssr: false });
import { AppMount, type MountPlace, ShellPage } from "@wxbase/shell";
import { tokensCss } from "@wxbase/tokens";
import { useState } from "react";
import { EVERY, startSeam } from "./engine";

/** The rail's places, in order. Each one is a layout, and what it draws. */
const PLACES: MountPlace[] = [
  { id: "home", name: "Needs you", layout: "brief", rail: "home", back: "the Brief", brief: { checked: "the job list" } },
  { id: "jobs", name: "Jobs", layout: "collection", list: EVERY, empty: "No jobs yet." },
];

export function Workspace() {
  const [seam] = useState(startSeam);
  return (
    <>
      {/* The two looks' colors, sizes and fonts. Without them the page draws with no look, and nothing fails. */}
      <style>{tokensCss()}</style>
      <ShellPage>
        <AppMount
          app={{ id: "start", name: "Start", scope: "A small app", mark: "S" }}
          me={{ kind: "person", id: "you", name: "You" }}
          seam={seam}
          // With no plug there is no agent and no chat. Give plug and agent, its name, once you have one.
          noAgent="This app has no agent yet."
          places={PLACES}
        />
      </ShellPage>
    </>
  );
}
