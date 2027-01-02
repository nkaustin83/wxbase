# For an agent that works on this app

- Read `README.md` first. It says where things are.
- Never edit a file in `wxbase/`. It is a read only copy, and `npm run check` fails on a change there. What an app adds comes through the props of `AppMount` in `src/wx/workspace.tsx`.
- How the page reads what you give it: `wxbase/packages/shell/start/README.md`. What each call is for: `wxbase/packages/seam/src/seam.ts`.
- The server decides who is asking, by their session, in `src/app/api/wx/route.ts`. Every read and every change names that person. Never take it from what the page says.
- This Next.js is newer than what you learned. Read the page you need in `node_modules/next/dist/docs/` before you write for it.
- Run `npm run check` and `npm run build` before you say that something is done.
