#!/usr/bin/env node
// The first file of `npx -y github:nkaustin83/wxbase my-app`. Step 2.63.
// It is written in the words every Node knows, so an old one can read it, say that it is too old, and stop before anything is written.
// The oldest that works was found by trying: 22.16 is the first with the two things the app's database needs, node:sqlite with no flag and
// a statement that can name its columns. 23.11 is the first of its line with both.
var v = process.versions.node.split(".").map(Number);
var works = (v[0] === 22 && v[1] >= 16) || (v[0] === 23 && v[1] >= 11) || v[0] >= 24;
if (!works) {
  console.error("This needs Node 22.16 or newer. Yours is " + process.versions.node + ".\nGet a newer one at https://nodejs.org, open a new terminal, and run the same line again. Nothing was made.");
  process.exit(1);
}
require("./load.cjs");
