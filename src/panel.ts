import { MarkdownView, setIcon } from "obsidian";
import type Foli from "./main";

export interface Action {
  group: string;
  label: string;
  icon: string;
  run: () => unknown;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
}

/** Show the searchable action palette in Foli's popout and return its cleanup. */
export function showActions(p: Foli, items: Action[]): () => void {
  const doc = p.win?.document;
  if (!doc) return () => {};

  const view = p.leaf?.view;
  const editor = view instanceof MarkdownView ? view.editor : undefined;
  const selections = editor?.listSelections();
  const previousActive = doc.activeElement as HTMLElement | null;
  let closed = false;
  let selected = 0;

  const root = doc.createElement("section");
  root.className = "foli-actions";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Foli actions");

  const results = doc.createElement("div");
  results.className = "foli-actions-results";
  results.setAttribute("role", "listbox");
  const search = doc.createElement("input");
  search.className = "foli-actions-search";
  search.type = "search";
  search.placeholder = "Search actions…";
  search.setAttribute("aria-label", "Search actions");
  search.autocomplete = "off";
  root.append(results, search);
  doc.body.append(root);

  const searchable = (item: Action) =>
    `${item.label} ${item.group}`.toLocaleLowerCase();
  const visible = () => {
    const query = search.value.trim().toLocaleLowerCase();
    return items.filter((item) => !query || searchable(item).includes(query));
  };

  const focusEditor = () => {
    if (editor && selections && view === p.leaf?.view) {
      editor.setSelections(selections);
      editor.focus();
    } else previousActive?.focus();
  };

  const cleanup = () => {
    if (closed) return;
    closed = true;
    doc.removeEventListener("keydown", onKeydown, true);
    doc.removeEventListener("pointerdown", onPointerdown, true);
    root.remove();
    focusEditor();
  };

  const run = (item: Action) => {
    if (item.disabled || closed) return;
    cleanup();
    p.run(() => item.run());
  };

  const select = (index: number) => {
    const buttons = [...results.querySelectorAll<HTMLButtonElement>("button")];
    if (!buttons.length) {
      selected = 0;
      return;
    }
    selected = (index + buttons.length) % buttons.length;
    buttons.forEach((button, i) => {
      button.classList.toggle("is-selected", i === selected);
      button.setAttribute("aria-selected", String(i === selected));
    });
    buttons[selected]?.scrollIntoView({ block: "nearest" });
  };

  const render = () => {
    results.replaceChildren();
    const matches = visible();
    const groups = new Map<string, Action[]>();
    for (const item of matches) {
      const group = groups.get(item.group) ?? [];
      group.push(item);
      groups.set(item.group, group);
    }
    for (const [name, group] of groups) {
      const section = doc.createElement("div");
      section.className = "foli-actions-section";
      const heading = doc.createElement("div");
      heading.className = "foli-actions-heading";
      heading.textContent = name;
      section.append(heading);
      for (const item of group) {
        const button = doc.createElement("button");
        button.className = "foli-action";
        if (item.danger) button.classList.add("is-danger");
        if (item.disabled) button.classList.add("is-disabled");
        button.type = "button";
        button.disabled = !!item.disabled;
        button.setAttribute("role", "option");
        button.setAttribute("aria-label", item.label);
        button.setAttribute("aria-selected", "false");
        const icon = doc.createElement("span");
        icon.className = "foli-action-icon";
        setIcon(icon, item.icon);
        const label = doc.createElement("span");
        label.className = "foli-action-label";
        label.textContent = item.label;
        button.append(icon, label);
        if (item.shortcut) {
          const shortcut = doc.createElement("kbd");
          shortcut.className = "foli-action-shortcut";
          shortcut.textContent = item.shortcut;
          button.append(shortcut);
        }
        button.addEventListener("click", () => run(item));
        section.append(button);
      }
      results.append(section);
    }
    root.classList.toggle("is-empty", matches.length === 0);
    if (matches.length === 0) {
      const empty = doc.createElement("div");
      empty.className = "foli-actions-empty";
      empty.textContent = "No matching actions";
      results.append(empty);
    }
    select(Math.min(selected, results.querySelectorAll("button").length - 1));
  };

  function onKeydown(event: KeyboardEvent) {
    if (closed || event.isComposing) return;
    const buttons = results.querySelectorAll<HTMLButtonElement>("button");
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (search.value) {
        search.value = "";
        selected = 0;
        render();
      } else cleanup();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      select(selected + (event.key === "ArrowDown" ? 1 : -1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      buttons[selected]?.click();
    }
  }

  function onPointerdown(event: PointerEvent) {
    if (!root.contains(event.target as Node)) cleanup();
  }

  search.addEventListener("input", () => {
    selected = 0;
    render();
  });
  doc.addEventListener("keydown", onKeydown, true);
  doc.addEventListener("pointerdown", onPointerdown, true);
  render();
  search.focus();
  return cleanup;
}
