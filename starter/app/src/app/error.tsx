"use client";
import { Button } from "@wxbase/ui";

export default function Broke({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="grid min-h-dvh place-content-center gap-3 bg-bg p-4 text-text">
      <h1 className="m-0 font-display text-xl font-label">This page did not open.</h1>
      <Button tone="primary" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}
