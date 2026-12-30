import { MarkdownView, Notice } from "obsidian";
import type Foli from "./main";

const MAX_HISTORY = 100;

/** A small, path-based history for the notes shown in Foli. */
export class Navigation {
  private paths: string[] = [];
  private position = -1;
  private moving = false;

  visit(path: string): void {
    if (!path || this.moving || this.paths[this.position] === path) return;
    this.paths.splice(this.position + 1);
    this.paths.push(path);
    if (this.paths.length > MAX_HISTORY) this.paths.shift();
    this.position = this.paths.length - 1;
  }

  rename(old: string, path: string): void {
    if (!old || !path || old === path) return;
    this.paths = this.paths.map((entry) => (entry === old ? path : entry));
  }

  remove(path: string): void {
    const oldPosition = this.position;
    const removedBefore = this.paths
      .slice(0, oldPosition)
      .filter((entry) => entry === path).length;
    const wasCurrent = this.paths[oldPosition] === path;
    this.paths = this.paths.filter((entry) => entry !== path);
    if (!this.paths.length) {
      this.position = -1;
    } else if (wasCurrent) {
      this.position = Math.min(
        oldPosition - removedBefore - 1,
        this.paths.length - 1,
      );
    } else {
      this.position = Math.min(
        oldPosition - removedBefore,
        this.paths.length - 1,
      );
    }
  }

  async back(p: Foli): Promise<void> {
    await this.go(p, this.position - 1);
  }

  async forward(p: Foli): Promise<void> {
    await this.go(p, this.position + 1);
  }

  private async go(p: Foli, next: number): Promise<void> {
    const path = this.paths[next];
    if (!path) return;
    const target = p.app.vault.getFileByPath(path);
    if (!target) {
      this.remove(path);
      return;
    }
    const previous = this.position;
    this.position = next;
    this.moving = true;
    try {
      await p.show(target);
    } catch (error) {
      this.position = previous;
      throw error;
    } finally {
      this.moving = false;
    }
  }
}

function currentFile(p: Foli) {
  const file = p.current();
  if (!file) new Notice("Open a note in Foli first.");
  return file;
}

export function findInNote(p: Foli): void {
  if (!currentFile(p)) return;
  const view = p.leaf?.view;
  if (!(view instanceof MarkdownView)) {
    new Notice("Open a Markdown note in Foli first.");
    return;
  }
  view.showSearch(false);
}

export async function copyLink(p: Foli): Promise<void> {
  const file = currentFile(p);
  if (!file) return;
  const link = p.app.fileManager.generateMarkdownLink(file, "");
  await navigator.clipboard.writeText(link);
  new Notice("Copied note link.");
}

export async function copyMarkdown(p: Foli): Promise<void> {
  const file = currentFile(p);
  if (!file) return;
  const view = p.leaf?.view;
  const markdown =
    view instanceof MarkdownView
      ? view.editor.getValue()
      : await p.app.vault.cachedRead(file);
  await navigator.clipboard.writeText(markdown);
  new Notice("Copied note as Markdown.");
}
