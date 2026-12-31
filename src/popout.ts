// Use a panel to join another app's native fullscreen Space. Electron
// chooses the window type at creation, before we receive the popout handle.
// Obsidian's openPopoutLeaf synchronously opens a blank popup and exposes
// only its bounds. Scope the extra feature to that one call.
export function openScratchpad<T>(
  host: Window,
  create: () => T,
  platform = process.platform,
): T {
  if (platform !== "darwin") return create();
  const open = host.open;
  const restore = () => {
    if (host.open === panel) host.open = open;
  };
  const panel: Window["open"] = (url, target, features) => {
    if (
      url === "about:blank" &&
      target === "_blank" &&
      features?.split(",").includes("popup")
    ) {
      restore();
      features += ",type=panel";
    }
    return open.call(host, url, target, features);
  };
  try {
    Reflect.set(host, "open", panel);
    return create();
  } finally {
    restore();
  }
}
