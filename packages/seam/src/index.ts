// @wxbase/seam
// The seam: resolve, actions, act, events, run, feed, and history. The three callers, click, bulk, and ask, all make
// the same request through one builder, row A2. A demo engine behind it runs in memory, so the lab needs no server.
export { type Condition, conditions, demoEngine, type DemoEngine, type DemoOptions } from "./demo";
// Step 2.20: the demo app's long lists, for a lab that shows them.
export { madeOrders, ORDERS, SHIPPED } from "./demo-rows";
export { type TalkStore } from "./demo-talk";
export { actions as exampleActions, demo as demoData, type ExampleData, type Item, type SeedLine, type Someone, worst as worstData } from "./example";
export { byAsk, byBulk, byClick, byGroup, type Reader, request, type Seam } from "./seam";
export { hostHere, type HostPort, hostPort, type SignedIn, signInWithBrowser } from "./host";
export { DEMO_UNREAD, demoPort, type Live, type PickUp, seamPort, STOPPED, type Think, thinkingPort, type Thought } from "./port";
