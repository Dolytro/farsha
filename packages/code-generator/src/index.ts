import { cssBlendMode, isolatesBlend, paintColor, shownPaints, type DesignNode, type Paint } from "@farsha/types";
import { generateAndroidXml } from "./androidxml";
import { generateCompose } from "./compose";
import { generateFlutter } from "./flutter";
import { generateSwiftUI } from "./swiftui";
import { generateUIKit } from "./uikit";

export { generateSwiftUI, swiftColor, swiftPaint } from "./swiftui";
export { composeColor, composePaint, generateCompose } from "./compose";
export { generateUIKit, uiColor, uikitClassName } from "./uikit";
export { androidColor, generateAndroidXml } from "./androidxml";

export type Language = "css" | "html" | "react" | "vue" | "tailwind" | "swiftui" | "uikit" | "compose" | "androidxml" | "flutter";
export type Decl = [prop: string, value: string];
export type ChildrenOf = (id: string) => DesignNode[];

const px = (n: number) => `${Math.round(n * 100) / 100}px`;

export function toRgba(hex: string, opacity = 1): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const v = parseInt(m[1]!, 16);
  const [r, g, b] = [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  return opacity >= 1 ? `#${m[1]!.toLowerCase()}` : `rgba(${r}, ${g}, ${b}, ${Math.round(opacity * 100) / 100})`;
}

/** Gives the CSS custom property name of a colour variable, or undefined when it is unknown. */
export type VariableName = (variableId: string) => string | undefined;

/** Set by generateCode while it runs, so the CSS helpers can write var(--name, #fallback) for paints that follow a variable. */
let variableName: VariableName | undefined;

/** A paint as a CSS colour: var(--name, #hex) for an opaque solid paint bound to a known variable, else the plain colour. */
function colorCss(p: Paint): string {
  const plain = toRgba(paintColor(p), p.opacity);
  if (p.type === "SOLID" && p.variableId && p.opacity >= 1) {
    const name = variableName?.(p.variableId);
    if (name) return `var(${name}, ${plain})`;
  }
  return plain;
}

/** CSS background value of a paint (solid colour or a linear/radial gradient). */
export function paintCss(p: Paint): string {
  if (p.type === "SOLID") return colorCss(p);
  if (p.type === "IMAGE") {
    if (p.scaleMode === "TILE") {
      const k = typeof p.tileScale === "number" && Number.isFinite(p.tileScale) && p.tileScale > 0 ? Math.min(10, Math.max(0.01, p.tileScale)) : 1;
      const w = Math.round((p.imageWidth && p.imageWidth > 0 ? p.imageWidth : 256) * k);
      const h = Math.round((p.imageHeight && p.imageHeight > 0 ? p.imageHeight : 256) * k);
      return `url(image) 0 0 / ${w}px ${h}px repeat`;
    }
    if (p.scaleMode === "CROP") {
      // approximate: the picture fills the layer's width at the zoom, centred, then moved
      const zoom = typeof p.cropZoom === "number" && Number.isFinite(p.cropZoom) ? Math.min(10, Math.max(0.1, p.cropZoom)) : 1;
      const dx = typeof p.cropX === "number" && Number.isFinite(p.cropX) ? Math.round(p.cropX) : 0;
      const dy = typeof p.cropY === "number" && Number.isFinite(p.cropY) ? Math.round(p.cropY) : 0;
      return `url(image) calc(50% + ${dx}px) calc(50% + ${dy}px) / ${Math.round(zoom * 100)}% auto no-repeat`;
    }
    return `url(image) ${p.scaleMode === "STRETCH" ? "0 0 / 100% 100%" : `center / ${p.scaleMode === "FIT" ? "contain" : "cover"}`} no-repeat`;
  }
  const stops = [...p.stops]
    .sort((a, b) => a.position - b.position)
    .map((s) => `${toRgba(s.color, s.opacity * p.opacity)} ${Math.round(s.position * 100)}%`)
    .join(", ");
  const at = p.centerX !== undefined || p.centerY !== undefined ? ` at ${Math.round((p.centerX ?? 0.5) * 100)}% ${Math.round((p.centerY ?? 0.5) * 100)}%` : "";
  if (p.type === "GRADIENT_ANGULAR") return `conic-gradient(from ${Math.round((p.angle + 90) * 100) / 100}deg${at}, ${stops})`;
  if (p.type === "GRADIENT_DIAMOND") return `radial-gradient(closest-side${at}, ${stops})`; // CSS has no diamond gradient
  if (p.type === "GRADIENT_RADIAL") {
    return `radial-gradient(circle${at}, ${stops})`;
  }
  return `linear-gradient(${Math.round((p.angle + 90) * 100) / 100}deg, ${stops})`;
}

/** CSS `background` for fills stored bottom to top: CSS lists the top layer first, and a solid colour can only be the bottom layer. */
export function backgroundCss(fills: Paint[]): string {
  const top = shownPaints(fills).reverse();
  return top
    .map((p, i) => {
      const css = paintCss(p);
      return p.type === "SOLID" && i < top.length - 1 ? `linear-gradient(${css}, ${css})` : css;
    })
    .join(", ");
}

/** Number variables become var(--name, 8px) for the properties that map to one CSS declaration. */
const NUMBER_CSS: Record<string, string> = { width: "width", height: "height", cornerRadius: "border-radius", itemSpacing: "gap", fontSize: "font-size" };

function withNumberVariables(node: DesignNode, decls: Decl[]): Decl[] {
  const bindings = node.varBindings;
  if (!bindings || !variableName) return decls;
  const values = node as unknown as Record<string, unknown>;
  const sides = ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft"] as const;
  return decls.map(([prop, value]) => {
    if (prop === "padding" && sides.some((k) => bindings[k])) {
      // padding is one declaration of four sides; each side bound to a number variable becomes var(--name, 8px)
      const nums = sides.map((k) => (typeof values[k] === "number" ? (values[k] as number) : 0));
      if (value !== nums.map(px).join(" ")) return [prop, value];
      return [prop, sides.map((k, i) => { const name = bindings[k] ? variableName?.(bindings[k]!) : undefined; return name ? `var(${name}, ${px(nums[i]!)})` : px(nums[i]!); }).join(" ")];
    }
    const key = Object.keys(NUMBER_CSS).find((k) => NUMBER_CSS[k] === prop && bindings[k]);
    const name = key ? variableName?.(bindings[key]!) : undefined;
    // only when the declaration really is that one property (a border-radius from four separate corners is not)
    return key && name && typeof values[key] === "number" && value === px(values[key] as number) ? [prop, `var(${name}, ${value})`] : [prop, value];
  });
}

/** Computed style of one node as ordered CSS declarations. Children of a parent are placed absolutely. */
export function declarations(node: DesignNode, opts: { absolute?: boolean; hasChildren?: boolean; parentLayout?: "HORIZONTAL" | "VERTICAL" } = {}): Decl[] {
  return withNumberVariables(node, plainDeclarations(node, opts));
}

function plainDeclarations(node: DesignNode, opts: { absolute?: boolean; hasChildren?: boolean; parentLayout?: "HORIZONTAL" | "VERTICAL" }): Decl[] {
  const d: Decl[] = [];
  if (opts.absolute) d.push(["position", "absolute"], ["left", px(node.x)], ["top", px(node.y)]);
  else if (opts.hasChildren) d.push(["position", "relative"]);

  // A child of an auto layout frame that fills the container grows with flex instead of having a fixed size.
  const horizontal = opts.parentLayout === "HORIZONTAL";
  const inFlow = !!opts.parentLayout && node.layoutPositioning !== "ABSOLUTE";
  const fillWidth = inFlow && node.layoutSizingH === "FILL";
  const fillHeight = inFlow && node.layoutSizingV === "FILL";
  const growsMain = horizontal ? fillWidth : fillHeight;
  const stretches = horizontal ? fillHeight : fillWidth;
  if (!fillWidth) d.push(["width", px(node.width)]);
  if (!fillHeight) d.push(["height", px(node.height)]);
  if (growsMain) d.push(["flex", "1 1 0"]);
  if (stretches) d.push(["align-self", "stretch"]);
  const flips = `${node.flipX ? " scaleX(-1)" : ""}${node.flipY ? " scaleY(-1)" : ""}`;
  if (node.rotation || flips) d.push(["transform", `${node.rotation ? `rotate(${node.rotation}deg)` : ""}${flips}`.trim()]);
  if (node.opacity !== 1) d.push(["opacity", String(Math.round(node.opacity * 100) / 100)]);
  const blendMode = cssBlendMode(node.blendMode);
  if (blendMode) d.push(["mix-blend-mode", blendMode]);
  else if (isolatesBlend(node)) d.push(["isolation", "isolate"]);

  const fx = (node.effects ?? []).filter((e) => e.visible);
  const shadows = fx.flatMap((e) => ("radius" in e || e.type === "NOISE" || e.type === "TEXTURE" ? [] : [`${e.type === "INNER_SHADOW" ? "inset " : ""}${px(e.x)} ${px(e.y)} ${px(e.blur)}${e.spread ? ` ${px(e.spread)}` : ""} ${toRgba(e.color, e.opacity)}`]));
  const blur = fx.find((e) => e.type === "LAYER_BLUR");
  const backdrop = fx.find((e) => e.type === "BACKGROUND_BLUR" || e.type === "GLASS");
  const effectDecls = (): void => {
    if (shadows.length) d.push(["box-shadow", shadows.join(", ")]);
    if (blur && blur.type === "LAYER_BLUR") d.push(["filter", `blur(${px(blur.radius)})`]);
    if (backdrop && (backdrop.type === "BACKGROUND_BLUR" || backdrop.type === "GLASS")) d.push(["backdrop-filter", `blur(${px(backdrop.radius)})`]);
  };

  if (node.type === "TEXT") {
    const fill = shownPaints(node.fills)[0];
    if (fill) d.push(["color", colorCss(fill)]);
    // gradient text: the gradient is the background, clipped to the letters
    if (fill && fill.type !== "SOLID" && fill.type !== "IMAGE") d.push(["background", paintCss(fill)], ["-webkit-background-clip", "text"], ["background-clip", "text"], ["-webkit-text-fill-color", "transparent"]);
    d.push(["font-family", node.fontFamily], ["font-size", px(node.fontSize)], ["font-weight", String(node.fontWeight)]);
    d.push(["line-height", node.lineHeight === "AUTO" ? "normal" : px(node.lineHeight)]);
    if (node.letterSpacing) d.push(["letter-spacing", px(node.letterSpacing)]);
    if (node.italic) d.push(["font-style", "italic"]);
    // an outline on the letters: centred is a plain text stroke, outside is a double-width one painted behind the fill
    const outline = shownPaints(node.strokes)[0];
    if (outline && outline.type !== "IMAGE" && (node.strokeWidth ?? 1) > 0) {
      const w = node.strokeWidth ?? 1;
      const outside = node.strokeAlign === "OUTSIDE";
      d.push(["-webkit-text-stroke", `${px(outside ? w * 2 : w)} ${toRgba(paintColor(outline), outline.opacity)}`]);
      if (outside) d.push(["paint-order", "stroke fill"]);
    }
    const decoStyle = node.textDecorationStyle === "DOTTED" ? " dotted" : node.textDecorationStyle === "WAVY" ? " wavy" : "";
    if (node.textDecoration === "UNDERLINE") d.push(["text-decoration", `underline${decoStyle}`]);
    else if (node.textDecoration === "STRIKETHROUGH") d.push(["text-decoration", `line-through${decoStyle}`]);
    if (node.textCase === "SMALL_CAPS") d.push(["font-variant", "small-caps"]);
    if (node.textCase === "UPPER") d.push(["text-transform", "uppercase"]);
    else if (node.textCase === "LOWER") d.push(["text-transform", "lowercase"]);
    else if (node.textCase === "TITLE") d.push(["text-transform", "capitalize"]);
    if (node.textVerticalAlign === "CENTER" || node.textVerticalAlign === "BOTTOM") {
      d.push(["display", "flex"], ["align-items", node.textVerticalAlign === "CENTER" ? "center" : "flex-end"]);
    }
    d.push(["text-align", node.textAlign === "JUSTIFIED" ? "justify" : node.textAlign.toLowerCase()]);
    if (node.textDirection === "RTL") d.push(["direction", "rtl"]);
    if (node.paragraphIndent) d.push(["text-indent", px(node.paragraphIndent)]);
    if (node.maxLines && node.maxLines > 0) d.push(["display", "-webkit-box"], ["-webkit-line-clamp", String(node.maxLines)], ["-webkit-box-orient", "vertical"], ["overflow", "hidden"]);
    if (node.textList === "BULLET" || node.textList === "NUMBER") d.push(["margin", "0"], ["padding-left", "1.25em"]);
    if ((node.characters.includes("\n") && !(node.textList === "BULLET" || node.textList === "NUMBER")) || (node.textAutoResize ?? "WIDTH_AND_HEIGHT") !== "WIDTH_AND_HEIGHT") d.push(["white-space", "pre-wrap"]);
    effectDecls();
    return d;
  }

  if ("fills" in node && shownPaints(node.fills).length) d.push(["background", backgroundCss(node.fills ?? [])]);
  if (node.type === "ELLIPSE") d.push(["border-radius", "50%"]);
  else if ("cornerRadii" in node && node.cornerRadii?.length === 4 && node.cornerRadii.some((r) => r > 0)) d.push(["border-radius", node.cornerRadii.map(px).join(" ")]);
  else if ("cornerRadius" in node && node.cornerRadius > 0) d.push(["border-radius", px(node.cornerRadius)]);
  const stroke0 = "strokes" in node ? shownPaints(node.strokes)[0] : undefined;
  if ("strokes" in node && stroke0 && node.strokeWidth !== undefined) {
    const color = colorCss(stroke0);
    const align = "strokeAlign" in node ? node.strokeAlign : undefined;
    if (align === "OUTSIDE") {
      // an outside stroke sits beyond the box: an outline (it follows the corner radius in current browsers)
      d.push(["outline", `${px(node.strokeWidth)} solid ${color}`]);
    } else if (align === "CENTER") {
      // a centred stroke is half inside (border) and half outside (outline)
      d.push(["box-sizing", "border-box"], ["border", `${px(node.strokeWidth / 2)} solid ${color}`], ["outline", `${px(node.strokeWidth / 2)} solid ${color}`]);
    } else {
      d.push(["box-sizing", "border-box"], ["border", `${px(node.strokeWidth)} solid ${color}`]);
      // a gradient stroke: transparent border, the fill clipped to the padding box and the gradient to the border box
      const st = stroke0;
      if (st.type === "GRADIENT_LINEAR" || st.type === "GRADIENT_RADIAL") {
        const own = d.findIndex(([k]) => k === "background");
        const fillCss = own >= 0 ? d[own]![1] : "linear-gradient(transparent, transparent)";
        const combined = `${fillCss} padding-box, ${paintCss(st)} border-box`;
        if (own >= 0) d[own] = ["background", combined];
        else d.push(["background", combined]);
        d[d.findIndex(([k]) => k === "border")] = ["border", `${px(node.strokeWidth)} solid transparent`];
      }
      if ("strokeSides" in node && node.strokeSides?.length === 4) d.push(["border-width", node.strokeSides.map(px).join(" ")]);
      if (node.strokeDash?.some((v) => v > 0)) d.push(["border-style", (node.strokeDash[0] ?? 0) <= node.strokeWidth ? "dotted" : "dashed"]);
    }
    if (align && align !== "INSIDE" && node.strokeDash?.some((v) => v > 0)) {
      const style = (node.strokeDash[0] ?? 0) <= node.strokeWidth ? "dotted" : "dashed";
      for (const [i, [k, v]] of d.entries()) if (k === "outline" || k === "border") d[i] = [k, v.replace(" solid ", ` ${style} `)];
    }
  }
  if (node.type === "FRAME" && node.clipsContent) d.push(["overflow", "hidden"]);
  if (node.type === "FRAME" && (node.layoutMode === "HORIZONTAL" || node.layoutMode === "VERTICAL")) {
    // Auto layout is a flex container; its children are in the flow instead of absolutely positioned.
    const justify = { MIN: "flex-start", CENTER: "center", MAX: "flex-end", SPACE_BETWEEN: "space-between" } as const;
    const gridCols = node.layoutMode === "HORIZONTAL" && node.layoutWrap ? Math.floor(node.gridColumns ?? 0) : 0;
    if (gridCols >= 1) {
      // Grid flow: a fixed number of columns, each as wide as its widest child
      const place = { MIN: "start", CENTER: "center", MAX: "end", SPACE_BETWEEN: "start" } as const;
      d.push(["display", "grid"], ["grid-template-columns", `repeat(${gridCols}, max-content)`], ["gap", `${px(node.counterSpacing ?? node.itemSpacing ?? 0)} ${px(node.itemSpacing ?? 0)}`]);
      const gridPad = [node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft].map((v) => v ?? 0);
      if (gridPad.some((v) => v > 0)) d.push(["padding", gridPad.map(px).join(" ")]);
      d.push(["justify-items", place[node.primaryAxisAlign ?? "MIN"]], ["align-items", node.counterAxisAlign === "BASELINE" ? "baseline" : place[node.counterAxisAlign ?? "MIN"]]);
      effectDecls();
      return d;
    }
    d.push(["display", "flex"], ["flex-direction", node.layoutMode === "HORIZONTAL" ? "row" : "column"]);
    if (node.layoutWrap) {
      // wrapped lines are spaced by the line gap: row-gap / column-gap swap with the direction
      const along = px(node.itemSpacing ?? 0);
      const between = px(node.counterSpacing ?? node.itemSpacing ?? 0);
      d.push(["flex-wrap", "wrap"], ["gap", node.layoutMode === "HORIZONTAL" ? `${between} ${along}` : `${along} ${between}`]);
    } else if (node.itemSpacing) d.push(["gap", px(node.itemSpacing)]);
    const pad = [node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft].map((v) => v ?? 0);
    if (pad.some((v) => v > 0)) d.push(["padding", pad.map(px).join(" ")]);
    d.push(["justify-content", justify[node.primaryAxisAlign ?? "MIN"]], ["align-items", node.counterAxisAlign === "BASELINE" ? "baseline" : justify[node.counterAxisAlign ?? "MIN"]]);
  }
  effectDecls();
  return d;
}

const tw = (s: string) => s.replace(/\s+/g, "_");

/** Map one declaration to a Tailwind utility (arbitrary values where there is no preset). */
export function tailwindClass([prop, value]: Decl): string {
  switch (prop) {
    case "position":
      return value;
    case "left":
    case "top":
    case "width":
    case "height":
      return `${{ left: "left", top: "top", width: "w", height: "h" }[prop]}-[${value}]`;
    case "transform":
      return `rotate-[${value.slice(7, -1)}]`;
    case "opacity":
      return `opacity-[${value}]`;
    case "background":
      return `bg-[${tw(value)}]`;
    case "border-radius":
      return value === "50%" ? "rounded-full" : `rounded-[${tw(value)}]`;
    case "box-sizing":
      return "box-border";
    case "border": {
      const [w, , ...color] = value.split(" ");
      return `border-[${w}] border-solid border-[${tw(color.join(" "))}]`;
    }
    case "outline": {
      const [w, style, ...color] = value.split(" ");
      return `outline outline-[${w}] ${style === "solid" ? "outline-solid" : style === "dotted" ? "outline-dotted" : "outline-dashed"} outline-[${tw(color.join(" "))}]`;
    }
    case "overflow":
      return "overflow-hidden";
    case "color":
      return `text-[${tw(value)}]`;
    case "font-family":
      return `font-['${value.split(",")[0]!.trim().replace(/['"]/g, "").replace(/\s+/g, "_")}']`;
    case "font-size":
      return `text-[${value}]`;
    case "font-weight":
      return `font-[${value}]`;
    case "line-height":
      return value === "normal" ? "leading-normal" : `leading-[${value}]`;
    case "letter-spacing":
      return `tracking-[${value}]`;
    case "text-align":
      return `text-${value}`;
    default:
      return `[${prop}:${tw(value)}]`;
  }
}

const slug = (name: string) => {
  const full = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  // a long text layer would make a class name as long as the text: keep a few words
  const short = full.length > 32 ? (full.slice(0, 32).replace(/-[^-]*$/, "") || full.slice(0, 32)) : full;
  return short || "node";
};
const pascal = (name: string) => {
  const id = name.replace(/[^a-zA-Z0-9]+/g, " ").trim().split(" ").filter(Boolean).map((w) => w[0]!.toUpperCase() + w.slice(1)).join("") || "Component";
  // a component name cannot start with a digit
  return /^[0-9]/.test(id) ? `C${id}` : id;
};
const camel = (prop: string) => prop.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escJsx = (s: string) => escHtml(s).replace(/[{}]/g, (c) => (c === "{" ? "&#123;" : "&#125;"));

interface Walked {
  node: DesignNode;
  cls: string;
  decls: Decl[];
  kids: Walked[];
}

function walk(node: DesignNode, children: ChildrenOf, absolute: boolean, used: Map<string, number>, parentLayout?: "HORIZONTAL" | "VERTICAL"): Walked {
  const kids = children(node.id).filter((c) => c.visible);
  const base = slug(node.type === "TEXT" ? node.characters : node.name);
  const n = (used.get(base) ?? 0) + 1;
  used.set(base, n);
  return {
    node,
    cls: n === 1 ? base : `${base}-${n}`,
    decls: declarations(node, { absolute, hasChildren: kids.length > 0, parentLayout }),
    kids: kids.map((k) => walk(k, children, k.layoutPositioning === "ABSOLUTE" || !(node.type === "FRAME" && (node.layoutMode === "HORIZONTAL" || node.layoutMode === "VERTICAL")), used, node.type === "FRAME" && (node.layoutMode === "HORIZONTAL" || node.layoutMode === "VERTICAL") ? node.layoutMode : undefined)),
  };
}

function css(w: Walked): string {
  const rule = `.${w.cls} {\n${w.decls.map(([p, v]) => `  ${p}: ${v};`).join("\n")}\n}`;
  return [rule, ...w.kids.map(css)].join("\n\n");
}

/** The tag of a text layer: a paragraph, or a list when it has bullets or numbers. */
const textTag = (n: DesignNode): "p" | "ul" | "ol" => (n.type === "TEXT" && n.textList === "BULLET" ? "ul" : n.type === "TEXT" && n.textList === "NUMBER" ? "ol" : "p");
const listItems = (n: DesignNode, esc: (s: string) => string, pad: string): string =>
  n.type === "TEXT" ? n.characters.split("\n").map((line) => `${pad}<li>${esc(line)}</li>`).join("\n") : "";

function html(w: Walked, depth: number, classOf: (w: Walked) => string): string {
  const pad = "  ".repeat(depth);
  const tag = w.node.type === "TEXT" ? textTag(w.node) : "div";
  const open = `${pad}<${tag} class="${classOf(w)}">`;
  if (w.node.type === "TEXT" && tag !== "p") return `${open}\n${listItems(w.node, escHtml, pad + "  ")}\n${pad}</${tag}>`;
  if (w.node.type === "TEXT") return `${open}${escHtml(w.node.characters)}</${tag}>`;
  if (!w.kids.length) return `${open}</${tag}>`;
  return `${open}\n${w.kids.map((k) => html(k, depth + 1, classOf)).join("\n")}\n${pad}</${tag}>`;
}

function jsx(w: Walked, depth: number): string {
  const pad = "  ".repeat(depth);
  const tag = w.node.type === "TEXT" ? textTag(w.node) : "div";
  const style = w.decls.map(([p, v]) => `${camel(p)}: ${JSON.stringify(v)}`).join(", ");
  const open = `${pad}<${tag} style={{ ${style} }}>`;
  if (w.node.type === "TEXT" && tag !== "p") return `${open}\n${listItems(w.node, escJsx, pad + "  ")}\n${pad}</${tag}>`;
  if (w.node.type === "TEXT") return `${open}${escJsx(w.node.characters)}</${tag}>`;
  if (!w.kids.length) return `${pad}<${tag} style={{ ${style} }} />`;
  return `${open}\n${w.kids.map((k) => jsx(k, depth + 1)).join("\n")}\n${pad}</${tag}>`;
}

/** Generate code for a node and its visible descendants in the requested language. */
export function generateCode(node: DesignNode, children: ChildrenOf, language: Language, opts: { variableName?: VariableName } = {}): string {
  // CSS, HTML, Vue and React name the variables a fill, stroke or text colour follows; the Tailwind classes keep plain colours
  variableName = language === "tailwind" ? undefined : opts.variableName;
  try {
    return generate(node, children, language);
  } finally {
    variableName = undefined;
  }
}

function generate(node: DesignNode, children: ChildrenOf, language: Language): string {
  if (language === "swiftui") return generateSwiftUI(node, children);
  if (language === "compose") return generateCompose(node, children);
  if (language === "uikit") return generateUIKit(node, children);
  if (language === "androidxml") return generateAndroidXml(node, children);
  if (language === "flutter") return generateFlutter(node, children);
  const root = walk(node, children, false, new Map());
  switch (language) {
    case "css":
      return css(root);
    case "html":
      return `${html(root, 0, (w) => w.cls)}\n\n<style>\n${css(root)}\n</style>`;
    case "vue":
      // a single-file component: the markup indented inside <template>, the rules in a scoped style block
      return `<template>\n${html(root, 1, (w) => w.cls)}\n</template>\n\n<style scoped>\n${css(root)}\n</style>`;
    case "tailwind":
      return html(root, 0, (w) => w.decls.map(tailwindClass).join(" "));
    case "react":
      return `export function ${pascal(node.name)}() {\n  return (\n${jsx(root, 2)}\n  );\n}`;
    default:
      return "";
  }
}
