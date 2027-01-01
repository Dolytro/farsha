import type { ClipNode } from "../clipboard";

/**
 * Figma "NODE_CHANGES" message (decoded Kiwi) -> Farsha layers.
 * Supported: frames, groups, rectangles, ellipses, text, and vector shapes (as VECTOR layers).
 * Gradients (linear and radial, with their stops, angle and centre) and effects (drop and inner shadows,
 * layer and background blur) come across too. Not supported yet, so they degrade: auto layout (positions
 * are already computed, so layouts still look right), components / instances (become frames), images
 * (grey placeholder), angular and diamond gradients (first stop as a flat colour), strokes that are gradients.
 */

interface Guid {
  sessionID: number;
  localID: number;
}

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

interface FigPaint {
  type?: string;
  color?: Rgba;
  opacity?: number;
  visible?: boolean;
  gradientStops?: { color: Rgba; position: number }[];
  stops?: { color: Rgba; position: number }[];
  /** Maps the layer (0..1 on both axes) onto the gradient, whose line runs from (0, 0.5) to (1, 0.5). */
  transform?: { m00: number; m01: number; m02: number; m10: number; m11: number; m12: number };
}

interface FigEffect {
  type?: string;
  visible?: boolean;
  color?: Rgba;
  offset?: { x: number; y: number };
  radius?: number;
  spread?: number;
  showShadowBehindNode?: boolean;
}

interface FigNode {
  guid: Guid;
  parentIndex?: { guid: Guid; position: string };
  type: string;
  name?: string;
  visible?: boolean;
  opacity?: number;
  size?: { x: number; y: number };
  transform?: { m00: number; m01: number; m02: number; m10: number; m11: number; m12: number };
  fillPaints?: FigPaint[];
  effects?: FigEffect[];
  strokePaints?: FigPaint[];
  strokeWeight?: number;
  stackMode?: string;
  horizontalConstraint?: string;
  verticalConstraint?: string;
  stackChildPrimaryGrow?: number;
  stackChildAlignSelf?: string;
  stackPositioning?: string;
  stackSpacing?: number;
  stackCounterSpacing?: number;
  stackHorizontalPadding?: number;
  stackVerticalPadding?: number;
  stackPaddingLeft?: number;
  stackPaddingRight?: number;
  stackPaddingTop?: number;
  stackPaddingBottom?: number;
  stackPrimaryAlignItems?: string;
  stackCounterAlignItems?: string;
  stackPrimarySizing?: string;
  stackCounterSizing?: string;
  stackWrap?: boolean;
  strokeAlign?: string;
  strokeCap?: string;
  strokeJoin?: string;
  dashPattern?: number[];
  blendMode?: string;
  cornerRadius?: number;
  rectangleTopLeftCornerRadius?: number;
  rectangleTopRightCornerRadius?: number;
  rectangleBottomLeftCornerRadius?: number;
  rectangleBottomRightCornerRadius?: number;
  frameMaskDisabled?: boolean;
  internalOnly?: boolean;
  textData?: { characters?: string };
  characters?: string;
  fontSize?: number;
  fontName?: { family?: string; style?: string };
  textAlignHorizontal?: string;
  textAlignVertical?: string;
  textAutoResize?: string;
  textCase?: string;
  textDecoration?: string;
  paragraphSpacing?: number;
  lineHeight?: { value: number; units: string };
  letterSpacing?: { value: number; units: string };
  fillGeometry?: { commandsBlob: number }[];
  vectorData?: { vectorNetworkBlob?: number };
}

const key = (g: Guid) => `${g.sessionID}:${g.localID}`;
const hex2 = (n: number) => Math.max(0, Math.min(255, Math.round(n * 255))).toString(16).padStart(2, "0");
const toHex = (c: Rgba) => `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`;
const round = (n: number) => Math.round(n * 100) / 100;

type Solid = { type: "SOLID"; color: string; opacity: number };
type Gradient = { type: "GRADIENT_LINEAR" | "GRADIENT_RADIAL"; stops: { position: number; color: string; opacity: number }[]; angle: number; centerX?: number; centerY?: number; opacity: number };
type Paint = Solid | Gradient;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Where a point of the gradient's own space lies on the layer (the inverse of the paint's transform). */
function gradientPoint(t: NonNullable<FigPaint["transform"]>, x: number, y: number): { x: number; y: number } | null {
  const det = t.m00 * t.m11 - t.m01 * t.m10;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-9) return null;
  const dx = x - t.m02;
  const dy = y - t.m12;
  return { x: (t.m11 * dx - t.m01 * dy) / det, y: (-t.m10 * dx + t.m00 * dy) / det };
}

function gradient(p: FigPaint): Gradient | null {
  const list = p.gradientStops ?? p.stops;
  if (!list || list.length < 2) return null;
  const stops = list.map((s) => ({ position: round(clamp01(s.position)), color: toHex(s.color), opacity: round(s.color.a) }));
  const t = p.transform;
  if (p.type === "GRADIENT_RADIAL") {
    const c = t ? gradientPoint(t, 0.5, 0.5) : null;
    return { type: "GRADIENT_RADIAL", stops, angle: 0, opacity: p.opacity ?? 1, ...(c && (Math.abs(c.x - 0.5) > 0.005 || Math.abs(c.y - 0.5) > 0.005) ? { centerX: round(clamp01(c.x)), centerY: round(clamp01(c.y)) } : {}) };
  }
  const a = t ? gradientPoint(t, 0, 0.5) : null;
  const b = t ? gradientPoint(t, 1, 0.5) : null;
  const angle = a && b ? (((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI) % 360 + 360) % 360 : 0;
  return { type: "GRADIENT_LINEAR", stops, angle: round(angle), opacity: p.opacity ?? 1 };
}

/** Figma effects -> Farsha effects (shadows and blurs; anything else is left out). */
export function effectsOf(list: FigEffect[] | undefined): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const e of list ?? []) {
    const visible = e.visible !== false;
    if ((e.type === "DROP_SHADOW" || e.type === "INNER_SHADOW") && e.color) {
      out.push({
        type: e.type,
        x: round(e.offset?.x ?? 0),
        y: round(e.offset?.y ?? 0),
        blur: round(Math.max(0, e.radius ?? 0)),
        ...(e.spread ? { spread: round(e.spread) } : {}),
        ...(e.type === "DROP_SHADOW" && e.showShadowBehindNode === false ? { showBehind: false } : {}),
        color: toHex(e.color),
        opacity: round(e.color.a),
        visible,
      });
    } else if (e.type === "FOREGROUND_BLUR") out.push({ type: "LAYER_BLUR", radius: round(Math.max(0, e.radius ?? 0)), visible });
    else if (e.type === "BACKGROUND_BLUR") out.push({ type: "BACKGROUND_BLUR", radius: round(Math.max(0, e.radius ?? 0)), visible });
  }
  return out;
}

/** Figma paints -> flat solid paints (gradients use their first stop, images a grey placeholder). */
function paints(list: FigPaint[] | undefined, gradients = false): Paint[] {
  const out: Paint[] = [];
  for (const p of list ?? []) {
    if (p.visible === false) continue;
    const alpha = p.opacity ?? 1;
    const g = gradients && (p.type === "GRADIENT_LINEAR" || p.type === "GRADIENT_RADIAL") ? gradient(p) : null;
    if (g) out.push(g);
    else if (p.type === "SOLID" && p.color) out.push({ type: "SOLID", color: toHex(p.color), opacity: round(alpha * p.color.a) });
    else if (p.type?.startsWith("GRADIENT") && (p.gradientStops ?? p.stops)?.[0]) {
      const s = (p.gradientStops ?? p.stops)![0]!.color;
      out.push({ type: "SOLID", color: toHex(s), opacity: round(alpha * s.a) });
    } else if (p.type === "IMAGE") out.push({ type: "SOLID", color: "#d9d9d9", opacity: alpha });
  }
  return out;
}

const WEIGHTS: [RegExp, number][] = [
  [/thin|hairline/i, 100],
  [/extra\s*light|ultra\s*light/i, 200],
  [/light/i, 300],
  [/medium/i, 500],
  [/semi\s*bold|demi/i, 600],
  [/extra\s*bold|ultra\s*bold|heavy/i, 800],
  [/black/i, 900],
  [/bold/i, 700],
];

export function weightFromStyle(style: string | undefined): number {
  if (!style) return 400;
  return WEIGHTS.find(([re]) => re.test(style))?.[1] ?? 400;
}

/** Position, size and rotation. Figma stores the rotated top-left corner; Farsha rotates around the centre. */
function geometry(n: FigNode): { x: number; y: number; width: number; height: number; rotation: number } {
  const w = n.size?.x ?? 0;
  const h = n.size?.y ?? 0;
  const t = n.transform ?? { m00: 1, m01: 0, m02: 0, m10: 0, m11: 1, m12: 0 };
  const cx = t.m02 + (w * t.m00 + h * t.m01) / 2;
  const cy = t.m12 + (w * t.m10 + h * t.m11) / 2;
  const rotation = Math.abs(t.m10) < 1e-6 && Math.abs(t.m00 - 1) < 1e-6 ? 0 : round((Math.atan2(t.m10, t.m00) * 180) / Math.PI);
  return { x: round(cx - w / 2), y: round(cy - h / 2), width: round(w), height: round(h), rotation };
}

// ---------- vector geometry ----------

const f32 = (dv: DataView, o: number) => dv.getFloat32(o, true);
const fmt = (n: number) => String(round(n));

/** Figma path command blob -> SVG path data. */
export function commandsToPath(bytes: Uint8Array): string {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts: string[] = [];
  let o = 0;
  while (o < bytes.length) {
    const cmd = bytes[o++]!;
    const need = cmd === 1 || cmd === 2 ? 2 : cmd === 3 ? 4 : cmd === 4 ? 6 : 0;
    if (cmd > 4 || o + need * 4 > bytes.length) break;
    const v = Array.from({ length: need }, (_, i) => fmt(f32(dv, o + i * 4)));
    o += need * 4;
    parts.push(["Z", "M", "L", "Q", "C"][cmd]! + v.join(" "));
  }
  return parts.join("");
}

/** Figma vector network blob (vertices + bezier segments) -> SVG path data, chaining connected segments. */
export function networkToPath(bytes: Uint8Array): string {
  if (bytes.length < 12) return "";
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const nv = dv.getUint32(0, true);
  const ns = dv.getUint32(4, true);
  if (12 + nv * 12 + ns * 28 > bytes.length) return "";
  const verts = Array.from({ length: nv }, (_, i) => ({ x: f32(dv, 12 + i * 12 + 4), y: f32(dv, 12 + i * 12 + 8) }));
  const parts: string[] = [];
  let current = -1;
  let first = -1;
  for (let i = 0; i < ns; i++) {
    const o = 12 + nv * 12 + i * 28;
    const a = dv.getUint32(o + 4, true);
    const b = dv.getUint32(o + 16, true);
    const va = verts[a];
    const vb = verts[b];
    if (!va || !vb) continue;
    if (a !== current) {
      parts.push(`M${fmt(va.x)} ${fmt(va.y)}`);
      first = a;
    }
    const c1 = { x: va.x + f32(dv, o + 8), y: va.y + f32(dv, o + 12) };
    const c2 = { x: vb.x + f32(dv, o + 20), y: vb.y + f32(dv, o + 24) };
    const straight = c1.x === va.x && c1.y === va.y && c2.x === vb.x && c2.y === vb.y;
    parts.push(straight ? `L${fmt(vb.x)} ${fmt(vb.y)}` : `C${fmt(c1.x)} ${fmt(c1.y)} ${fmt(c2.x)} ${fmt(c2.y)} ${fmt(vb.x)} ${fmt(vb.y)}`);
    current = b;
    if (b === first) {
      parts.push("Z");
      current = -1;
    }
  }
  return parts.join("");
}

function vectorMarkup(d: string, fill: Solid | undefined, stroke: Solid | undefined, strokeWidth: number): string {
  const attrs = [
    `d="${d}"`,
    `fill="${fill ? fill.color : "none"}"`,
    fill && fill.opacity !== 1 ? `fill-opacity="${fill.opacity}"` : "",
    stroke ? `stroke="${stroke.color}" stroke-width="${strokeWidth}"` : "",
    stroke && stroke.opacity !== 1 ? `stroke-opacity="${stroke.opacity}"` : "",
  ].filter(Boolean);
  return `<path ${attrs.join(" ")}/>`;
}

// ---------- tree ----------

const CONTAINERS = new Set(["FRAME", "SYMBOL", "INSTANCE", "COMPONENT", "COMPONENT_SET", "SECTION"]);
const VECTORS = new Set(["VECTOR", "LINE", "STAR", "REGULAR_POLYGON", "BOOLEAN_OPERATION"]);

interface Blobs {
  [i: number]: Uint8Array | undefined;
}

/** The four corner radii (top left, top right, bottom right, bottom left) when they differ, else null. */
export function cornerRadii(n: FigNode): [number, number, number, number] | null {
  const r: [number, number, number, number] = [n.rectangleTopLeftCornerRadius, n.rectangleTopRightCornerRadius, n.rectangleBottomRightCornerRadius, n.rectangleBottomLeftCornerRadius].map((v) => round(Math.max(0, v ?? n.cornerRadius ?? 0))) as [number, number, number, number];
  return r.every((v) => v === r[0]) ? null : r;
}

const PRIMARY: Record<string, string> = { MIN: "MIN", CENTER: "CENTER", MAX: "MAX", SPACE_BETWEEN: "SPACE_BETWEEN" };
const COUNTER: Record<string, string> = { MIN: "MIN", CENTER: "CENTER", MAX: "MAX", BASELINE: "BASELINE" };

/** Auto layout of a Figma frame in Farsha's names; null for a frame without it. Sizes a frame "resizes to fit" hug their content. */
export function autoLayoutOf(n: FigNode): Record<string, unknown> | null {
  if (n.stackMode !== "HORIZONTAL" && n.stackMode !== "VERTICAL") return null;
  const num = (v: number | undefined) => round(Math.max(0, Number.isFinite(v) ? (v as number) : 0));
  const h = n.stackHorizontalPadding;
  const v = n.stackVerticalPadding;
  return {
    layoutMode: n.stackMode,
    itemSpacing: num(n.stackSpacing),
    paddingLeft: num(n.stackPaddingLeft ?? h),
    paddingRight: num(n.stackPaddingRight ?? h),
    paddingTop: num(n.stackPaddingTop ?? v),
    paddingBottom: num(n.stackPaddingBottom ?? v),
    primaryAxisAlign: PRIMARY[n.stackPrimaryAlignItems ?? "MIN"] ?? "MIN",
    counterAxisAlign: COUNTER[n.stackCounterAlignItems ?? "MIN"] ?? "MIN",
    primarySizing: n.stackPrimarySizing?.startsWith("RESIZE_TO_FIT") ? "HUG" : "FIXED",
    counterSizing: n.stackCounterSizing?.startsWith("RESIZE_TO_FIT") ? "HUG" : "FIXED",
    ...(n.stackWrap ? { layoutWrap: true, counterSpacing: num(n.stackCounterSpacing) } : {}),
  };
}

const CONSTRAINTS = new Set(["MIN", "MAX", "CENTER", "STRETCH", "SCALE"]);

/** Constraints, and how a child sits in its parent's auto layout (fill container, ignore auto layout). `parentLayout` is the parent's direction. */
export function childLook(n: FigNode, parentLayout: string | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (n.horizontalConstraint && CONSTRAINTS.has(n.horizontalConstraint) && n.horizontalConstraint !== "MIN") out.constraintH = n.horizontalConstraint;
  if (n.verticalConstraint && CONSTRAINTS.has(n.verticalConstraint) && n.verticalConstraint !== "MIN") out.constraintV = n.verticalConstraint;
  if (parentLayout === "HORIZONTAL" || parentLayout === "VERTICAL") {
    if (n.stackPositioning === "ABSOLUTE") out.layoutPositioning = "ABSOLUTE";
    else {
      const main = parentLayout === "HORIZONTAL" ? "layoutSizingH" : "layoutSizingV";
      const cross = parentLayout === "HORIZONTAL" ? "layoutSizingV" : "layoutSizingH";
      if ((n.stackChildPrimaryGrow ?? 0) > 0) out[main] = "FILL";
      if (n.stackChildAlignSelf === "STRETCH") out[cross] = "FILL";
    }
  }
  return out;
}

const ALIGN: Record<string, string> = { INSIDE: "INSIDE", CENTER: "CENTER", OUTSIDE: "OUTSIDE" };
const CAP: Record<string, string> = { NONE: "NONE", ROUND: "ROUND", SQUARE: "SQUARE" };
const JOIN: Record<string, string> = { MITER: "MITER", BEVEL: "BEVEL", ROUND: "ROUND" };
const BLEND = new Set(["DARKEN", "MULTIPLY", "COLOR_BURN", "LIGHTEN", "SCREEN", "COLOR_DODGE", "OVERLAY", "SOFT_LIGHT", "HARD_LIGHT", "DIFFERENCE", "EXCLUSION", "HUE", "SATURATION", "COLOR", "LUMINOSITY"]);

/** Stroke position, dash, caps and joins of a Figma layer, in Farsha's names (only what differs from the defaults). */
export function strokeLook(n: FigNode): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (n.strokeAlign && ALIGN[n.strokeAlign]) out.strokeAlign = ALIGN[n.strokeAlign];
  const dash = (n.dashPattern ?? []).filter((v) => Number.isFinite(v) && v >= 0);
  if (dash.length) out.strokeDash = [round(dash[0]!), round(dash[1] ?? dash[0]!)];
  if (n.strokeCap && CAP[n.strokeCap]) out.strokeCap = CAP[n.strokeCap];
  if (n.strokeJoin && JOIN[n.strokeJoin]) out.strokeJoin = JOIN[n.strokeJoin];
  return out;
}

function cornerRadius(n: FigNode): number {
  if (typeof n.cornerRadius === "number") return n.cornerRadius;
  return Math.max(n.rectangleTopLeftCornerRadius ?? 0, n.rectangleTopRightCornerRadius ?? 0, n.rectangleBottomLeftCornerRadius ?? 0, n.rectangleBottomRightCornerRadius ?? 0);
}

function convertNode(n: FigNode, kids: Map<string, FigNode[]>, blobs: Blobs, parentLayout?: string): ClipNode | null {
  if (n.visible === false) return null;
  const g = geometry(n);
  const fills = paints(n.fillPaints, true);
  const flatFills = paints(n.fillPaints) as Solid[];
  const strokes = paints(n.strokePaints) as Solid[];
  const fx = effectsOf(n.effects);
  const base = { name: n.name ?? n.type, ...g, opacity: n.opacity ?? 1, ...childLook(n, parentLayout), ...(fx.length ? { effects: fx } : {}), ...(n.blendMode && BLEND.has(n.blendMode) ? { blendMode: n.blendMode } : {}) };
  const paint = { fills, strokes, strokeWidth: n.strokeWeight ?? 1, ...(strokes.length ? strokeLook(n) : {}) };
  const radii = cornerRadii(n);
  const children = () => (kids.get(key(n.guid)) ?? []).map((c) => convertNode(c, kids, blobs, n.stackMode)).filter((c): c is ClipNode => c !== null);

  if (CONTAINERS.has(n.type)) {
    return { type: "FRAME", props: { ...base, ...paint, cornerRadius: cornerRadius(n), ...(radii ? { cornerRadii: radii } : {}), ...(autoLayoutOf(n) ?? {}), clipsContent: !n.frameMaskDisabled }, children: children() };
  }
  switch (n.type) {
    case "GROUP":
      return { type: "GROUP", props: { ...base }, children: children() };
    case "RECTANGLE":
    case "ROUNDED_RECTANGLE":
      return { type: "RECTANGLE", props: { ...base, ...paint, cornerRadius: cornerRadius(n), ...(radii ? { cornerRadii: radii } : {}) }, children: [] };
    case "ELLIPSE":
      return { type: "ELLIPSE", props: { ...base, ...paint }, children: [] };
    case "TEXT": {
      const characters = n.textData?.characters ?? n.characters ?? "";
      if (!characters) return null;
      const size = n.fontSize ?? 16;
      const lh = n.lineHeight;
      const lineHeight = lh?.units === "PIXELS" ? lh.value : lh?.units === "PERCENT" ? (lh.value / 100) * size : "AUTO";
      const ls = n.letterSpacing;
      const letterSpacing = ls?.units === "PIXELS" ? ls.value : ls?.units === "PERCENT" ? (ls.value / 100) * size : 0;
      const align = n.textAlignHorizontal === "CENTER" ? "CENTER" : n.textAlignHorizontal === "RIGHT" ? "RIGHT" : "LEFT";
      const resize = n.textAutoResize === "NONE" ? "NONE" : n.textAutoResize === "HEIGHT" ? "HEIGHT" : n.textAutoResize === "WIDTH_AND_HEIGHT" ? "WIDTH_AND_HEIGHT" : undefined;
      const look = {
        ...(resize ? { textAutoResize: resize } : {}),
        ...(n.textAlignVertical === "CENTER" || n.textAlignVertical === "BOTTOM" ? { textVerticalAlign: n.textAlignVertical } : {}),
        ...(n.textCase === "UPPER" || n.textCase === "LOWER" || n.textCase === "TITLE" || n.textCase === "SMALL_CAPS" ? { textCase: n.textCase } : {}),
        ...(n.textDecoration === "UNDERLINE" || n.textDecoration === "STRIKETHROUGH" ? { textDecoration: n.textDecoration } : {}),
        ...(n.paragraphSpacing && n.paragraphSpacing > 0 ? { paragraphSpacing: round(n.paragraphSpacing) } : {}),
      };
      return {
        type: "TEXT",
        props: { ...base, ...look, name: n.name ?? characters.slice(0, 40), characters, fontSize: size, fontFamily: n.fontName?.family ?? "Inter", fontWeight: weightFromStyle(n.fontName?.style), lineHeight, letterSpacing, textAlign: align, fills },
        children: [],
      };
    }
    default:
      break;
  }
  if (VECTORS.has(n.type)) {
    const geo = n.fillGeometry?.[0]?.commandsBlob;
    const net = n.vectorData?.vectorNetworkBlob;
    const bytes = geo !== undefined ? blobs[geo] : net !== undefined ? blobs[net] : undefined;
    const d = bytes ? (geo !== undefined ? commandsToPath(bytes) : networkToPath(bytes)) : "";
    const w = g.width || 1;
    const h = g.height || 1;
    if (d) {
      return {
        type: "VECTOR",
        props: { ...base, width: w, height: h, viewBox: `0 0 ${w} ${h}`, markup: vectorMarkup(d, flatFills[0], strokes[0], n.strokeWeight ?? 1) },
        children: [],
      };
    }
    return { type: "RECTANGLE", props: { ...base, ...paint, cornerRadius: 0 }, children: [] }; // no geometry: keep the box
  }
  return null; // slices, stickies, widgets, ...
}

/** Convert a decoded Figma message into top-level Farsha layers (canvas coordinates preserved). */
export function convertMessage(msg: Record<string, unknown>): ClipNode[] {
  const changes = (msg.nodeChanges as FigNode[] | undefined) ?? [];
  const blobs: Blobs = {};
  ((msg.blobs as { bytes: Uint8Array }[] | undefined) ?? []).forEach((b, i) => {
    blobs[i] = b.bytes;
  });

  const byKey = new Map(changes.map((n) => [key(n.guid), n]));
  const kids = new Map<string, FigNode[]>();
  for (const n of changes) {
    const p = n.parentIndex;
    if (!p) continue;
    const list = kids.get(key(p.guid)) ?? [];
    list.push(n);
    kids.set(key(p.guid), list);
  }
  // Siblings are ordered by a fractional-index string, lowest at the back.
  for (const list of kids.values()) list.sort((a, b) => ((a.parentIndex?.position ?? "") < (b.parentIndex?.position ?? "") ? -1 : 1));

  // Top-level layers are the children of a page (CANVAS), or layers whose parent isn't in the paste.
  const roots = changes.filter((n) => {
    if (n.type === "DOCUMENT" || n.type === "CANVAS" || n.internalOnly) return false;
    const parent = n.parentIndex ? byKey.get(key(n.parentIndex.guid)) : undefined;
    return !parent || parent.type === "CANVAS" || parent.type === "DOCUMENT";
  });
  roots.sort((a, b) => ((a.parentIndex?.position ?? "") < (b.parentIndex?.position ?? "") ? -1 : 1));
  return roots.map((n) => convertNode(n, kids, blobs)).filter((c): c is ClipNode => c !== null);
}
