/** An address this app does not have. */
export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-content-center justify-items-start gap-3 bg-bg p-4 text-text">
      <h1 className="m-0 font-display text-xl font-label">There is no page here.</h1>
      <a href="/" className="wx-btn rounded-sm text-sm text-text-2 underline hover:text-text">
        Go to the first page
      </a>
    </main>
  );
}
