"use client";
import { AppMount, type MountPlace, ShellPage } from "@wxbase/shell";
import { useEffect, useState } from "react";
import { Account, type AccountProps, Foot } from "./account";
import { app } from "./app";
import { JOBS } from "./names";
import { appSeam, type HowMany } from "./seam";

/** Who your server says is signed in. What they mark and pick is kept under that `id`. `confirmed` is for who comes from the link in a mail. */
export function Workspace({ me, mails, confirmed }: AccountProps & { confirmed: boolean }) {
  const [seam] = useState(() => appSeam({ id: me.id, name: me.name }));
  const [examples, setExamples] = useState<HowMany>("none");
  useEffect(() => seam.onExamples(setExamples), [seam]);
  /** After the examples are cleared: what brings them back, until it is pressed. */
  const [back, setBack] = useState<(() => Promise<boolean>) | null>(null);
  const clear = async () => {
    const undo = await seam.clearExamples();
    setBack(() => undo);
  };
  /** The one line over the first place. */
  const note = (): MountPlace["note"] => {
    if (back) return { says: "The examples are cleared.", press: { label: "Undo", go: () => void back().then(() => setBack(null)) } };
    if (examples !== "none") return { says: examples === "all" ? "These are examples, so you have something to press." : "Some of these are examples, so you have something to press.", press: { label: "Clear the examples", go: () => void clear() } };
    return confirmed ? { says: "Your email is confirmed." } : undefined;
  };

  /** The rail's places, in order. Each one is a layout, and what it draws. */
  const places: MountPlace[] = [
    {
      id: "home",
      name: "Needs you",
      layout: "brief",
      rail: "home",
      back: "Needs you",
      brief: { checked: "your jobs" },
      note: note(),
    },
    // A list, drawn as a record, so what can be done to it stands at its top: Add a job.
    { id: "jobs", name: "Jobs", layout: "record", of: JOBS, rail: "places" },
  ];
  return (
    <ShellPage>
      <AppMount
        app={app}
        me={{ kind: "person", id: me.id, name: me.name }}
        seam={seam}
        defaults={{ mode: "system" }}
        // With no plug there is no agent and no chat. Give plug and agent, its name, once you have one.
        noAgent="This app has no agent yet."
        places={places}
        pages={[{ id: "account", name: "Your account", body: <Account me={me} mails={mails} /> }]}
        foot={(at) => <Foot name={me.name} open={() => at.openPage("account")} />}
      />
    </ShellPage>
  );
}
