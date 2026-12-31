import {
  applyAcrylic,
  applyMacSurface,
  suppressWindowsAccent,
  surfaceFor,
  surfaceState,
  windowSurface,
} from "./surface";
import { openScratchpad } from "./popout";
import { actions } from "./actions";
import { showActions } from "./panel";
import { mountCounter } from "./counter";
import { Navigation } from "./navigation";
import {
  Plugin,
  Notice,
  TFile,
  WorkspaceLeaf,
  WorkspaceWindow,
  MarkdownView,
  FuzzySuggestModal,
  Modal,
  Setting,
  moment,
  setIcon,
  FileSystemAdapter,
} from "obsidian";
import { join } from "node:path";
import {
  bridge,
  restore,
  endpoint,
  popoutHandle,
  pointerDisplay,
  pinWindow,
  applySpaces,
  windowOperation,
  registerShortcut,
  unregisterShortcut,
} from "./bridge";
import { defaults, Preferences } from "./settings";
import { matchesResize, fit, place, pathFor, Box } from "./layout";

class Finder extends FuzzySuggestModal<TFile> {
  constructor(private p: Foli) {
    super(p.app);
    this.setPlaceholder("Find a note…");
  }
  getItems() {
    const pins = new Set(this.p.s.pinned);
    return this.app.vault
      .getMarkdownFiles()
      .sort(
        (a, b) =>
          Number(pins.has(b.path)) - Number(pins.has(a.path)) ||
          b.stat.mtime - a.stat.mtime,
      );
  }
  getItemText(f: TFile) {
    return (this.p.s.pinned.includes(f.path) ? "★ " : "") + f.path;
  }
  onChooseItem(f: TFile) {
    this.p.run(() => this.p.show(f));
  }
}

export default class Foli extends Plugin {
  navigation = new Navigation();
  private dismissActions?: () => void;
  browse() {
    new Finder(this).open();
  }
  openActions() {
    if (!this.win || !this.bw || this.hidden || this.mini) return;
    this.dismissActions?.();
    this.dismissActions = showActions(this, actions(this));
  }
  private trackPath(old: string, next?: string) {
    if (next) this.navigation.rename(old, next);
    else this.navigation.remove(old);
    const s = this.s;
    for (const key of ["recent", "pinned"] as const) {
      if (s[key].includes(old)) {
        s[key] = next
          ? s[key].map((x) => (x === old ? next : x))
          : s[key].filter((x) => x !== old);
        this.save();
      }
    }
    if (!next || this.promoting === old) return;
    let fixed: string;
    try {
      fixed = pathFor(s.note);
    } catch {
      return;
    }
    if (fixed === old) {
      s.note = next;
      this.save();
    }
  }
  private promoting?: string;
  s = structuredClone(defaults);
  remote = bridge();
  helper: any;
  bw: any;
  surface = surfaceFor();
  get desktopControls() {
    return !!this.remote?.screen && (!this.win || !!this.bw);
  }
  private stopHold?: () => void;
  private glassActive = false;
  private frostActive = false;
  private appliedSpaces?: boolean;
  win?: Window;
  leaf?: WorkspaceLeaf;
  left?: WorkspaceLeaf;
  right?: WorkspaceLeaf;
  bar?: HTMLElement;
  anchor?: Box;
  previous = "";
  hidden = false;
  private previewing: false | "opening" | "focused" = false;
  hiddenOnBlur = false;
  editingPreferences = false;
  ghost = false;
  mini = false;
  tucked = false;
  normal?: Box;
  stopServer?: () => void;
  keys: string[] = [];
  cleanup: (() => void)[] = [];
  queue = Promise.resolve();
  dead = false;
  frame = 0;
  timer = 0;
  settled = 0;
  private requestedSize?: { width: number; height: number; until: number };
  private pinFailed = false;
  private boundsFailed = false;
  get canPin() {
    return this.desktopControls && !this.pinFailed;
  }
  get canMove() {
    return this.desktopControls && !this.boundsFailed;
  }
  get canUseSpaces() {
    return (
      process.platform !== "win32" &&
      (!this.bw || !!this.bw.setVisibleOnAllWorkspaces)
    );
  }

  saveTimer = 0;

  capturePending = false;
  active?: TFile;
  run(fn: () => unknown) {
    this.queue = this.queue
      .then(async () => {
        if (!this.dead) await fn();
      })
      .catch((e) => {
        console.error("Foli", e);
        new Notice("Foli — " + e.message);
      });
    return this.queue;
  }
  async onload() {
    Object.assign(this.s, await this.loadData());
    if (
      process.platform === "darwin" &&
      this.app.vault.adapter instanceof FileSystemAdapter
    ) {
      const path = join(
        this.app.vault.adapter.getBasePath(),
        this.manifest.dir!,
        "foli-surface.node",
      );
      try {
        this.helper = this.remote.require(path);
      } catch {
        console.info("Foli running without optional native effects");
      }
    }
    const command = (id: string, name: string, fn: () => unknown) =>
      this.addCommand({
        id,
        name,
        callback: () => {
          void this.run(fn);
        },
      });
    this.surface = windowSurface(this.remote, this.helper);
    this.registerEvent(
      this.app.vault.on("rename", (file, old) => {
        if (!(file instanceof TFile)) return;
        this.trackPath(old, file.path);
        if (this.current() === file && this.bar?.isConnected) this.toolbar();
      }),
    );
    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        if (file instanceof TFile) this.trackPath(file.path);
      }),
    );
    this.addCommand({
      id: "actions",
      name: "Open actions",
      checkCallback: (checking) => {
        if (!this.win || !this.bw || this.hidden || this.mini) return false;
        if (!checking) this.openActions();
        return true;
      },
    });
    command("toggle", "Toggle scratchpad", () => this.toggle());
    command("new", "New scratchpad", () => this.show("New"));
    command("find", "Search and switch notes", () => this.browse());
    command("next", "Next recent scratchpad", () => this.next());
    command("daily", "Append to daily note", () => this.prompt("daily"));
    command("task", "Add task", () => this.prompt("task"));
    command("promote", "Move scratchpad to permanent note", () =>
      this.prompt("move"),
    );
    command("peek", "Toggle note preview", () => this.peek());
    if (this.helper?.selection)
      command("selection", "Capture selected text", () => this.selected());
    command("ghost", "Toggle click-through", () => this.setGhost(!this.ghost));
    command("pill", "Collapse or expand", () => this.collapse());
    command("fit", "Toggle automatic height", () => this.flip("dynamic"));
    command("zen", "Toggle zen mode", () => this.flip("zen"));
    command("pin", "Toggle always on top", () => this.flip("pin"));
    this.addRibbonIcon("feather", "Toggle Foli", () =>
      this.run(() => this.toggle()),
    );
    this.registerObsidianProtocolHandler("foli", () => {
      void this.run(() => this.toggle());
    });
    this.addSettingTab(new Preferences(this));
    this.registerEvent(
      this.app.workspace.on("file-open", (f) => {
        this.syncTitle();
        if (
          f &&
          this.app.workspace.activeLeaf?.getRoot() ===
            this.app.workspace.rootSplit
        )
          this.active = f;
      }),
    );
    this.registerEvent(
      this.app.workspace.on("layout-change", () => {
        if (this.bw && this.win && !this.win.closed) {
          this.style();
          this.resize();
        }
      }),
    );
    this.app.workspace.onLayoutReady(() => {
      if (!this.dead) {
        this.active = this.app.workspace.getActiveFile() ?? undefined;
        this.integrate();
      }
    });
  }
  integrate(key?: keyof typeof defaults) {
    if (!key || key === "port") {
      this.stopServer?.();
      if (this.s.port)
        this.stopServer = endpoint(this.s.port, () =>
          this.run(() => this.toggle()),
        );
      if (key) return;
    }
    this.clearKeys();
    if (!this.remote?.globalShortcut) return;
    const bind = (key: string, fn: () => unknown) => {
      if (!key) return;
      if (
        this.keys.includes(key) ||
        !registerShortcut(this.remote, key, () => this.run(fn))
      ) {
        new Notice("Foli shortcut unavailable — " + key);
        return;
      }
      this.keys.push(key);
    };
    bind(this.s.shortcut, () => this.toggle());
    if (this.helper?.selection) bind(this.s.selection, () => this.selected());
    bind(this.s.peek, () => this.peek(!!this.helper?.held));
  }
  clearKeys() {
    for (const key of this.keys) unregisterShortcut(this.remote, key);
    this.keys = [];
  }
  save() {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.saveData(this.s), 150);
  }
  flip(key: "pin" | "dynamic" | "zen") {
    this.s[key] = !this.s[key];
    this.changed(key);
  }
  fit() {
    this.s.dynamic = true;
    this.save();
    this.toolbar();
    this.resize();
  }
  centerWindow() {
    if (!this.bw || this.boundsFailed || this.bw.isDestroyed()) return;
    const display = this.area(),
      area = display.workArea,
      b = this.bw.getBounds(),
      centered = {
        ...b,
        x: Math.round(area.x + (area.width - b.width) / 2),
        y: Math.round(area.y + (area.height - b.height) / 2),
      };
    this.anchor = { ...centered };
    this.s.positions[display.id] = { ...centered };
    this.save();
    this.move(centered);
  }
  changeText(delta: number) {
    this.s.size =
      delta === 0
        ? defaults.size
        : Math.max(12, Math.min(30, this.s.size + delta));
    this.changed("size");
  }
  toggleTransparency() {
    this.s.glass = !this.s.glass;
    this.changed("glass");
  }
  changed(key: keyof typeof defaults) {
    this.save();
    if (["port", "shortcut", "peek", "selection"].includes(key))
      this.integrate(key);
    if (
      key === "mode" ||
      key === "context" ||
      (key === "note" && this.s.mode === "Fixed") ||
      (key === "view" && this.s.mode === "View")
    )
      this.capturePending = true;
    if (!this.win || this.win.closed || !this.bw || this.bw.isDestroyed())
      return;
    if (key === "left" || key === "right") {
      this.run(() =>
        this[key]?.setViewState({ type: this.s[key], active: false }),
      );
    }
    if (key === "snap" && this.s.snap) this.remember();
    if (key === "dock" && !this.s.dock && this.tucked && this.normal) {
      this.tucked = false;
      this.bw.setMinimumSize(260, 120);
      this.move(this.normal);
      this.resize();
    }
    if (key === "panels" && this.s.panels)
      this.run(async () => {
        if (!this.s.panels || !this.leaf) return;
        if (this.s.leftOpen && !this.left) await this.panel("left");
        if (this.s.panels && this.s.rightOpen && !this.right)
          await this.panel("right");
      });
    if (key === "dynamic" && !this.s.dynamic) this.remember(true);
    if (key === "panels" && !this.s.panels) {
      this.left?.detach();
      this.right?.detach();
      this.left = this.right = undefined;
    }
    if (["dynamic", "panels"].includes(key)) this.toolbar();
    if (
      [
        "pin",
        "spaces",
        "awake",
        "glass",
        "frost",
        "hideTabs",
        "zen",
        "preset",
        "font",
        "size",
        "padding",
        "radius",
        "shadow",
        "tint",
      ].includes(key)
    )
      this.style(key);
    if (
      [
        "dynamic",
        "wide",
        "panels",
        "hideTabs",
        "zen",
        "preset",
        "font",
        "size",
        "padding",
      ].includes(key)
    )
      this.resize();
  }
  async note(raw: string) {
    const path = pathFor(raw),
      v = this.app.vault;
    const file = v.getFileByPath(path);
    if (file) return file;
    const folder = path.slice(0, path.lastIndexOf("/") + 1).slice(0, -1);
    if (folder && !v.getFolderByPath(folder)) await v.createFolder(folder);
    return v.create(path, "");
  }
  daily() {
    const options = (this.app as any).internalPlugins?.plugins?.["daily-notes"]
      ?.instance?.options;
    return [options?.folder, moment().format(options?.format || "YYYY-MM-DD")]
      .filter(Boolean)
      .join("/");
  }
  async capture(mode: string | TFile) {
    const s = this.s;
    if (mode === "View") {
      await this.leaf!.setViewState({ type: s.view, active: true });
      return;
    }
    const file =
      mode instanceof TFile
        ? mode
        : mode === "Active" && this.active
          ? this.active
          : await this.note(
              mode === "Daily"
                ? this.daily()
                : mode === "New"
                  ? [s.folder, moment().format("YYYY-MM-DD HH-mm-ss-SSS")]
                      .filter(Boolean)
                      .join("/")
                  : s.note,
            );
    await this.leaf!.openFile(file, { active: true });
    s.recent = [file.path, ...s.recent.filter((x) => x !== file.path)].slice(
      0,
      40,
    );
    this.save();
  }
  async next() {
    const path = this.current()?.path;
    const list = this.s.recent.filter((x) => this.app.vault.getFileByPath(x));
    const target = list.find((x) => x !== path);
    if (!target) return new Finder(this).open();
    const f = this.app.vault.getFileByPath(target)!;
    await this.show(f);
    if (path)
      this.s.recent = [...this.s.recent.filter((x) => x !== path), path];
  }
  current() {
    return this.leaf?.view instanceof MarkdownView ? this.leaf.view.file : null;
  }
  async selected() {
    const text = this.helper?.selection();
    if (!text)
      throw Error(
        "No readable selection. Check the Mac helper and Accessibility permission.",
      );
    await this.show();
    const view = this.leaf?.view;
    if (!(view instanceof MarkdownView))
      throw Error("Open a Markdown scratchpad first.");
    const editor = view.editor;
    editor.replaceRange(
      (editor.getLine(editor.lastLine()) ? "\n" : "") + text + "\n",
      { line: editor.lastLine(), ch: editor.getLine(editor.lastLine()).length },
    );
  }
  prompt(kind: "task" | "daily" | "move") {
    const file = this.current();
    if (kind === "move" && !file) throw Error("Open a note in Foli first.");
    const m = new Modal(this.app);
    m.setTitle(
      kind === "task"
        ? "Add task"
        : kind === "daily"
          ? "Append to daily note"
          : "Move " + file!.path,
    );
    const input = m.contentEl.createEl("input", {
      placeholder: kind === "move" ? "Folder/Note.md" : "Write here…",
    });
    input.style.width = "100%";
    const submit = () => {
      const value = input.value.trim();
      if (!value) return;
      m.close();
      this.run(async () => {
        if (kind === "move") {
          const dest = pathFor(value);
          if (this.app.vault.getAbstractFileByPath(dest))
            throw Error("Destination already exists.");
          const folder = dest.split("/").slice(0, -1).join("/");
          if (folder && !this.app.vault.getFolderByPath(folder))
            await this.app.vault.createFolder(folder);
          const old = file!.path;
          this.promoting = old;
          try {
            await this.app.fileManager.renameFile(file!, dest);
          } finally {
            this.promoting = undefined;
          }
          await this.show(
            this.s.mode === "Fixed" && pathFor(this.s.note) === old
              ? "Fixed"
              : "New",
          );
        } else {
          const target = await this.note(
            kind === "task" ? this.s.tasks : this.daily(),
          );
          await this.app.vault.process(
            target,
            (data) =>
              data +
              (data && !data.endsWith("\n") ? "\n" : "") +
              (kind === "task"
                ? "- [ ] "
                : "- " + moment().format("HH:mm") + " ") +
              value +
              "\n",
          );
          new Notice("Saved to " + target.path);
        }
      });
    };
    input.onkeydown = (e) => {
      if (e.key === "Enter" && !e.isComposing) submit();
    };
    new Setting(m.contentEl).addButton((b) =>
      b
        .setButtonText(kind === "move" ? "Move" : "Save")
        .setCta()
        .onClick(submit),
    );
    m.open();
    input.focus();
  }
  async toggle() {
    if (this.ghost) {
      this.setGhost(false);
      return;
    }
    if (this.tucked && !this.hidden && this.normal) {
      this.tucked = false;
      this.bw.setMinimumSize(260, 120);
      this.move(this.normal);
      this.resize();
      windowOperation(() => this.bw.focus());
      return;
    }
    if (this.mini && !this.hidden) {
      this.collapse();
      return;
    }
    if (this.win && !this.win.closed && !this.hidden) {
      this.hide();
      return;
    }
    await this.show();
  }
  private endPreview() {
    this.stopHold?.();
    this.stopHold = undefined;
    this.previewing = false;
  }
  async peek(hold = false) {
    if (this.previewing) {
      if (!hold) this.hide();
      return;
    }
    if (this.win && !this.win.closed && !this.hidden) return;
    const file =
      this.current() ??
      [...this.s.recent, this.s.note]
        .map((path) => this.app.vault.getFileByPath(path))
        .find((file) => file?.extension === "md") ??
      (this.active?.extension === "md" ? this.active : undefined);
    if (!file) throw Error("Open a note before using Peek.");
    await this.show(file, true);
    if (!this.win || this.win.closed || this.hidden || this.dead) return;
    this.previewing = !this.bw || this.bw.isFocused() ? "focused" : "opening";
    if (hold) {
      const stop = () => window.clearInterval(id);
      const id = window.setInterval(() => {
        if (this.stopHold === stop && !this.helper.held()) this.hide();
      }, 60);
      this.stopHold = stop;
    }
  }
  async show(target?: string | TFile, preview = false) {
    this.endPreview();
    const s = this.s,
      r = this.remote;

    const front = this.helper?.front() || "";
    if (this.hidden || !this.win)
      this.previous = front && !front.includes("obsidian") ? front : "";
    if (!target && s.context && front && !front.includes("obsidian"))
      target = await this.note("Foli/Contexts/" + front);
    const fresh = !this.win || this.win.closed;
    const location = fresh || this.hidden ? pointerDisplay(r) : undefined;
    if (location) {
      const { cursor, display } = location;
      const area = display.workArea;
      let b = s.positions[display.id] ?? {
        x: area.x + (area.width - 460) / 2,
        y: area.y + 100,
        width: 460,
        height: s.manual,
      };
      if (s.cursor) b = { ...b, x: cursor.x - 32, y: cursor.y - 18 };
      this.anchor = place(area, b);
    }
    if (fresh) {
      this.release();
      const b = location && this.anchor;
      const create = () =>
        this.app.workspace.openPopoutLeaf(
          b
            ? {
                x: b.x,
                y: b.y,
                size: { width: b.width, height: b.height },
              }
            : undefined,
        );
      this.leaf = location ? openScratchpad(window, create) : create();
      const win = (this.leaf.getContainer() as WorkspaceWindow).win;
      this.win = win;
      for (let i = 0; location && i < 60 && !this.dead && !win.closed; i++) {
        this.bw = popoutHandle(win);
        if (this.bw) break;
        await new Promise((resolve) => setTimeout(resolve, 30));
      }
      if (this.win !== win) return;
      if (this.dead || win.closed) {
        this.release();
        return;
      }
      this.surface = this.bw ? windowSurface(r, this.helper, this.bw) : "solid";
      if (this.bw && !windowOperation(() => this.attach())) {
        const leaf = this.leaf;
        this.release();
        this.win = win;
        this.leaf = leaf;
        this.surface = "solid";
      }
      if (!this.bw) this.attachPlain(win);
    }
    if (this.tucked && this.normal) {
      this.tucked = false;
      this.bw.setMinimumSize(260, 120);
      this.move(this.normal);
    }
    if (this.mini) {
      this.hidden = false;
      this.collapse();
    }
    this.setGhost(false);
    if (this.bw && location && !preview && (fresh || this.hidden)) {
      this.s.dynamic = true;
      this.save();
      this.move(this.anchor!);
    }
    this.hiddenOnBlur = false;
    this.hidden = false;
    if (preview && target instanceof TFile) {
      if (target !== this.current()) {
        await this.leaf!.openFile(target, { active: false });
        // A cold preview must not replace the normal launch capture.
        this.capturePending = true;
      }
    } else if (
      target ||
      fresh ||
      this.capturePending ||
      s.reapply ||
      s.mode === "Active" ||
      s.mode === "New"
    ) {
      await this.capture(target ?? s.mode);
      if (!target) this.capturePending = false;
    }
    const current = this.current();
    if (current && !preview) this.navigation.visit(current.path);
    if (!this.win || this.win.closed || this.dead) return;
    if (!this.bw) {
      this.win.focus();
      return;
    }
    if (fresh && s.panels) {
      if (s.leftOpen) await this.panel("left");
      if (s.rightOpen) await this.panel("right");
    }
    this.dismissActions?.();
    this.style();
    this.toolbar();
    this.bw.show();
    windowOperation(() => this.bw.focus());
    this.resize();
    if (this.leaf?.view instanceof MarkdownView) this.leaf.view.editor.focus();
  }
  previewPreferences() {
    this.editingPreferences = true;
    if (!this.hiddenOnBlur || !this.hidden || !this.bw || this.bw.isDestroyed())
      return;
    this.hiddenOnBlur = this.hidden = false;
    this.bw.showInactive();
    this.resize();
  }
  hide() {
    this.endPreview();
    if (this.win && !this.bw) {
      const win = this.win;
      this.release();
      win.close();
      return;
    }
    this.dismissActions?.();
    if (!this.bw || this.hidden) return;
    this.setGhost(false);
    this.hidden = true;
    this.bw.hide();
    // A macOS panel can take keyboard input while the browser stays active.
    // Reopening a stale app here would switch away from its fullscreen Space.
    if (this.previous && this.helper?.front?.()?.includes("obsidian"))
      restore(this.previous);
    this.previous = "";
  }
  async panel(side: "left" | "right") {
    const existing = this[side],
      s = this.s;
    if (existing) {
      existing.detach();
      this[side] = undefined;
    } else {
      const leaf = this.app.workspace.createLeafBySplit(
        this.leaf!,
        "vertical",
        side === "left",
      );
      this[side] = leaf;
      await leaf.setViewState({ type: s[side], active: false });
      const el = leaf.view.containerEl.closest<HTMLElement>(".workspace-tabs");
      if (el)
        el.style.flex =
          "0 1 " + s[(side + "Width") as "leftWidth" | "rightWidth"] + "px";
    }
    s[side === "left" ? "leftOpen" : "rightOpen"] = !!this[side];
    this.save();
    this.style();
  }
  private syncTitle() {
    const title = this.bar?.querySelector<HTMLElement>(".foli-title");
    if (!title) return;
    const file = this.current();
    const label = file?.basename ?? "Foli";
    if (title.textContent !== label) title.textContent = label;
    title.title = file ? "Rename note" : "No note open";
  }
  toolbar() {
    this.bar?.remove();
    const bar = (this.bar = this.win!.document.body.createDiv({
      cls: "foli-bar",
    }));
    // Native drags bypass DOM events. Handle presses delivered to the bar instead.
    bar.onpointerdown = (event) => {
      if (
        event.button !== 0 ||
        (event.target as Element).closest("button, span")
      )
        return;
      const bw = this.bw;
      const [x, y] = bw.getPosition();
      bar.setPointerCapture(event.pointerId);
      bar.onpointermove = (move) => {
        if (
          move.pointerId !== event.pointerId ||
          !(move.buttons & 1) ||
          bw.isDestroyed()
        )
          return;
        bw.setPosition(
          Math.round(x + move.screenX - event.screenX),
          Math.round(y + move.screenY - event.screenY),
        );
      };
      bar.onlostpointercapture = () => {
        bar.onpointermove = null;
      };
    };
    const button = (
      icon: string,
      title: string,
      fn: () => unknown,
      on = false,
    ) => {
      const b = bar.createEl("button", {
        cls: "clickable-icon",
        attr: { "aria-label": title, title: title },
      });
      setIcon(b, icon);
      b.toggleClass("is-active", on);
      b.onclick = () => this.run(fn);
    };
    if (this.mini) {
      button("feather", "Expand Foli", () => this.collapse());
      bar.createSpan({ text: "Foli" }).onclick = () => this.collapse();
      return;
    }

    button("feather", "Browse notes", () => this.browse());
    const gap = () => {
      const drag = bar.createDiv({ cls: "foli-drag" });
      drag.ondblclick = () => this.collapse();
    };
    gap();

    const title = bar.createSpan({ cls: "foli-title" });
    this.syncTitle();
    title.onclick = () => {
      const file = this.current();
      if (!file) return;
      const input = bar.createEl("input", {
        cls: "foli-title-input",
        attr: {
          type: "text",
          value: file.basename,
          "aria-label": "Rename note",
        },
      });
      title.replaceWith(input);
      let finished = false;
      const cancel = () => {
        if (finished) return;
        finished = true;
        this.toolbar();
      };
      const commit = () => {
        if (finished) return;
        finished = true;
        const base = input.value.trim();
        this.run(async () => {
          try {
            if (file !== this.current()) throw Error("The open note changed.");
            if (!base || base.startsWith(".") || /[\\/:\x00]/.test(base))
              throw Error("Choose a valid note name.");
            const extension = "." + file.extension;
            const filename = base
              .toLowerCase()
              .endsWith(extension.toLowerCase())
              ? base
              : base + extension;
            const destination =
              file.path.slice(0, file.path.lastIndexOf("/") + 1) + filename;
            if (destination === file.path) return;
            if (this.app.vault.getAbstractFileByPath(destination))
              throw Error("A note with that name already exists.");
            await this.app.fileManager.renameFile(file, destination);
          } finally {
            if (this.win && !this.win.closed && bar.isConnected) this.toolbar();
          }
        });
      };
      input.onpointerdown = (event) => event.stopPropagation();
      input.onclick = (event) => event.stopPropagation();
      input.onkeydown = (event) => {
        event.stopPropagation();
        if (event.key === "Enter" && !event.isComposing) {
          event.preventDefault();
          commit();
        } else if (event.key === "Escape") {
          event.preventDefault();
          cancel();
        }
      };
      input.onblur = () => {
        if (!finished) commit();
      };
      input.select();
    };

    gap();
    if (!this.boundsFailed)
      button(
        "scan",
        this.s.dynamic ? "Keep current size" : "Fit to content",
        () => this.flip("dynamic"),
        this.s.dynamic,
      );
    button("plus", "New note", () => this.show("New"));
    button("ellipsis", "More actions", () => this.openActions());
  }
  setGhost(on: boolean) {
    if (!this.bw) return;
    if (!windowOperation(() => this.bw.setIgnoreMouseEvents(on))) return;
    this.ghost = on;
    windowOperation(() => this.bw.setOpacity(on ? 0.42 : 1));
    if (on)
      new Notice("Use Toggle Foli or obsidian://foli to restore interaction.");
  }
  collapse() {
    if (!this.bw || this.boundsFailed || this.hidden || this.tucked) return;
    this.mini = !this.mini;
    this.win!.document.body.toggleClass("foli-mini", this.mini);
    if (this.mini) {
      this.normal = this.bw.getBounds();
      this.bw.setMinimumSize(96, 36);
      this.move({ ...this.normal!, width: 112, height: 42 });
    } else if (this.normal) {
      this.bw.setMinimumSize(260, 120);
      this.move(this.normal);
      this.resize();
    }
    this.toolbar();
  }
  private applyPin() {
    if (!this.pinFailed)
      this.pinFailed = !windowOperation(() => pinWindow(this.bw, this.s.pin));
  }
  style(key?: keyof typeof defaults) {
    if (!this.bw || this.bw.isDestroyed() || !this.win) return;
    const body = this.win.document.body,
      s = this.s,
      bw = this.bw;
    body.addClass("foli");
    body.toggleClass("foli-windows", process.platform === "win32");
    body.toggleClass("foli-clean", s.hideTabs);
    body.toggleClass("foli-zen", s.zen);
    const state = surfaceState(this.surface, s);
    let glass =
      state.glass &&
      !!this.current() &&
      body.querySelectorAll(".workspace-leaf").length === 1;
    const background = () =>
      this.win!.getComputedStyle(body)
        .getPropertyValue("--background-primary")
        .trim()
        .match(/^#[a-f0-9]{6}$/i)?.[0] ||
      (body.hasClass("theme-dark") ? "#202020" : "#ffffff");
    if (
      this.surface === "acrylic" &&
      (glass || this.glassActive) &&
      (glass !== this.glassActive || !key || key === "frost")
    ) {
      if (!applyAcrylic(bw, glass, background())) {
        this.surface = "solid";
        glass = false;
      }
    }
    if (
      this.surface === "mac" &&
      (!key ||
        key === "glass" ||
        key === "frost" ||
        key === "preset" ||
        glass !== this.glassActive ||
        (key === "tint" && state.frost)) &&
      !applyMacSurface(
        bw,
        this.helper,
        glass,
        s.frost,
        background,
        s.tint / 100,
      )
    ) {
      this.surface = "solid";
      glass = false;
    }
    body.dataset.foli = surfaceState(this.surface, s).preset;
    this.glassActive = glass;
    body.toggleClass("foli-glass", glass);
    const frost = glass && state.frost;
    this.frostActive = frost;
    body.toggleClass("foli-frost", frost);
    for (const [k, v] of Object.entries({
      tint: s.tint + "%",
      size: s.size + "px",
      pad: s.padding + "px",
      radius: s.radius + "px",
      font: s.font || "var(--font-text)",
    }))
      body.style.setProperty("--foli-" + k, v);
    if (
      process.platform !== "win32" &&
      (!key || key === "spaces") &&
      this.appliedSpaces !== s.spaces
    ) {
      applySpaces(bw, s.spaces);
      this.appliedSpaces = s.spaces;
    }
    if (!key || key === "pin" || key === "spaces") this.applyPin();
    if (process.platform === "darwin") {
      if (!key || key === "shadow")
        windowOperation(() => bw.setHasShadow(s.shadow));
      if (!key || key === "hideTabs")
        windowOperation(() =>
          bw.setWindowButtonVisibility?.(!s.hideTabs && !this.mini),
        );
    }
    if (!key || key === "awake")
      windowOperation(() =>
        this.remote
          .getCurrentWindow()
          .webContents.setBackgroundThrottling?.(!s.awake),
      );
  }
  area() {
    return this.remote.screen.getDisplayMatching(this.bw.getBounds());
  }
  move(b: Box) {
    if (this.boundsFailed) return;
    this.requestedSize = {
      width: b.width,
      height: b.height,
      until: Date.now() + 600,
    };
    window.clearTimeout(this.settled);
    this.settled = window.setTimeout(() => {
      this.settled = 0;
    }, 120);
    this.boundsFailed = !windowOperation(() => this.bw.setBounds(b));
    if (this.boundsFailed && (this.mini || this.tucked)) {
      this.mini = this.tucked = false;
      this.win?.document.body.removeClass("foli-mini");
      windowOperation(() => this.bw.setMinimumSize(260, 120));
    }
  }
  remember(force = false) {
    if (
      !this.bw ||
      this.boundsFailed ||
      (this.settled && !force) ||
      this.mini ||
      this.tucked ||
      this.hidden ||
      this.bw.isDestroyed()
    )
      return;
    const display = this.area(),
      raw = this.bw.getBounds(),
      b = place(display.workArea, raw, this.s.snap);
    if (raw.x !== b.x || raw.y !== b.y) this.move(b);
    if (!this.s.dynamic) this.s.manual = b.height;
    this.anchor = { ...b };
    this.s.positions[display.id] = { ...b };
    this.save();
    this.resize();
  }
  resize() {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.measure(), 36);
  }
  measure() {
    if (
      !this.s.dynamic ||
      this.hidden ||
      this.tucked ||
      this.mini ||
      !this.current() ||
      !this.win ||
      !this.anchor ||
      !this.bw ||
      this.bw.isDestroyed()
    )
      return;
    const el = this.leaf!.view.containerEl;
    const content = el.querySelector<HTMLElement>(
      ".cm-content, .markdown-preview-sizer",
    );
    if (!content) return;
    const lines = Array.from(content.querySelectorAll<HTMLElement>(".cm-line"));
    const h =
      content.getBoundingClientRect().height +
      el.getBoundingClientRect().top +
      this.s.padding;
    let line = 0;
    if (this.s.wide) {
      const ctx = this.win.document.createElement("canvas").getContext("2d")!;
      ctx.font = this.win.getComputedStyle(lines[0] ?? content).font;
      for (const l of lines)
        line = Math.max(line, ctx.measureText(l.innerText).width);
    }
    const target = fit(
      this.area().workArea,
      this.anchor,
      h,
      line + this.s.padding * 2 + 38,
      this.s.wide,
    );

    window.cancelAnimationFrame(this.frame);
    // A compositor can ignore setBounds. Stop this animation without
    // disabling automatic sizing for future content changes.
    let framesLeft = 60;
    const tick = () => {
      if (
        framesLeft-- <= 0 ||
        !this.bw ||
        this.boundsFailed ||
        this.bw.isDestroyed() ||
        !this.s.dynamic ||
        this.mini ||
        this.tucked ||
        this.hidden
      )
        return;
      const b = this.bw.getBounds();
      const step = (x: number, y: number) =>
        Math.abs(y - x) < 4 ||
        this.win!.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? y
          : Math.round(x + (y - x) * 0.36);
      const next = {
        x: step(b.x, target.x),
        y: step(b.y, target.y),
        width: step(b.width, target.width),
        height: step(b.height, target.height),
      };
      if (Object.keys(next).every((k) => b[k] === next[k as keyof Box])) return;
      this.move(next);
      if (
        Object.keys(next).some(
          (k) => next[k as keyof Box] !== target[k as keyof Box],
        )
      )
        this.frame = window.requestAnimationFrame(tick);
    };
    tick();
  }
  private attachPreview(w: Window) {
    const keepPreview = () => {
      this.endPreview();
    };
    w.addEventListener("pointerdown", keepPreview, true);
    w.addEventListener("beforeinput", keepPreview, true);
    this.cleanup.push(() => {
      w.removeEventListener("pointerdown", keepPreview, true);
      w.removeEventListener("beforeinput", keepPreview, true);
    });
  }
  private attachPlain(w: Window) {
    this.attachPreview(w);
    const close = () => {
      if (this.win === w) this.release();
    };
    const key = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !event.isComposing
      )
        this.hide();
    };
    w.addEventListener("unload", close);
    w.addEventListener("keydown", key);
    this.cleanup.push(() => {
      w.removeEventListener("unload", close);
      w.removeEventListener("keydown", key);
    });
  }
  attach() {
    const w = this.win!,
      bw = this.bw;
    bw.setMinimumSize(260, 120);
    if (process.platform === "win32")
      this.cleanup.push(suppressWindowsAccent(bw));
    const on = (name: string, cb: () => void) => {
      // Remote events already queued by Electron can arrive after unload.
      const current = () => {
        if (!this.dead && this.bw === bw && !bw.isDestroyed()) cb();
      };
      bw.on(name, current);
      this.cleanup.push(() => {
        if (!bw.isDestroyed()) bw.removeListener(name, current);
      });
    };
    let debounce = 0,
      dock = 0;
    const changed = (resized = false) => {
      if (this.settled && !resized) return;
      if (
        resized &&
        this.s.dynamic &&
        !this.mini &&
        !this.tucked &&
        !this.hidden
      ) {
        // Stop any content-fit animation before handing the bounds to the
        // user's native resize gesture. Competing setBounds calls make rapid
        // drags visibly stutter on macOS.
        window.cancelAnimationFrame(this.frame);
        this.frame = 0;
        window.clearTimeout(this.timer);
        this.s.dynamic = false;
        this.save();
        this.toolbar();
      }
      window.clearTimeout(debounce);
      debounce = window.setTimeout(() => this.remember(), 160);
    };
    on("move", () => changed());
    // macOS and Windows expose user resizing separately from layout/animation.
    on("will-resize", () => changed(true));
    on("resize", () => {
      if (
        this.requestedSize &&
        matchesResize(this.requestedSize, bw.getBounds(), Date.now())
      )
        return;
      changed(process.platform === "linux" && !this.settled);
    });
    // Obsidian can rebuild popout body classes when focus changes.
    on("focus", () => {
      if (this.previewing && bw.isFocused()) this.previewing = "focused";
      this.style("tint");
    });
    on("show", () => this.applyPin());
    on("blur", () => {
      if (this.previewing) {
        // Electron can deliver blur from the preceding hide after show().
        if (this.previewing === "focused" && !bw.isFocused()) {
          this.previous = "";
          this.hide();
        }
        return;
      }
      if (this.s.pin && !this.pinFailed) {
        this.applyPin();
        return;
      }
      if (
        this.s.hide &&
        !this.editingPreferences &&
        !this.ghost &&
        !this.mini &&
        !this.hidden
      ) {
        this.previous = "";
        this.hiddenOnBlur = true;
        this.hide();
      }
    });
    this.cleanup.push(mountCounter(this));
    this.attachPreview(w);
    const shortcut = (e: KeyboardEvent) => {
      if (
        e.isComposing ||
        e.altKey ||
        !(process.platform === "darwin" ? e.metaKey : e.ctrlKey) ||
        this.mini ||
        w.document.querySelector(".modal-container,.prompt")
      )
        return;
      const zen = e.shiftKey && e.code === "Period";
      if (!zen && (!e.shiftKey || e.key.toLowerCase() !== "k")) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (zen) {
        this.dismissActions?.();
        this.flip("zen");
      } else this.openActions();
    };
    w.addEventListener("keydown", shortcut, true);
    this.cleanup.push(() => w.removeEventListener("keydown", shortcut, true));
    const key = (e: KeyboardEvent) => {
      if (
        e.key === "Escape" &&
        !e.defaultPrevented &&
        !(e.target as HTMLElement)?.closest?.("input,textarea,[role=search]") &&
        !w.document.querySelector(
          ".modal-container,.suggestion-container,.menu,.popover,.prompt,.document-search-container:not(.is-hidden),.foli-bar input",
        )
      ) {
        e.preventDefault();
        this.hide();
      }
    };
    // Keep the content height measurable while making blank space editable.
    const focusBlank = (event: MouseEvent) => {
      const view = this.leaf?.view;
      if (
        event.button !== 0 ||
        event.ctrlKey ||
        !(view instanceof MarkdownView)
      )
        return;
      const target = event.target as HTMLElement;
      if (
        !target.matches(".cm-scroller, .cm-sizer, .cm-contentContainer") ||
        !view.containerEl.contains(target)
      )
        return;
      const content = target.querySelector<HTMLElement>(
        ".cm-content[contenteditable=true]",
      );
      if (!content || event.clientY < content.getBoundingClientRect().bottom)
        return;
      event.preventDefault();
      const editor = view.editor;
      const line = editor.lastLine();
      editor.setCursor(line, editor.getLine(line).length);
      editor.focus();
    };
    w.addEventListener("mousedown", focusBlank, true);
    w.addEventListener("keydown", key);
    const leave = () => {
      if (
        !this.s.dock ||
        this.boundsFailed ||
        this.mini ||
        this.hidden ||
        this.tucked
      )
        return;
      window.clearTimeout(dock);
      dock = window.setTimeout(() => {
        if (!this.bw || this.mini || this.hidden || this.tucked || !this.s.dock)
          return;
        const b = bw.getBounds(),
          a = this.area().workArea;
        this.normal = b;
        this.tucked = true;
        bw.setMinimumSize(14, 120);
        this.move({
          ...b,
          x: b.x + b.width / 2 < a.x + a.width / 2 ? a.x : a.x + a.width - 14,
          width: 14,
        });
      }, 450);
    };
    const enter = () => {
      window.clearTimeout(dock);
      if (this.tucked && this.normal) {
        this.tucked = false;
        bw.setMinimumSize(260, 120);
        this.move(this.normal);
        this.resize();
      }
    };
    w.document.body.addEventListener("mouseleave", leave);
    w.document.body.addEventListener("mouseenter", enter);
    const sizeObserver = new ResizeObserver(() => this.resize());
    let watched: Element | null = null;
    // Obsidian replaces body.className on theme and focus transitions.
    // Restore only our classes, without reapplying native window effects.
    const body = w.document.body;
    const classes = new MutationObserver(() => {
      const list = body.classList;
      list.toggle("foli", true);
      list.toggle("foli-clean", this.s.hideTabs);
      list.toggle("foli-zen", this.s.zen);
      list.toggle("foli-mini", this.mini);
      list.toggle("foli-glass", this.glassActive);
      list.toggle("foli-frost", this.frostActive);
    });
    classes.observe(body, { attributes: true, attributeFilter: ["class"] });
    const observer = new MutationObserver(() => {
      this.syncTitle();
      const content =
        this.leaf?.view.containerEl.querySelector(
          ".cm-content, .markdown-preview-sizer",
        ) ?? null;
      if (content !== watched) {
        sizeObserver.disconnect();
        if (content) sizeObserver.observe(content);
        watched = content;
      }
      this.resize();
    });
    observer.observe(w.document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    const widths = () => {
      for (const side of ["left", "right"] as const) {
        const width = this[side]?.view.containerEl.offsetWidth;
        if (width) {
          this.s[side === "left" ? "leftWidth" : "rightWidth"] = width;
          this.save();
        }
      }
    };
    w.addEventListener("mouseup", widths);
    const close = () => {
      if (this.win === w) this.release();
    };
    w.addEventListener("unload", close);
    this.cleanup.push(() => {
      classes.disconnect();
      observer.disconnect();
      sizeObserver.disconnect();
      window.clearTimeout(debounce);
      window.clearTimeout(dock);
      w.removeEventListener("unload", close);
      w.removeEventListener("mousedown", focusBlank, true);
      w.removeEventListener("keydown", key);
      w.removeEventListener("mouseup", widths);
      w.document.body.removeEventListener("mouseleave", leave);
      w.document.body.removeEventListener("mouseenter", enter);
    });
  }
  release() {
    this.dismissActions?.();
    this.dismissActions = undefined;
    window.cancelAnimationFrame(this.frame);
    window.clearTimeout(this.timer);
    window.clearTimeout(this.settled);
    this.settled = 0;
    this.cleanup.splice(0).forEach((fn) => fn());
    if (this.bw)
      windowOperation(() =>
        this.remote
          ?.getCurrentWindow?.()
          ?.webContents?.setBackgroundThrottling?.(true),
      );
    this.endPreview();
    this.glassActive = this.frostActive = false;
    this.requestedSize = undefined;
    this.pinFailed = this.boundsFailed = false;
    this.appliedSpaces = undefined;
    this.bw = this.leaf = this.win = this.left = this.right = undefined;
    this.surface = windowSurface(this.remote, this.helper);
    this.hiddenOnBlur = false;
    this.mini = this.hidden = this.ghost = this.tucked = false;
  }
  onunload() {
    this.dead = true;
    this.stopServer?.();
    this.clearKeys();
    window.clearTimeout(this.saveTimer);
    void this.saveData(this.s);
    const w = this.win;
    this.release();
    w?.close();
  }
}
