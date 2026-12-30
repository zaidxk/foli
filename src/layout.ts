export type Box = { x: number; y: number; width: number; height: number };
export const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(v, max));
export function place(area: Box, b: Box, snap = false): Box {
  const width = clamp(
    Math.round(b.width),
    Math.min(260, area.width),
    area.width,
  );
  const height = clamp(
    Math.round(b.height),
    Math.min(120, area.height),
    area.height,
  );
  function axis(pos: number, start: number, end: number) {
    const n = clamp(Math.round(pos), start, end);
    return snap && n - start < 18 ? start : snap && end - n < 18 ? end : n;
  }
  return {
    width,
    height,
    x: axis(b.x, area.x, area.x + area.width - width),
    y: axis(b.y, area.y, area.y + area.height - height),
  };
}
export function fit(
  area: Box,
  anchor: Box,
  content: number,
  line: number,
  autoWidth: boolean,
) {
  const height = clamp(Math.ceil(content), 220, Math.floor(area.height * 0.8));
  const width = autoWidth
    ? clamp(Math.ceil(line), 340, Math.max(340, Math.floor(area.width * 0.6)))
    : anchor.width;
  // A tall note can cross the midpoint without the user moving it.
  // Anchor upward only when the compact window itself is in the lower half.
  const bottom =
    anchor.y + Math.min(anchor.height, 220) / 2 > area.y + area.height / 2;
  return place(area, {
    ...anchor,
    width,
    height,
    y: bottom ? anchor.y + anchor.height - height : anchor.y,
  });
}
export function pathFor(raw: string) {
  const p = raw
    .trim()
    .replaceAll("\\", "/")
    .replace(/\/{2,}/g, "/");
  if (
    !p ||
    p.startsWith("/") ||
    p.split("/").some((s) => !s || s.startsWith(".") || s.includes(":"))
  )
    throw Error("Choose a relative note path inside the vault.");
  return /\.md$/i.test(p) ? p : p + ".md";
}

// Some window managers send resize long after setBounds returns.
// Only ignore a recent request that actually matches the reported size.
export function matchesResize(
  requested: { width: number; height: number; until: number } | undefined,
  actual: Box,
  now: number,
) {
  return (
    !!requested &&
    now <= requested.until &&
    requested.width === actual.width &&
    requested.height === actual.height
  );
}
