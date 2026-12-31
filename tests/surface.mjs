import test from "node:test";
import { suppressWindowsAccent } from "../src/surface.ts";

test("Windows accent suppression is reversible and optional", () => {
  const calls = [];
  const restore = suppressWindowsAccent({
    getAccentColor: () => "#123456",
    setAccentColor: (color) => calls.push(color),
  });
  assert.deepEqual(calls, [false]);
  restore();
  assert.deepEqual(calls, [false, "#123456"]);
  suppressWindowsAccent({})();
  suppressWindowsAccent({ setAccentColor() { throw Error("closed"); } })();
});
import assert from "node:assert/strict";
import { surfaceFor, surfaceState, applyAcrylic } from "../src/surface.ts";

test("native materials are limited to compatible desktops", () => {
  assert.equal(surfaceFor("darwin"), "mac");
  assert.equal(surfaceFor("linux"), "solid");
  assert.equal(surfaceFor("win32", "10.0.22621"), "acrylic");
  assert.equal(surfaceFor("win32", "10.0.22000"), "solid");
});

test("fallback preserves saved Mac preferences without simulating glass", () => {
  const prefs = Object.freeze({ glass: true, frost: true, preset: "Glass" });
  assert.deepEqual(surfaceState("solid", prefs), {
    glass: false,
    frost: false,
    preset: "Native",
  });
  assert.deepEqual(surfaceState("mac", prefs), prefs);
  assert.equal(
    surfaceState("acrylic", { ...prefs, frost: false }).glass,
    false,
  );
  assert.equal(surfaceState("acrylic", prefs).frost, true);
});

test("Acrylic clears the native effect and restores theme color after failure", () => {
  const calls = [];
  const win = {
    setBackgroundMaterial(value) {
      calls.push(value);
      if (value === "acrylic") throw Error("unsupported");
    },
    setBackgroundColor(value) {
      calls.push(value);
    },
  };
  assert.equal(applyAcrylic(win, true, "#123456"), false);
  assert.deepEqual(calls, ["acrylic", "none", "#123456"]);
});

test("Acrylic applies and clears the actual window background", () => {
  const calls = [];
  const win = {
    setBackgroundMaterial: (value) => calls.push(value),
    setBackgroundColor: (value) => calls.push(value),
  };
  assert(applyAcrylic(win, true, "#202020"));
  assert(applyAcrylic(win, false, "#202020"));
  assert.deepEqual(calls, ["acrylic", "#00000000", "none", "#202020"]);
});

test("window capabilities are recomputed and tolerate a detached bridge", async () => {
  const { windowSurface } = await import("../src/surface.ts");
  assert.equal(windowSurface(null, null), "solid");
  assert.equal(
    windowSurface(
      {
        getCurrentWindow() {
          throw Error("gone");
        },
      },
      null,
    ),
    "solid",
  );
  const native = {
    setBackgroundColor() {},
    setVibrancy() {},
    setBackgroundMaterial() {},
  };
  assert.equal(windowSurface(null, null, native), surfaceFor());
  assert.equal(windowSurface(null, null, {}), "solid");
});

test("a broken Mac helper falls back to Electron, then to opaque if needed", async () => {
  const { applyMacSurface } = await import("../src/surface.ts");
  const calls = [];
  const win = {
    getNativeWindowHandle: () => Buffer.alloc(8),
    setBackgroundColor: (value) => calls.push(value),
    setVibrancy: (value) => calls.push(value),
  };
  const helper = {
    surface() {
      throw Error("mismatch");
    },
  };
  assert(applyMacSurface(win, helper, true, true, () => "#123456"));
  assert.deepEqual(calls, ["#00000000", "popover"]);
  win.setVibrancy = () => {
    throw Error("unavailable");
  };
  assert(!applyMacSurface(win, helper, true, true, () => "#123456"));
  assert.equal(calls.at(-1), "#123456");
});
