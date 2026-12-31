import { surfaceState } from "./surface";
import { PluginSettingTab, Setting, type ToggleComponent } from "obsidian";
import type Foli from "./main";
import type { Box } from "./layout";
export const defaults = {
  mode: "Fixed",
  note: "Scratchpad.md",
  folder: "Foli",
  tasks: "Tasks.md",
  view: "outline",
  reapply: false,
  dynamic: true,
  wide: false,
  manual: 220,
  pin: true,
  spaces: true,
  hideTabs: true,
  awake: false,
  glass: true,
  frost: false,
  tint: 30,
  preset: "Glass",
  font: "",
  size: 16,
  padding: 22,
  radius: 14,
  shadow: true,
  zen: false,
  cursor: false,
  snap: true,
  dock: false,
  hide: false,
  left: "file-explorer",
  right: "backlink",
  panels: false,
  leftOpen: false,
  rightOpen: false,
  leftWidth: 210,
  rightWidth: 210,
  shortcut: "",
  peek: "",
  selection: "",
  port: 0,
  context: false,
  counter: "words" as "words" | "characters",
  positions: {} as Record<string, Box>,
  pinned: [] as string[],
  recent: [] as string[],
};
export class Preferences extends PluginSettingTab {
  constructor(public plugin: Foli) {
    super(plugin.app, plugin);
  }
  hide() {
    this.plugin.editingPreferences = false;
  }
  display() {
    this.plugin.previewPreferences();
    let glassToggle: ToggleComponent | undefined;
    const el = this.containerEl;
    el.empty();
    const p = this.plugin,
      s = p.s;
    const section = (name: string) =>
      new Setting(el).setName(name).setHeading();
    const refresh = () => this.display();
    function field(
      key: keyof typeof defaults,
      name: string,
      desc = "",
      choices?: string[],
      range?: number[],
    ) {
      const row = new Setting(el).setName(name).setDesc(desc);
      const v = key === "preset" ? surfaceState(p.surface, s).preset : s[key];
      const update = (value: unknown) => {
        if (
          p.surface === "mac" &&
          !s.glass &&
          (key === "tint" || (key === "frost" && value))
        ) {
          s.glass = true;
          glassToggle?.setValue(true);
          p.changed("glass");
        }
        if (value === s[key]) return;
        Object.assign(s, { [key]: value });
        p.changed(key);
        if (key === "frost" && p.surface !== "mac") refresh();
      };
      if (choices)
        row.addDropdown((c) =>
          c
            .addOptions(Object.fromEntries(choices.map((x) => [x, x])))
            .setValue(String(v))
            .onChange(update),
        );
      else if (range)
        row.addSlider((c) => {
          c.setLimits(range[0], range[1], 1)
            .setDynamicTooltip()
            .setValue(Number(v))
            .onChange(update);
          c.sliderEl.addEventListener("input", () =>
            update(c.sliderEl.valueAsNumber),
          );
        });
      else if (typeof v === "boolean")
        row.addToggle((c) => {
          if (key === "glass") glassToggle = c;
          c.setValue(v).onChange(update);
        });
      else
        row.addText((c) => {
          c.setValue(String(v));
          if (key === "font") {
            c.onChange((text) => update(text.trim()));
            return;
          }
          c.inputEl.onchange = () => {
            const text = c.getValue().trim();
            if (key === "port" && (!/^\d+$/.test(text) || +text > 65535)) {
              c.setValue(String(s[key]));
              return;
            }
            update(key === "port" ? +text : text);
          };
        });
    }
    section("Capture");
    field(
      "mode",
      "Open on launch",
      "Capture changes apply the next time you show Foli.",
      ["Fixed", "Active", "New", "Daily", "View"],
    );
    field("note", "Fixed note");
    field("folder", "Folder for new notes");
    field("tasks", "Task inbox");
    field(
      "view",
      "View ID",
      "Use a registered view such as outline or calendar.",
    );
    field("reapply", "Refresh capture on every show");
    if (p.helper?.front)
      field(
        "context",
        "Separate notes by foreground app",
        "Mac helper required. Overrides capture mode for other apps.",
      );
    if (p.desktopControls) {
      section("Window");
      if (p.canMove) {
        field("dynamic", "Fit height to content");
        field("wide", "Fit width too", "Applies while fitting height.");

        field("cursor", "Open at pointer");
        field("snap", "Snap to nearby edges");
        field(
          "dock",
          "Dock on the nearest side",
          "Move away to tuck the window. Hover over its edge to reveal.",
        );
      }
      if (p.canUseSpaces) field("spaces", "Show on all Spaces");
      field("hideTabs", "Hide tabs");
      field(
        "awake",
        "Keep main window awake",
        "Disables background throttling while Foli is open.",
      );
      section("Appearance");
      field("preset", "Style", "", [
        ...(p.surface === "mac" ? ["Glass"] : []),
        "Paper",
        "Midnight",
        "Minimal",
        "Native",
      ]);
      if (p.surface === "mac")
        field(
          "glass",
          "Translucent background",
          "For a single Markdown pane on Mac. Changing opacity or enabling frost turns this on.",
        );
      if (p.surface !== "solid") field("frost", "Frosted glass");
      if (p.surface === "mac" || (p.surface === "acrylic" && s.frost))
        field("tint", "Background opacity (%)", "", undefined, [0, 100]);
      field("font", "Font family", "Leave blank for the vault default.");
      field("size", "Text size", "", undefined, [12, 30]);
      field("padding", "Editor inset", "", undefined, [4, 60]);
      if (process.platform === "darwin") field("shadow", "Window shadow");
      if (process.platform !== "win32")
        field("radius", "Corner radius", "", undefined, [0, 32]);
      field(
        "zen",
        "Zen mode",
        "Hide controls. Use the command palette to exit.",
      );
      section("Side panels");
      field("panels", "Show panel controls");
      field("left", "Left view ID");
      field("right", "Right view ID");
    }
    section("Integrations");
    if (p.remote?.globalShortcut) {
      field(
        "shortcut",
        "Global toggle",
        "Optional. Example CommandOrControl+Shift+Space. Only enable in one vault.",
      );
      field(
        "peek",
        p.helper?.held ? "Hold to peek" : "Toggle Peek",
        p.helper?.held
          ? "Use a modified shortcut and release the modifiers to hide."
          : "Press again or use Escape to dismiss. Click to keep editing.",
      );
      if (p.helper?.selection)
        field(
          "selection",
          "Capture selected text",
          "Mac helper. Requires Accessibility access for Obsidian.",
        );
    }
    field(
      "port",
      "Local toggle port",
      "0 disables the server. Local programs can toggle Foli at /toggle.",
    );
    if (!p.desktopControls) return;
    section("Advanced");
    if (p.canPin) field("pin", "Always on top", "Keep Foli above other apps.");
    field("hide", "Hide on blur", "Only applies when Always on top is off.");
  }
}
