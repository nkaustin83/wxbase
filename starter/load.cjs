// Apart from start.cjs, since a very old Node can't read the word import() and would stop with an error of its own.
import("./make.mjs").then(function (m) {
  return m.main(process.argv.slice(2));
}).then(
  function (code) {
    process.exitCode = code;
  },
  function (e) {
    console.error(e && e.message ? e.message : e);
    process.exitCode = 1;
  },
);
