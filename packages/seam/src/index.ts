// @wxbase/seam
// The seam: resolve, actions, act, events, run, feed, and history. The three callers, click, bulk, and ask, all make
// the same request through one builder, row A2. A demo engine behind it runs in memory, so the lab needs no server.
export { type Condition, conditions, demoEngine, type DemoEngine, type DemoOptions } from "./demo";
export { type TalkStore } from "./demo-talk";
export { actions as exampleActions, demo as demoData, type ExampleData, type Item, type SeedLine, type Someone, worst as worstData } from "./example";
export { byAsk, byBulk, byClick, type Reader, request, type Seam } from "./seam";
export { DEMO_UNREAD, demoPort, seamPort, STOPPED, type Think, thinkingPort, type Thought } from "./port";
