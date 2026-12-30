import { MarkdownView } from "obsidian";
import type Foli from "./main";

type CounterMode = "words" | "characters";

const countWords = (text: string) => {
  const value = text.trim();
  return value ? value.split(/\s+/u).length : 0;
};

const countCharacters = (text: string) => Array.from(text).length;

const getEditor = (p: Foli) =>
  p.leaf?.view instanceof MarkdownView ? p.leaf.view.editor : undefined;

export function mountCounter(p: Foli): () => void {
  const document = p.win?.document;
  if (
    !document ||
    typeof document.createElement !== "function" ||
    !document.body
  )
    return () => {};
  const animation = document.defaultView ?? window;

  const counter = document.createElement("button");
  counter.type = "button";
  counter.className = "foli-counter";
  counter.setAttribute("aria-label", "Toggle word and character count");
  counter.title = "Toggle word and character count";
  document.body.append(counter);

  let frame = 0;
  let disposed = false;
  let cachedEditor: ReturnType<typeof getEditor>;
  let cachedValue = "";
  let cachedMode: CounterMode | undefined;
  let cachedTotal = 0;
  let lastText = "";
  let lastMode = "";
  let lastHidden = false;
  const preventFocus = (event: MouseEvent) => event.preventDefault();
  const update = () => {
    frame = 0;
    if (disposed) return;
    const editor = getEditor(p);
    const hidden = p.mini || !p.current() || !editor;
    if (hidden !== lastHidden) {
      counter.hidden = hidden;
      lastHidden = hidden;
    }
    if (hidden) return;
    const mode: CounterMode =
      p.s.counter === "characters" ? "characters" : "words";
    const count = mode === "characters" ? countCharacters : countWords;
    const value = editor.getValue();
    if (
      editor !== cachedEditor ||
      value !== cachedValue ||
      mode !== cachedMode
    ) {
      cachedEditor = editor;
      cachedValue = value;
      cachedMode = mode;
      cachedTotal = count(value);
    }
    const selection = editor.getSelection();
    const selected = count(selection);
    const label = mode === "characters" ? "chars" : "words";
    const text = selection
      ? `${selected} / ${cachedTotal} ${label}`
      : `${cachedTotal} ${label}`;
    if (text !== lastText) {
      counter.textContent = text;
      lastText = text;
    }
    if (mode !== lastMode) {
      counter.dataset.mode = mode;
      lastMode = mode;
    }
  };
  const schedule = () => {
    if (!frame) frame = animation.requestAnimationFrame(update);
  };
  const toggle = () => {
    p.s.counter = p.s.counter === "characters" ? "words" : "characters";
    p.changed("counter");
    schedule();
  };

  counter.addEventListener("click", toggle);
  counter.addEventListener("mousedown", preventFocus);
  document.addEventListener("input", schedule, true);
  document.addEventListener("keyup", schedule, true);
  document.addEventListener("mouseup", schedule, true);
  document.addEventListener("selectionchange", schedule, true);
  const observer = new MutationObserver((records) => {
    if (
      records.some(
        (record) =>
          record.target !== counter &&
          !record.target.parentElement?.closest(".foli-actions"),
      )
    )
      schedule();
  });
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
  });
  schedule();

  return () => {
    disposed = true;
    if (frame) animation.cancelAnimationFrame(frame);
    counter.removeEventListener("click", toggle);
    counter.removeEventListener("mousedown", preventFocus);
    document.removeEventListener("input", schedule, true);
    document.removeEventListener("keyup", schedule, true);
    document.removeEventListener("mouseup", schedule, true);
    document.removeEventListener("selectionchange", schedule, true);
    observer.disconnect();
    counter.remove();
  };
}
