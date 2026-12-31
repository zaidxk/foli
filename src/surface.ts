import { release } from "node:os";

export type Surface = "mac" | "acrylic" | "solid";

export function suppressWindowsAccent(win: {
  getAccentColor?(): string | boolean;
  setAccentColor?(color: string | boolean | null): void;
}) {
  try {
    const previous = win.getAccentColor?.();
    win.setAccentColor?.(false);
    return () => {
      try {
        win.setAccentColor?.(previous ?? null);
      } catch {
        // The popout may already be destroyed.
      }
    };
  } catch {
    // Some Obsidian hosts expose only part of the Electron window API.
    return () => {};
  }
}

export function surfaceFor(
  platform = process.platform,
  version = release(),
): Surface {
  if (platform === "darwin") return "mac";
  // Windows 11 22H2 introduced system backdrop materials.
  if (platform === "win32" && Number(version.split(".")[2]) >= 22621)
    return "acrylic";
  return "solid";
}

export function surfaceState(
  surface: Surface,
  settings: { glass: boolean; frost: boolean; preset: string },
) {
  const glass =
    surface === "mac"
      ? settings.glass
      : surface === "acrylic" && settings.frost;
  return {
    glass,
    frost: glass && settings.frost,
    preset:
      surface !== "mac" && settings.preset === "Glass"
        ? "Native"
        : settings.preset,
  };
}

export function applyAcrylic(
  window: {
    setBackgroundMaterial(material: string): void;
    setBackgroundColor(color: string): void;
  },
  enabled: boolean,
  background: string,
) {
  try {
    window.setBackgroundMaterial(enabled ? "acrylic" : "none");
    window.setBackgroundColor(enabled ? "#00000000" : background);
    return true;
  } catch {
    // An older Electron host may lack the API even on a recent Windows build.
    try {
      window.setBackgroundMaterial("none");
    } catch {}
    try {
      window.setBackgroundColor(background);
    } catch {}
    return false;
  }
}

export function windowSurface(remote: any, helper: any, win?: any): Surface {
  const kind = surfaceFor();
  try {
    const handle = win ?? remote?.getCurrentWindow?.();
    if (!handle?.setBackgroundColor) return "solid";
    if (kind === "mac" && (helper?.surface || handle.setVibrancy)) return kind;
    if (kind === "acrylic" && handle.setBackgroundMaterial) return kind;
  } catch {
    // A detached window cannot advertise effects.
  }
  return "solid";
}

export function applyMacSurface(
  win: {
    setBackgroundColor(color: string): void;
    getNativeWindowHandle(): Buffer;
    setVibrancy(value: string | null): void;
  },
  helper:
    | {
        surface?(
          handle: Buffer,
          glass: boolean,
          frost: boolean,
          opacity: number,
        ): boolean;
      }
    | undefined,
  glass: boolean,
  frost: boolean,
  background: () => string,
  opacity = 1,
) {
  try {
    win.setBackgroundColor(glass ? "#00000000" : background());
    try {
      if (
        helper?.surface?.(
          win.getNativeWindowHandle(),
          glass,
          frost && opacity > 0,
          opacity,
        )
      )
        return true;
    } catch {
      // A missing or incompatible optional helper should not disable vibrancy.
    }
    win.setVibrancy(glass && frost && opacity > 0 ? "popover" : null);
    return true;
  } catch {
    try {
      win.setVibrancy(null);
    } catch {}
    try {
      win.setBackgroundColor(background());
    } catch {}
    return false;
  }
}
