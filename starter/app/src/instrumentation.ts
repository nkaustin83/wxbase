// Runs once as the server starts, before it answers anything.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await (await import("./server/start")).start();
}
