import { firstLook, firstLookTag, tokensCss } from "@wxbase/tokens";
import type { Metadata, Viewport } from "next";
import { app } from "@/wx/app";
import "@/wx/wx.css";

export const metadata: Metadata = { title: app.name };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", interactiveWidget: "resizes-content" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* The looks' colors, sizes and fonts. Without them the page draws with no look, and nothing fails. */}
        <style dangerouslySetInnerHTML={{ __html: tokensCss() }} />
        {/* It puts the look a person kept on the page before anything is drawn. */}
        <script {...firstLookTag({ app: app.id, mode: "system" })} dangerouslySetInnerHTML={{ __html: firstLook }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
