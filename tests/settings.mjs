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
  p.helper = { selection() {} };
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
    surface(_, glass, frost, opacity) {
      surface = [glass, frost, opacity];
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
  assert.equal(spaces, process.platform === "win32" ? undefined : false);
  assert.equal(throttling, false);
  assert(classes.has("foli-zen"));
  assert(!classes.has("foli-clean"));
  assert.equal(body.dataset.foli, "Paper");
  assert.deepEqual(Object.fromEntries(values), {
    "--foli-tint": "47%",
    "--foli-size": "19px",
    "--foli-font": "Georgia",
    "--foli-radius": "10px",
    "--foli-pad": "14px",
  });
  if (process.platform === "darwin") {
    assert.equal(buttons, true);
    assert.deepEqual(surface, [true, true, 0.47]);
    assert(classes.has("foli-frost"));
    for (const input of [0, 100, 30]) {
      p.s.tint = input;
      p.style("tint");
      assert.deepEqual(surface, [true, input > 0, input / 100]);
      assert.equal(values.get("--foli-tint"), input + "%");
      assert.equal(p.s.tint, input);
    }
    p.s.frost = false;
    p.style("frost");
    assert.equal(values.get("--foli-tint"), "30%");
    assert(!classes.has("foli-frost"));
    assert.deepEqual(surface, [true, false, 0.3]);
    p.s.frost = true;
    p.s.glass = false;
    p.changed("glass");
    assert.deepEqual(surface, [false, true, 0.3]);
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

test("turning off automatic height keeps the current window during a resize", () => {
  const p = new plugin.exports.default();
  const bounds = { x: 100, y: 100, width: 480, height: 360 };
  p.win = { closed: false };
  p.bw = { isDestroyed: () => false, getBounds: () => bounds };
  p.area = () => ({
    id: 7,
    workArea: { x: 0, y: 0, width: 1200, height: 800 },
  });
  p.save = p.toolbar = p.resize = () => {};
  p.s.dynamic = true;
  p.s.manual = 200;
  p.settled = 1;
  p.flip("dynamic");
  assert.equal(p.s.dynamic, false);
  assert.equal(p.s.manual, bounds.height);
  assert.deepEqual(p.s.positions[7], bounds);
  p.flip("dynamic");
  assert.equal(p.s.dynamic, true);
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
    cancelAnimationFrame() {},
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
    // Late callbacks from a closed popout must not pin or resize its replacement.
    p.s.dynamic = true;
    p.bw = {
      setAlwaysOnTop() {
        throw Error("stale pin");
      },
    };
    listeners.get("will-resize")();
    listeners.get("blur")();
    assert.equal(p.s.dynamic, true);
    assert.equal(p.pinFailed, false);
  } finally {
    p.cleanup.splice(0).forEach((cleanup) => cleanup());
    globalThis.window = previous.window;
    globalThis.ResizeObserver = previous.ResizeObserver;
    globalThis.MutationObserver = previous.MutationObserver;
  }
});

test("Peek uses an existing note in New mode and leaves a visible editor alone", async () => {
  const p = new plugin.exports.default();
  const file = { path: "Example.md", extension: "md" };
  p.s.mode = "New";
  p.s.recent = ["missing.md", file.path];
  p.app = {
    vault: { getFileByPath: (path) => (path === file.path ? file : null) },
  };
  let opens = 0;
  p.show = async (target, preview) => {
    assert.equal(target, file);
    assert.equal(preview, true);
    opens++;
    p.win = {};
  };
  p.bw = { hide() {}, isFocused: () => true };
  p.setGhost = () => {};
  await p.peek();
  await p.peek();
  assert(p.hidden);
  p.hidden = false;
  await p.peek();
  assert(!p.hidden);
  assert.equal(opens, 1);
});

test("Peek never creates an empty note", async () => {
  const p = new plugin.exports.default();
  p.app = { vault: { getFileByPath: () => null } };
  await assert.rejects(p.peek(), /Open a note/);
});

test("fitting stops when the desktop ignores bounds without changing preferences", () => {
  const p = new plugin.exports.default();
  const original = globalThis.window;
  const bounds = { x: 0, y: 0, width: 460, height: 220 };
  const content = {
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ height: 650 }),
  };
  p.current = () => true;
  p.anchor = bounds;
  p.area = () => ({ workArea: { ...bounds, height: 1000 } });
  p.leaf = {
    view: {
      containerEl: {
        querySelector: () => content,
        getBoundingClientRect: () => ({ top: 10 }),
      },
    },
  };
  p.bw = { isDestroyed: () => false, getBounds: () => bounds };
  p.win = { matchMedia: () => ({ matches: false }) };
  let moves = 0;
  p.move = () => {
    assert(++moves <= 60);
  };
  try {
    globalThis.window = {
      cancelAnimationFrame() {},
      requestAnimationFrame: (fn) => fn(),
    };
    p.measure();
    assert(moves > 0);
    assert(p.s.dynamic);
    assert.deepEqual(p.s.positions, {});
  } finally {
    globalThis.window = original;
  }
});

test(
  "standard Mac build applies native popover frost and clears it for split panes",
  { skip: process.platform !== "darwin" },
  () => {
    const p = new plugin.exports.default();
    let panes = 1;
    const calls = [];
    const body = {
      addClass() {},
      toggleClass() {},
      dataset: {},
      style: { setProperty() {} },
      querySelectorAll: () => Array(panes),
    };
    p.win = {
      document: { body },
      getComputedStyle: () => ({ getPropertyValue: () => "#123456" }),
    };
    p.bw = {
      isDestroyed: () => false,
      setBackgroundColor: (value) => calls.push(value),
      setVibrancy: (value) => calls.push(value),
    };
    p.current = () => true;
    p.s.frost = true;
    p.style("frost");
    p.s.tint = 0;
    p.style("tint");
    assert.equal(calls.at(-1), null);
    p.s.tint = 30;
    calls.length = 0;
    p.style("tint");
    panes = 2;
    p.style("glass");
    assert.deepEqual(calls, ["#00000000", "popover", "#123456", null]);
    assert(p.s.glass && p.s.frost);
  },
);

test("helper-free shortcuts leave selection unbound and release only owned keys", async () => {
  const p = new plugin.exports.default();
  const keys = new Map([["Taken", () => {}]]);
  p.remote = {
    globalShortcut: {
      register(key, callback) {
        if (keys.has(key)) return false;
        keys.set(key, callback);
        return true;
      },
      unregister: (key) => keys.delete(key),
    },
  };
  p.s.shortcut = "Taken";
  p.s.selection = "Select";
  p.s.peek = "Preview";
  let previews = 0;
  p.peek = () => previews++;
  p.integrate("peek");
  assert.deepEqual([...keys.keys()], ["Taken", "Preview"]);
  keys.get("Preview")();
  await p.queue;
  assert.equal(previews, 1);
  p.clearKeys();
  assert.deepEqual([...keys.keys()], ["Taken"]);
  assert.equal(p.s.selection, "Select");
});

test("Hold to Peek reuses the last note, ignores repeats and cancels on editing", async () => {
  const p = new plugin.exports.default();
  const old = globalThis.window;
  const timers = new Map();
  let held = true,
    shows = 0;
  const file = { path: "Last.md", extension: "md" };
  const events = new EventTarget();
  p.helper = { held: () => held };
  p.s.mode = "New";
  p.current = () => file;
  p.bw = { hide() {}, isFocused: () => true };
  p.setGhost = () => {};
  p.show = async (target, preview) => {
    assert.equal(target, file);
    assert(preview);
    p.win = events;
    p.hidden = false;
    shows++;
  };
  p.attachPreview(events);
  globalThis.window = {
    setInterval: (fn) => {
      timers.set(1, fn);
      return 1;
    },
    clearInterval: (id) => timers.delete(id),
  };
  try {
    await p.peek(true);
    await p.peek(true);
    assert.equal(shows, 1);
    timers.get(1)();
    assert(!p.hidden);
    held = false;
    timers.get(1)();
    assert(p.hidden);
    assert.equal(timers.size, 0);
    for (const event of ["beforeinput", "pointerdown"]) {
      held = true;
      await p.peek(true);
      events.dispatchEvent(new Event(event));
      assert.equal(timers.size, 0);
      await p.peek(true);
      assert(!p.hidden);
      p.hide();
    }
  } finally {
    p.cleanup.forEach((fn) => fn());
    globalThis.window = old;
  }
});

test("a rejected shortcut does not prevent the next registration", () => {
  const p = new plugin.exports.default();
  p.s.shortcut = "invalid";
  p.s.peek = "Control+F8";
  p.remote = {
    globalShortcut: {
      register(key) {
        if (key === "invalid") throw Error("Invalid accelerator");
        return true;
      },
    },
  };
  p.integrate("shortcut");
  assert.deepEqual(p.keys, ["Control+F8"]);
  assert.equal(p.s.shortcut, "invalid");
});

test("pinning raises fullscreen overlays without focusing or raising unpinned notes", () => {
  for (const platform of ["darwin", "win32", "linux"]) {
    const mod = {};
    new Function("module", "require", "process", bundle.outputFiles[0].text)(
      mod,
      (id) => (id === "obsidian" ? obsidian : require(id)),
      { platform },
    );
    const p = new mod.exports.default();
    const calls = [];
    p.bw = {
      setAlwaysOnTop: (...args) => calls.push(args),
      isVisible: () => true,
      moveTop: () => calls.push("raise"),
      focus: () => calls.push("focus"),
    };
    p.s.pin = true;
    p.applyPin();
    p.bw.isMinimized = () => true;
    p.applyPin();
    p.bw.isMinimized = () => false;
    p.bw.isVisible = () => false;
    p.applyPin();
    p.s.pin = false;
    p.applyPin();
    const pinned = {
      darwin: [true, "status"],
      win32: [true, "screen-saver"],
      linux: [true],
    }[platform];
    assert.deepEqual(calls, [
      pinned,
      ...(platform === "win32" ? ["raise"] : []),
      pinned,
      pinned,
      [false],
    ]);
  }
});
