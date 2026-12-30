import test from "node:test";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const bundle = buildSync({
  entryPoints: ["src/navigation.ts"],
  bundle: true,
  platform: "node",
  packages: "external",
  write: false,
});
const module = {};
new Function("module", "require", bundle.outputFiles[0].text)(module, (id) =>
  id === "obsidian"
    ? { MarkdownView: class {}, Notice: class {} }
    : require(id),
);
const { Navigation } = module.exports;

function harness(paths) {
  const files = new Map(paths.map((path) => [path, { path }]));
  const opened = [];
  return {
    opened,
    p: {
      app: { vault: { getFileByPath: (path) => files.get(path) } },
      show: async (file) => opened.push(file),
    },
  };
}

test("navigation replays TFiles and truncates forward history", async () => {
  const { p, opened } = harness(["A.md", "B.md", "C.md"]);
  const navigation = new Navigation();
  navigation.visit("A.md");
  navigation.visit("B.md");
  await navigation.back(p);
  assert.equal(opened[0].path, "A.md");
  navigation.visit("C.md");
  await navigation.forward(p);
  assert.equal(opened.length, 1);
});

test("rename and remove keep the current history position coherent", async () => {
  const { p, opened } = harness(["A.md", "B.md"]);
  const navigation = new Navigation();
  navigation.visit("A.md");
  navigation.visit("B.md");
  navigation.visit("A.md");
  navigation.visit("B.md");
  navigation.rename("A.md", "Renamed.md");
  navigation.remove("Renamed.md");
  await navigation.back(p);
  assert.equal(opened[0].path, "B.md");
});

test("missing history entries are discarded without opening a note", async () => {
  const { p, opened } = harness(["A.md"]);
  const navigation = new Navigation();
  navigation.visit("Gone.md");
  navigation.visit("A.md");
  await navigation.back(p);
  assert.equal(opened.length, 0);
  await navigation.back(p);
  assert.equal(opened.length, 0);
});
