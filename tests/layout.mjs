import test from "node:test";
import assert from "node:assert/strict";
import { fit, place, pathFor } from "../src/layout.ts";
const a = { x: -1440, y: 30, width: 1440, height: 900 },
  b = { x: -600, y: 50, width: 460, height: 220 };
test("short notes stay compact", () =>
  assert.deepEqual(fit(a, b, 24, 80, false), b));
test("long notes stop at 80 percent", () =>
  assert.equal(fit(a, b, 9000, 20, false).height, 720));
test("lower windows grow up", () =>
  assert.equal(fit(a, { ...b, y: 710 }, 600, 15, false).y, 330));
test("optional width has a cap", () =>
  assert.equal(fit(a, b, 20, 5000, true).width, 864));
test("snap across negative coordinates", () =>
  assert.equal(place(a, { ...b, x: -1430 }, true).x, -1440));
test("stale positions remain visible", () =>
  assert.equal(place(a, { ...b, x: 300 }).x, -460));
test("vault paths only", () => {
  assert.equal(pathFor("Inbox/Today"), "Inbox/Today.md");
  for (const v of ["../note", "/x", "x/../y", ".obsidian/x", "C:/note", ""])
    assert.throws(() => pathFor(v));
});

test("shrinking a tall upper window keeps its top edge", () => {
  const tall = { ...b, y: 133, height: 759 };
  assert.equal(fit(a, tall, 80, 100, false).y, tall.y);
});

test("delayed layout events must match both dimensions and the settling deadline", async () => {
  const { matchesResize } = await import("../src/layout.ts");
  const request = { ...b, until: 600 };
  assert(matchesResize(request, b, 250));
  assert(!matchesResize(request, { ...b, width: b.width + 1 }, 250));
  assert(!matchesResize(request, { ...b, height: b.height + 1 }, 250));
  assert(!matchesResize(request, b, 601));
  assert(!matchesResize(undefined, b, 0));
});
