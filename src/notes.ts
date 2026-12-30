import { MarkdownView, Modal, Notice, Setting, TFile } from "obsidian";
import type Foli from "./main";

function currentFile(p: Foli): TFile | undefined {
  const file = p.current();
  if (!file) new Notice("Open a note in Foli first.");
  return file ?? undefined;
}

function copyPath(file: TFile, p: Foli): string {
  const folder =
    file.parent?.path && file.parent.path !== "/" ? file.parent.path : "";
  const prefix = file.basename + " copy";
  const extension = file.extension ? "." + file.extension : "";
  let number = 1;
  let name = prefix + extension;
  const path = () => (folder ? folder + "/" : "") + name;
  while (p.app.vault.getAbstractFileByPath(path())) {
    number++;
    name = prefix + " " + number + extension;
  }
  return path();
}

export async function duplicate(p: Foli): Promise<void> {
  const file = currentFile(p);
  if (!file) return;

  const destination = copyPath(file, p);
  const view = p.leaf?.view;
  const contents =
    view instanceof MarkdownView && view.file?.path === file.path
      ? view.editor.getValue()
      : await p.app.vault.read(file);
  const copy = await p.app.vault.create(destination, contents);
  await p.show(copy);
}

export async function openInObsidian(p: Foli): Promise<void> {
  const file = currentFile(p);
  if (!file) return;
  const workspace = p.app.workspace;
  let leaf = workspace
    .getLeavesOfType("markdown")
    .find(
      (leaf) =>
        leaf.getRoot() === workspace.rootSplit &&
        leaf.view instanceof MarkdownView &&
        leaf.view.file === file,
    );
  if (!leaf) {
    const recent = workspace.getMostRecentLeaf(workspace.rootSplit);
    if (recent) workspace.setActiveLeaf(recent, { focus: true });
    leaf = workspace.getLeaf("tab");
  }
  await leaf.openFile(file, { active: true });
  workspace.setActiveLeaf(leaf, { focus: true });
}

class TrashModal extends Modal {
  constructor(
    app: Foli["app"],
    private readonly p: Foli,
    private readonly file: TFile,
    private readonly path: string,
    private readonly name: string,
  ) {
    super(app);
  }

  onOpen() {
    this.setTitle(`Trash ${this.name}?`);
    this.contentEl.createEl("p", {
      text: `Remove “${this.path}” from the vault?`,
    });
    this.contentEl.createEl("p", {
      text: "Obsidian will use your configured deletion preference, which may permanently delete this note.",
      cls: "mod-warning",
    });
    new Setting(this.contentEl)
      .addButton((button) =>
        button
          .setButtonText(`Trash ${this.name}`)
          .setWarning()
          .onClick(() => {
            this.close();
            void this.p.run(() => this.trash());
          }),
      )
      .addButton((button) =>
        button.setButtonText("Cancel").onClick(() => this.close()),
      );
  }

  private async trash() {
    const current = this.p.current();
    if (current !== this.file || current.path !== this.path) {
      new Notice("Foli note changed before it could be trashed.");
      return;
    }
    const file = this.p.app.vault.getFileByPath(this.path);
    if (!file || file !== this.file) {
      new Notice("That note no longer exists.");
      return;
    }
    await this.p.app.fileManager.trashFile(file);
  }
}

export function trash(p: Foli): void {
  const file = currentFile(p);
  if (!file) return;
  new TrashModal(p.app, p, file, file.path, file.name).open();
}

export function openSettings(p: Foli): void {
  const setting = (
    p.app as Foli["app"] & {
      setting?: { open(): void; openTabById(id: string): void };
    }
  ).setting;
  if (!setting) {
    new Notice("Obsidian settings are unavailable.");
    return;
  }
  setting.open();
  setting.openTabById(p.manifest.id);
}
