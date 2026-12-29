import { firstLookTag, tokensCss } from "@wxbase/tokens";
import type { Metadata, Viewport } from "next";
import { app, ownMode } from "@/wx/app";
import "@/wx/wx.css";

export const metadata: Metadata = { title: app.name };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", interactiveWidget: "resizes-content" };

/** A root layout of its own. Put nothing of your old one in it: no font, no class, no sheet. */
export default function WxLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: tokensCss() }} />
        {/* It puts the kept look on the page before anything is drawn, so it can't wait. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/first-look.js" {...firstLookTag({ app: app.id, ownMode })} />
      </head>
      <body>{children}</body>
    </html>
  );
}
