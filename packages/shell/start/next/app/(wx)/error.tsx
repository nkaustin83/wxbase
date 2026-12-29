"use client";
// Your old error page went with the old pages. Without this one, a WX page that breaks shows Next's own bare page.
import { Button } from "@wxbase/ui";

export default function WxError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="grid min-h-dvh place-content-center gap-3 bg-bg p-4 text-text">
      <h1 className="m-0 font-display text-xl font-label">This page did not open.</h1>
      <Button tone="primary" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}
