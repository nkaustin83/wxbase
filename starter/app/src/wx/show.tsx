"use client";
// The workspace reads the address and what the device keeps, so it draws in a browser only.
import dynamic from "next/dynamic";
import { app } from "./app";

/** What stands there until it comes. wx.css keeps it back for half a second, so a page that opens at once never flashes. */
const Coming = () => (
  <p role="status" className="only-if-slow m-0 grid min-h-dvh place-items-center bg-bg text-sm text-text-2">
    Opening {app.name}
  </p>
);

export const Show = dynamic(() => import("./workspace").then((m) => m.Workspace), { ssr: false, loading: Coming });
