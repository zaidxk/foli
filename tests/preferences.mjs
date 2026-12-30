import test from "node:test";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const bundle = buildSync({
  entryPoints: ["src/settings.ts"],
  bundle: true,
  platform: "node",
  packages: "external",
  write: false,
});

function preferences(surface, desktopControls = true) {
  const rows = new Map();
  class Setting {
    setName(name) {
      rows.set(name, this);
      return this;
    }
    setDesc() {
      return this;
    }
    setHeading() {}
    addText() {}
    addSlider() {}
    addToggle(fn) {
      fn(this);
    }
    addDropdown(fn) {
      fn(this);
    }
    addOptions(options) {
      this.options = options;
      return this;
    }
    setValue(value) {
      this.value = value;
      return this;
    }
    onChange(change) {
      this.change = change;
    }
  }
  const module = {};
  new Function("module", "require", bundle.outputFiles[0].text)(module, (id) =>
    id === "obsidian" ? { PluginSettingTab: class {}, Setting } : require(id),
  );
  const plugin = {
    surface,
    desktopControls,
    canPin: desktopControls,
    canMove: desktopControls,
    canUseSpaces: false,
    remote: desktopControls ? { globalShortcut: {} } : null,
    s: structuredClone(module.exports.defaults),
    previewPreferences() {},
    changed() {},
  };
  const settings = new module.exports.Preferences(plugin);
  settings.containerEl = { empty: () => rows.clear() };
  settings.display();
  return { rows, plugin };
}

test("Acrylic exposes tint only while enabled and retains the synced Mac preset", () => {
  const { rows, plugin } = preferences("acrylic");
  assert.equal(rows.get("Style").value, "Native");
  assert(!("Glass" in rows.get("Style").options));
  assert(!rows.has("Translucent background"));
  assert(!rows.has("Background opacity (%)"));
  rows.get("Frosted glass").change(true);
  assert(rows.has("Background opacity (%)"));
  rows.get("Frosted glass").change(false);
  assert(!rows.has("Background opacity (%)"));
  assert.equal(plugin.s.preset, "Glass");
  assert.equal(plugin.s.glass, true);
  assert(rows.has("Toggle Peek"));
  for (const label of [
    "Hold to peek",
    "Separate notes by foreground app",
    "Capture selected text",
    "Show on all Spaces",
  ])
    assert(!rows.has(label), label);
});

test("solid and plain popouts hide unavailable controls", () => {
  const { rows } = preferences("solid");
  assert(!rows.has("Frosted glass"));
  assert(!rows.has("Background opacity (%)"));
  assert(rows.has("Always on top"));
  const plain = preferences("solid", false).rows;
  for (const label of [
    "Always on top",
    "Fit height to content",
    "Toggle Peek",
    "Global toggle",
    "Style",
  ])
    assert(!plain.has(label), label);
  assert(plain.has("Fixed note"));
});
