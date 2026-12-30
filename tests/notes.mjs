import test from "node:test";
import assert from "node:assert/strict";
import { buildSync } from "esbuild";

let lastSetting;
let lastModal;
const notices = [];

class TFile {
  constructor(path, parent = { path: "" }) {
    this.path = path;
    this.name = path.split("/").at(-1);
    this.basename = this.name.replace(/\.[^.]+$/, "");
    this.extension = this.name.includes(".") ? this.name.split(".").at(-1) : "";
    this.parent = parent;
  }
}

class MarkdownView {
  constructor(file, value) {
    this.file = file;
    this.editor = { getValue: () => value };
  }
}

class Modal {
  constructor(app) {
    this.app = app;
    lastModal = this;
    this.contentEl = {
      createEl: (_tag, options) => {
        this.elements ??= [];
        this.elements.push(options);
      },
    };
  }
  open() {
    this.onOpen();
  }
  close() {}
  setTitle(title) {
    this.title = title;
  }
}

class Setting {
  constructor() {
    this.buttons = [];
    lastSetting = this;
  }
  addButton(callback) {
    const button = {
      setButtonText: (text) => {
        button.text = text;
        return button;
      },
      setWarning: () => button,
      onClick: (fn) => {
        button.click = fn;
        return button;
      },
    };
    callback(button);
    this.buttons.push(button);
    return this;
  }
}

const obsidian = {
  MarkdownView,
  Modal,
  Notice: class Notice {
    constructor(message) {
      notices.push(message);
    }
  },
  Setting,
  TFile,
};
const bundle = buildSync({
  entryPoints: ["src/notes.ts"],
  bundle: true,
  format: "cjs",
  platform: "node",
  packages: "external",
  write: false,
});
const module = { exports: {} };
new Function("module", "require", bundle.outputFiles[0].text)(module, (id) => {
  if (id === "obsidian") return obsidian;
  throw Error("Unexpected dependency: " + id);
});
const { duplicate, trash } = module.exports;

test("duplicate uses live editor content and handles a root-level note", async () => {
  const file = new TFile("Note.md", { path: "/" });
  let created;
  let shown;
  const p = {
    current: () => file,
    leaf: { view: new MarkdownView(file, "unsaved editor text") },
    app: {
      vault: {
        getAbstractFileByPath: () => null,
        create: async (path, contents) => {
          created = { path, contents };
          return new TFile(path, { path: "/" });
        },
        read: async () => assert.fail("duplicate should use the live editor"),
      },
    },
    show: async (copy) => (shown = copy),
  };

  await duplicate(p);

  assert.deepEqual(created, {
    path: "Note copy.md",
    contents: "unsaved editor text",
  });
  assert.equal(shown.path, "Note copy.md");
});

test("trash refuses a stale confirmation and explains permanent deletion", async () => {
  notices.length = 0;
  const original = new TFile("Note.md");
  const replacement = new TFile("Other.md");
  let current = original;
  let trashed = 0;
  const p = {
    current: () => current,
    app: {
      vault: { getFileByPath: () => original },
      fileManager: { trashFile: async () => trashed++ },
    },
    run: async (fn) => fn(),
  };

  trash(p);
  assert.equal(lastSetting.buttons[1].text, "Cancel");
  assert.match(lastSetting.buttons[0].text, /^Trash Note\.md$/);
  assert.match(lastModal.elements?.[1]?.text ?? "", /permanently delete/);
  current = replacement;
  lastSetting.buttons[0].click();
  await Promise.resolve();

  assert.equal(trashed, 0);
  assert.ok(notices.some((notice) => /changed before/i.test(notice)));
});
