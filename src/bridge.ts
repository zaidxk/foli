import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { Notice } from "obsidian";
export function bridge() {
  try {
    return require("electron").remote ?? require("@electron/remote");
  } catch {
    return null;
  }
}
export function restore(bundle: string) {
  if (
    process.platform === "darwin" &&
    /^[a-zA-Z0-9.-]+$/.test(bundle) &&
    !bundle.includes("obsidian")
  )
    execFile("/usr/bin/open", ["-b", bundle], () => {});
}
export function endpoint(port: number, action: () => void) {
  const server = createServer((req, res) => {
    if (
      req.headers.origin ||
      !["127.0.0.1:" + port, "localhost:" + port].includes(
        req.headers.host || "",
      ) ||
      req.url != "/toggle" ||
      !["GET", "POST"].includes(req.method || "")
    ) {
      res.writeHead(403).end();
      return;
    }
    action();
    res.end("ok");
  });
  let retry: NodeJS.Timeout;
  function listen() {
    server.listen(port, "127.0.0.1");
  }
  server.on("error", () => {
    new Notice("Foli could not bind the toggle port. Retrying in 30 seconds.");
    retry = setTimeout(listen, 30000);
  });
  listen();
  return () => {
    clearTimeout(retry);
    server.close();
  };
}

// Obsidian owns the popout. Its Electron handle can arrive after the DOM.
export function popoutHandle(win: Window) {
  try {
    const host = win as Window & {
      electron?: { remote?: { getCurrentWindow(): any } };
    };
    return host.electron?.remote?.getCurrentWindow();
  } catch {
    return undefined;
  }
}

export function pointerDisplay(remote: any) {
  try {
    const cursor = remote.screen.getCursorScreenPoint();
    const display = remote.screen.getDisplayNearestPoint(cursor);
    return display?.workArea ? { cursor, display } : undefined;
  } catch {
    return undefined;
  }
}

export function pinWindow(
  win: {
    setAlwaysOnTop(on: boolean, level?: string): void;
    isVisible?(): boolean;
    isMinimized?(): boolean;
    moveTop?(): void;
  },
  pin: boolean,
) {
  if (pin && (process.platform === "darwin" || process.platform === "win32")) {
    const level = process.platform === "darwin" ? "status" : "screen-saver";
    if (!windowOperation(() => win.setAlwaysOnTop(true, level)))
      win.setAlwaysOnTop(true);
    // Windows shares one topmost group. Raise within it without taking focus.
    // Electron's moveTop also shows hidden windows on Windows.
    if (process.platform === "win32")
      windowOperation(() => {
        if (win.isVisible?.() && !win.isMinimized?.()) win.moveTop?.();
      });
    return;
  }
  win.setAlwaysOnTop(pin);
}

export function registerShortcut(remote: any, key: string, run: () => void) {
  try {
    return !!remote?.globalShortcut?.register(key, run);
  } catch {
    return false;
  }
}

export function unregisterShortcut(remote: any, key: string) {
  try {
    remote?.globalShortcut?.unregister(key);
  } catch (error) {
    console.warn("Foli could not release shortcut", key, error);
  }
}

// Optional desktop features must not prevent opening the editor.
export function windowOperation(operation: () => void) {
  try {
    operation();
    return true;
  } catch (error) {
    console.warn("Foli desktop operation unavailable", error);
    return false;
  }
}

export function applySpaces(win: any, enabled: boolean) {
  if (process.platform === "win32" || !win.setVisibleOnAllWorkspaces)
    return false;
  return windowOperation(() =>
    win.setVisibleOnAllWorkspaces(enabled, {
      visibleOnFullScreen: enabled,
      // Keep Obsidian and its Dock icon visible during Mac process conversion.
      skipTransformProcessType: true,
    }),
  );
}
