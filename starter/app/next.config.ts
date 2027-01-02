import type { NextConfig } from "next";

const config: NextConfig = {
  // The folder wxbase is a part of this app. Next would else take a lock file further up for the app's own.
  turbopack: { root: import.meta.dirname },
  // The terminal stays calm, so a link that is printed there is easy to find. Take this line out to see each request.
  logging: { incomingRequests: false },
  // Next.js puts a round button of its own over the foot of the page, where the person's name is. What goes wrong still shows.
  devIndicators: false,
  poweredByHeader: false,
  // Next.js would write its own words into AGENTS.md at each start, and git would show a change nobody made. AGENTS.md here says the same.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // No other site may show this app in a frame, where a press could be stolen.
  headers: async () => [{ source: "/:path*", headers: [{ key: "x-frame-options", value: "DENY" }, { key: "x-content-type-options", value: "nosniff" }, { key: "referrer-policy", value: "strict-origin-when-cross-origin" }] }],
};
export default config;
