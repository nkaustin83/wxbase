"use client";
// The workspace reads the address and what the device keeps, so it draws in a browser only.
import dynamic from "next/dynamic";

export const Show = dynamic(() => import("./workspace").then((m) => m.Workspace), { ssr: false });
