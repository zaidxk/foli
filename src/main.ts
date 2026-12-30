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
import { bridge, restore, endpoint } from "./bridge";
import { defaults, Preferences } from "./settings";
import { fit, place, pathFor, Box } from "./layout";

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
    if (!this.win || this.hidden || this.mini) return;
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
  private glassActive = false;
  private appliedSpaces?: boolean;
  win?: Window;
  leaf?: WorkspaceLeaf;
  left?: WorkspaceLeaf;
  right?: WorkspaceLeaf;
  bar?: HTMLElement;
  anchor?: Box;
  previous = "";
  hidden = false;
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
        if (!this.win || this.hidden || this.mini) return false;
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
        if (this.win && !this.win.closed) {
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
    const bind = (key: string, fn: () => unknown) => {
      if (!key) return;
      try {
        if (
          this.keys.includes(key) ||
          !this.remote.globalShortcut.register(key, () => this.run(fn))
        )
          throw Error();
        this.keys.push(key);
      } catch {
        new Notice("Foli shortcut unavailable — " + key);
      }
    };
    bind(this.s.shortcut, () => this.toggle());
    bind(this.s.selection, () => this.selected());
    bind(this.s.peek, async () => {
      if (!this.helper) throw Error("Peek needs the Mac helper.");
      if (this.win && !this.hidden) return;
      await this.show();
      const stop = () => {
        window.clearInterval(id);
        this.cleanup = this.cleanup.filter((f) => f !== stop);
      };
      const id = window.setInterval(() => {
        if (!this.helper.held() || this.hidden) {
          stop();
          this.hide();
        }
      }, 60);
      this.cleanup.push(stop);
    });
  }
  clearKeys() {
    for (const key of this.keys) this.remote.globalShortcut.unregister(key);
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
    if (!this.bw || this.bw.isDestroyed()) return;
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
    if (key === "dynamic" && !this.s.dynamic && this.anchor) {
      this.anchor.height = this.s.manual;
      if (!this.mini && !this.tucked) this.move(this.anchor);
      else if (this.normal) this.normal.height = this.s.manual;
    }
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
      this.bw.focus();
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
  async show(target?: string | TFile) {
    const s = this.s,
      r = this.remote;
    if (!r) throw Error("Desktop window controls unavailable.");
    const front = this.helper?.front() || "";
    if (this.hidden || !this.win)
      this.previous = front && !front.includes("obsidian") ? front : "";
    if (!target && s.context && front && !front.includes("obsidian"))
      target = await this.note("Foli/Contexts/" + front);
    const cursor = r.screen.getCursorScreenPoint(),
      display = r.screen.getDisplayNearestPoint(cursor);
    const fresh = !this.win || this.win.closed;
    if (fresh || this.hidden) {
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
      const b = this.anchor!;
      this.leaf = this.app.workspace.openPopoutLeaf({
        x: b.x,
        y: b.y,
        size: { width: b.width, height: b.height },
      });
      const win = (this.leaf.getContainer() as WorkspaceWindow).win;
      this.win = win;
      for (let i = 0; i < 60 && !this.bw; i++) {
        this.bw = (win as any).electron?.remote?.getCurrentWindow();
        if (!this.bw) await new Promise((resolve) => setTimeout(resolve, 30));
      }
      if (!this.bw || this.dead) {
        this.release();
        win.close();
        throw Error("Could not attach to the popout.");
      }
      this.attach();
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
    if (fresh || this.hidden) {
      this.s.dynamic = true;
      this.save();
      this.move(this.anchor!);
    }
    this.hiddenOnBlur = false;
    this.hidden = false;
    if (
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
    if (current) this.navigation.visit(current.path);
    if (fresh && s.panels) {
      if (s.leftOpen) await this.panel("left");
      if (s.rightOpen) await this.panel("right");
    }
    this.dismissActions?.();
    this.style();
    this.toolbar();
    this.bw.show();
    this.bw.focus();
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
    this.dismissActions?.();
    if (!this.bw || this.hidden) return;
    this.setGhost(false);
    this.hidden = true;
    this.bw.hide();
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
    button("scan", "Fit to content", () => this.fit(), this.s.dynamic);
    button("plus", "New note", () => this.show("New"));
    button("ellipsis", "More actions", () => this.openActions());
  }
  setGhost(on: boolean) {
    if (!this.bw) return;
    this.ghost = on;
    this.bw.setIgnoreMouseEvents(on);
    this.bw.setOpacity(on ? 0.42 : 1);
    if (on)
      new Notice("Use Toggle Foli or obsidian://foli to restore interaction.");
  }
  collapse() {
    if (!this.bw || this.hidden || this.tucked) return;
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
    if (this.s.pin && process.platform === "darwin")
      this.bw.setAlwaysOnTop(true, "status");
    else this.bw.setAlwaysOnTop(this.s.pin);
  }
  style(key?: keyof typeof defaults) {
    if (!this.bw || this.bw.isDestroyed() || !this.win) return;
    const body = this.win.document.body,
      s = this.s,
      bw = this.bw;
    body.addClass("foli");
    body.toggleClass("foli-clean", s.hideTabs);
    body.toggleClass("foli-zen", s.zen);
    body.dataset.foli = s.preset;
    const glass =
      s.glass &&
      process.platform === "darwin" &&
      !!this.current() &&
      body.querySelectorAll(".workspace-leaf").length === 1;
    this.glassActive = glass;
    body.toggleClass("foli-glass", glass);
    const frost = glass && s.frost;
    body.toggleClass("foli-frost", frost);
    // Weight the note color over the native material (30% becomes 62%).
    // Keep both slider endpoints and leave the saved opacity untouched.
    const tint = frost ? (380 * s.tint) / (100 + 2.8 * s.tint) : s.tint;
    for (const [k, v] of Object.entries({
      tint: tint + "%",
      size: s.size + "px",
      pad: s.padding + "px",
      radius: s.radius + "px",
      font: s.font || "var(--font-text)",
    }))
      body.style.setProperty("--foli-" + k, v);
    if ((!key || key === "spaces") && this.appliedSpaces !== s.spaces) {
      // Avoid hiding Obsidian and its Dock icon during macOS process conversion.
      bw.setVisibleOnAllWorkspaces(s.spaces, {
        visibleOnFullScreen: s.spaces,
        skipTransformProcessType: true,
      });
      this.appliedSpaces = s.spaces;
    }
    if (!key || key === "pin" || key === "spaces") this.applyPin();
    if (process.platform === "darwin") {
      if (!key || key === "hideTabs")
        bw.setWindowButtonVisibility?.(!s.hideTabs && !this.mini);
      if (!key || key === "glass" || key === "frost" || key === "preset") {
        bw.setBackgroundColor(
          glass
            ? "#00000000"
            : this.win
                .getComputedStyle(body)
                .getPropertyValue("--background-primary")
                .trim()
                .match(/^#[a-f0-9]{6}$/i)?.[0] ||
                (body.hasClass("theme-dark") ? "#202020" : "#ffffff"),
        );
        const native = this.helper?.surface(
          bw.getNativeWindowHandle(),
          glass,
          s.frost,
        );
        if (!native) bw.setVibrancy(glass && s.frost ? "popover" : null);
      }
    }
    if (!key || key === "awake")
      this.remote
        .getCurrentWindow()
        .webContents.setBackgroundThrottling?.(!s.awake);
  }
  area() {
    return this.remote.screen.getDisplayMatching(this.bw.getBounds());
  }
  move(b: Box) {
    window.clearTimeout(this.settled);
    this.settled = window.setTimeout(() => {
      this.settled = 0;
    }, 120);
    this.bw.setBounds(b);
  }
  remember() {
    if (
      !this.bw ||
      this.settled ||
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
    const tick = () => {
      if (
        !this.bw ||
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
  attach() {
    const w = this.win!,
      bw = this.bw;
    bw.setMinimumSize(260, 120);
    const on = (name: string, cb: () => void) => {
      bw.on(name, cb);
      this.cleanup.push(() => {
        if (!bw.isDestroyed()) bw.removeListener(name, cb);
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
    on("resize", () => changed(process.platform === "linux" && !this.settled));
    // Obsidian can rebuild popout body classes when focus changes.
    on("focus", () => this.style("tint"));
    on("show", () => this.applyPin());
    on("blur", () => {
      if (this.s.pin) {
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
      if (!this.s.dock || this.mini || this.hidden || this.tucked) return;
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
    const close = () => this.release();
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
      this.remote
        .getCurrentWindow()
        .webContents.setBackgroundThrottling?.(true);
    this.appliedSpaces = undefined;
    this.bw = this.leaf = this.win = this.left = this.right = undefined;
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
