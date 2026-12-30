import test from "node:test";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const bundle = buildSync({
  entryPoints: ["src/main.ts"],
  bundle: true,
  platform: "node",
  packages: "external",
  write: false,
});
const plugin = {};
const obsidian = new Proxy({}, { get: () => class {} });
new Function("module", "require", bundle.outputFiles[0].text)(plugin, (id) =>
  id === "obsidian" ? obsidian : require(id),
);

test("settings save without reapplying unrelated native window options", () => {
  const p = new plugin.exports.default();
  let saves = 0;
  p.save = () => saves++;
  p.win = {
    document: {
      body: {
        addClass() {},
        toggleClass() {},
        dataset: {},
        style: { setProperty() {} },
      },
    },
  };
  p.s.glass = false;
  p.bw = { isDestroyed: () => false };
  p.changed("note");
  p.changed("tint");
  let pinned;
  p.toolbar = () => {};
  p.bw.setAlwaysOnTop = (value) => (pinned = value);
  p.changed("pin");
  assert.equal(pinned, p.s.pin);
  p.bw.isDestroyed = () => true;
  p.changed("spaces");
  assert.equal(saves, 4);
});

test("capture preferences take effect on the next show without replacing an open note", async () => {
  const p = new plugin.exports.default();
  p.save = () => {};
  p.win = {};
  p.bw = { isDestroyed: () => false, show() {}, focus() {} };
  p.remote = {
    screen: { getCursorScreenPoint() {}, getDisplayNearestPoint() {} },
  };
  p.setGhost = p.style = p.toolbar = p.resize = () => {};
  const captures = [];
  p.capture = async (mode) => captures.push([mode, p.s.note]);
  p.s.note = "Other.md";
  p.changed("note");
  assert.deepEqual(captures, []);
  await p.show();
  await p.show();
  assert.deepEqual(captures, [["Fixed", "Other.md"]]);
  p.s.mode = "View";
  p.changed("mode");
  await p.show();
  p.changed("view");
  await p.show();
  assert.equal(captures.length, 3);
});

test("panel changes update the open side without moving focus", async () => {
  const p = new plugin.exports.default();
  p.save = () => {};
  p.win = {};
  p.bw = { isDestroyed: () => false };
  for (const side of ["left", "right"]) {
    let state;
    p[side] = {
      setViewState(value) {
        state = value;
      },
    };
    p.s[side] = "outline";
    p.changed(side);
    await p.queue;
    assert.deepEqual(state, { type: "outline", active: false });
  }
});

test("changing shortcuts leaves the local toggle server running", () => {
  const p = new plugin.exports.default();
  p.save = () => {};
  let stops = 0;
  p.stopServer = () => stops++;
  const registered = new Set();
  p.remote = {
    globalShortcut: {
      register: (key) => registered.add(key),
      unregister: (key) => registered.delete(key),
    },
  };
  for (const key of ["shortcut", "peek", "selection"]) {
    p.s[key] = "Command+" + (registered.size + 1);
    p.changed(key);
  }
  assert.equal(registered.size, 3);
  assert.equal(stops, 0);
  p.changed("port");
  assert.equal(stops, 1);
  assert.equal(registered.size, 3);
});

test("live appearance and window preferences reach the popout", () => {
  const p = new plugin.exports.default();
  const classes = new Set(),
    values = new Map();
  const body = {
    addClass: (name) => classes.add(name),
    toggleClass: (name, on) => (on ? classes.add(name) : classes.delete(name)),
    dataset: {},
    style: { setProperty: (key, value) => values.set(key, value) },
    querySelectorAll: () => [{}],
  };
  p.win = {
    document: { body },
    getComputedStyle: () => ({ getPropertyValue: () => "#123456" }),
  };
  p.save = p.resize = () => {};
  p.current = () => true;
  let spaces, throttling, buttons, surface;
  p.bw = {
    isDestroyed: () => false,
    setAlwaysOnTop: (value) => assert.equal(value, p.s.pin),
    setVisibleOnAllWorkspaces(value, options) {
      assert.equal(options.skipTransformProcessType, true);
      assert.equal(options.visibleOnFullScreen, value);
      assert.notEqual(spaces, value);
      spaces = value;
    },
    setWindowButtonVisibility: (value) => (buttons = value),
    setBackgroundColor() {},
    getNativeWindowHandle() {},
  };
  p.helper = {
    surface(_, glass, frost) {
      surface = [glass, frost];
      return true;
    },
  };
  p.remote = {
    getCurrentWindow: () => ({
      webContents: { setBackgroundThrottling: (value) => (throttling = value) },
    }),
  };
  for (const [key, value] of Object.entries({
    spaces: false,
    awake: true,
    hideTabs: false,
    zen: true,
    frost: true,
    tint: 47,
    size: 19,
    font: "Georgia",
    radius: 10,
    padding: 14,
    preset: "Paper",
  })) {
    p.s[key] = value;
    p.changed(key);
  }
  p.style();
  p.style();
  assert.equal(spaces, false);
  assert.equal(throttling, false);
  assert(classes.has("foli-zen"));
  assert(!classes.has("foli-clean"));
  assert.equal(body.dataset.foli, "Paper");
  assert.deepEqual(Object.fromEntries(values), {
    "--foli-tint":
      process.platform === "darwin"
        ? (380 * 47) / (100 + 2.8 * 47) + "%"
        : "47%",
    "--foli-size": "19px",
    "--foli-font": "Georgia",
    "--foli-radius": "10px",
    "--foli-pad": "14px",
  });
  if (process.platform === "darwin") {
    assert.equal(buttons, true);
    assert.deepEqual(surface, [true, true]);
    assert(classes.has("foli-frost"));
    for (const [input, expected] of [
      [0, 0],
      [100, 100],
      [30, 62],
    ]) {
      p.s.tint = input;
      p.style("tint");
      assert.equal(Math.round(parseFloat(values.get("--foli-tint"))), expected);
      assert.equal(p.s.tint, input);
    }
    p.s.frost = false;
    p.style("frost");
    assert.equal(values.get("--foli-tint"), "30%");
    assert(!classes.has("foli-frost"));
    p.s.frost = true;
    p.s.glass = false;
    p.changed("glass");
    assert.deepEqual(surface, [false, true]);
  }
});

test("preferences reveal only automatically hidden windows without taking focus", () => {
  const p = new plugin.exports.default();
  let previews = 0;
  p.bw = { isDestroyed: () => false, showInactive: () => previews++ };
  p.resize = () => {};
  p.hidden = true;
  p.previewPreferences();
  assert.equal(previews, 0);
  assert.equal(p.hidden, true);
  p.hiddenOnBlur = true;
  p.previewPreferences();
  p.previewPreferences();
  assert.equal(previews, 1);
  assert.equal(p.hidden, false);
  assert.equal(p.hiddenOnBlur, false);
});

test("rename follows fixed note, pins and recent entries without changing window pin", () => {
  const p = new plugin.exports.default();
  p.save = () => {};
  p.s.pin = false;
  p.s.pinned = ["Scratchpad.md"];
  p.s.recent = ["Other.md", "Scratchpad.md"];
  p.trackPath("Scratchpad.md", "Ideas.md");
  assert.equal(p.s.note, "Ideas.md");
  assert.deepEqual(p.s.pinned, ["Ideas.md"]);
  assert.deepEqual(p.s.recent, ["Other.md", "Ideas.md"]);
  p.trackPath("Ideas.md");
  assert.deepEqual(p.s.pinned, []);
  assert.deepEqual(p.s.recent, ["Other.md"]);
  assert.equal(p.s.pin, false);
});

test("window actions fit, center, change text, and toggle transparency", () => {
  const p = new plugin.exports.default();
  const calls = [];
  p.save = () => calls.push("save");
  p.toolbar = () => calls.push("toolbar");
  p.resize = () => calls.push("resize");
  p.s.dynamic = false;
  p.fit();
  assert.equal(p.s.dynamic, true);
  assert.deepEqual(calls, ["save", "toolbar", "resize"]);

  const display = {
    id: 7,
    workArea: { x: -1200, y: 40, width: 1200, height: 800 },
  };
  let moved;
  p.area = () => display;
  p.bw = {
    isDestroyed: () => false,
    getBounds: () => ({ x: -1100, y: 100, width: 460, height: 220 }),
  };
  p.move = (bounds) => (moved = bounds);
  p.centerWindow();
  assert.deepEqual(moved, { x: -830, y: 330, width: 460, height: 220 });
  assert.deepEqual(p.s.positions[7], moved);

  const changed = [];
  p.changed = (key) => changed.push(key);
  p.s.size = 16;
  p.changeText(1);
  p.changeText(0);
  p.changeText(-100);
  assert.equal(p.s.size, 12);
  p.toggleTransparency();
  assert.deepEqual(changed, ["size", "size", "size", "glass"]);
});

test("manual resize disables fitting while a move leaves it enabled", () => {
  const p = new plugin.exports.default();
  const listeners = new Map();
  const bw = {
    on(name, callback) {
      listeners.set(name, callback);
    },
    removeListener() {},
    isDestroyed: () => false,
    setMinimumSize() {},
  };
  const body = {
    addEventListener() {},
    removeEventListener() {},
    append() {},
  };
  const document = {
    body,
    querySelector: () => null,
    createElement: () => ({
      setAttribute() {},
      addEventListener() {},
      removeEventListener() {},
      remove() {},
      dataset: {},
    }),
    addEventListener() {},
    removeEventListener() {},
    defaultView: {
      requestAnimationFrame() {
        return 0;
      },
      cancelAnimationFrame() {},
    },
  };
  const w = {
    addEventListener() {},
    removeEventListener() {},
    document,
  };
  const previous = {
    window: globalThis.window,
    ResizeObserver: globalThis.ResizeObserver,
    MutationObserver: globalThis.MutationObserver,
  };
  globalThis.window = {
    clearTimeout() {},
    setTimeout() {
      return 0;
    },
  };
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  globalThis.MutationObserver = class {
    observe() {}
    disconnect() {}
  };
  try {
    p.win = w;
    p.bw = bw;
    p.save = () => {};
    p.toolbar = () => {};
    p.s.dynamic = true;
    p.attach();
    listeners.get("move")();
    assert.equal(p.s.dynamic, true);
    listeners.get("will-resize")();
    assert.equal(p.s.dynamic, false);
  } finally {
    p.cleanup.splice(0).forEach((cleanup) => cleanup());
    globalThis.window = previous.window;
    globalThis.ResizeObserver = previous.ResizeObserver;
    globalThis.MutationObserver = previous.MutationObserver;
  }
});
