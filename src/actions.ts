import type Foli from "./main";
import type { Action } from "./panel";
import { duplicate, openInObsidian, openSettings, trash } from "./notes";
import { findInNote, copyLink, copyMarkdown } from "./navigation";

export function actions(p: Foli): Action[] {
  const items: Action[] = [];
  let group = "Notes";
  const add = (
    label: string,
    icon: string,
    run: Action["run"],
    disabled = false,
    shortcut?: string,
  ) => items.push({ group, label, icon, run, disabled, shortcut });
  const file = p.current(),
    s = p.s;
  const pinned = file && s.pinned.includes(file.path);
  add("New Note", "plus", () => p.show("New"));
  add("Browse Notes", "feather", () => p.browse());
  add("Duplicate Note", "copy-plus", () => duplicate(p), !file);
  add(
    pinned ? "Unpin Note" : "Pin Note",
    "pin",
    () => {
      if (!file) return;
      s.pinned = pinned
        ? s.pinned.filter((x) => x !== file.path)
        : [file.path, ...s.pinned];
      p.save();
    },
    !file,
  );
  add("Open Daily Note", "calendar-days", () => p.show("Daily"));
  add("Open in Obsidian", "external-link", () => openInObsidian(p), !file);
  add("Move Note", "folder-input", () => p.prompt("move"), !file);
  group = "Navigation";
  add("Go Back", "arrow-left", () => p.navigation.back(p));
  add("Go Forward", "arrow-right", () => p.navigation.forward(p));
  add("Find in Note", "search", () => findInNote(p), !file);
  add("Copy Note Link", "link", () => copyLink(p), !file);
  add("Copy as Markdown", "copy", () => copyMarkdown(p), !file);
  group = "Window";
  if (p.canMove) {
    add("Fit to Content", "scan", () => p.fit());
    add(
      (s.wide ? "Disable" : "Enable") + " Automatic Width",
      "move-horizontal",
      () => {
        s.wide = !s.wide;
        p.changed("wide");
      },
    );
  }
  add(
    (s.zen ? "Exit" : "Enter") + " Zen Mode",
    "maximize",
    () => p.flip("zen"),
    false,
    process.platform === "darwin" ? "⌘⇧." : "Ctrl+Shift+.",
  );
  if (p.canMove) add("Collapse Window", "minus", () => p.collapse());
  add(
    (p.ghost ? "Disable" : "Enable") + " Click-through",
    "mouse-pointer-2",
    () => p.setGhost(!p.ghost),
  );
  if (p.canMove) add("Center Window", "crosshair", () => p.centerWindow());
  if (s.panels) {
    add("Toggle Left Panel", "panel-left", () => p.panel("left"));
    add("Toggle Right Panel", "panel-right", () => p.panel("right"));
  }
  group = "Appearance";
  add("Increase Text Size", "zoom-in", () => p.changeText(1));
  add("Decrease Text Size", "zoom-out", () => p.changeText(-1));
  add("Reset Text Size", "rotate-ccw", () => p.changeText(0));
  if (p.surface === "mac")
    add("Toggle Transparency", "blend", () => p.toggleTransparency());
  group = "General";
  add("Foli Settings", "settings", () => openSettings(p));
  add("Hide Foli", "eye-off", () => p.hide());
  items.push({
    group,
    label: "Move Note to Trash",
    icon: "trash-2",
    danger: true,
    disabled: !file,
    run: () => trash(p),
  });
  return items;
}
