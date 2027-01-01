import { describe, expect, it } from "vitest";
import { DesignDoc } from "@farsha/design-core";
import { exportSvg } from "./svg-export";
import { backgroundBlurOf, effectsFilter, shapeMarkup } from "./appearance";
import { applyTextList, fontFeatureSettings, layoutText, textFontStyle, textPlacement } from "./text";

const solid = (color: string, opacity = 1) => [{ type: "SOLID" as const, color, opacity }];

function setup() {
  const doc = new DesignDoc();
  const page = doc.pages()[0]!.id;
  const frame = doc.createNode("FRAME", { parentId: page, props: { name: "Card", x: 100, y: 50, width: 200, height: 120, fills: solid("#ffffff") } });
  const rect = doc.createNode("RECTANGLE", {
    parentId: frame,
    props: { name: "Btn", x: 10, y: 20, width: 80, height: 40, cornerRadius: 8, fills: solid("#0d99ff"), strokes: solid("#000000"), strokeWidth: 2 },
  });
  const text = doc.createNode("TEXT", { parentId: frame, props: { name: "T", characters: 'Tom & "Jerry" <3', x: 5, y: 80, width: 100, fontSize: 16, fontWeight: 600, fills: solid("#111111") } });
  return { doc, page, frame, rect, text };
}

describe("exportSvg", () => {
  it("crops to the layer and sizes the svg to it", () => {
    const { doc, frame } = setup();
    const out = exportSvg(doc, [frame])!;
    expect(out.width).toBe(200);
    expect(out.height).toBe(120);
    expect(out.svg).toContain('width="200"');
    expect(out.svg).toContain('viewBox="0 0 200 120"');
    expect(out.svg).toContain('xmlns="http://www.w3.org/2000/svg"');
  });

  it("draws fill, stroke and radius", () => {
    const { doc, rect } = setup();
    const out = exportSvg(doc, [rect])!;
    expect(out.svg).toContain('fill="#0d99ff"');
    expect(out.svg).toContain('stroke="#000000"');
    expect(out.svg).toContain('stroke-width="4"'); // inside stroke: double width, clipped to the shape
    expect(out.svg).toContain('clip-path="url(#sc-');
    expect(out.svg).toContain('rx="8"');
    expect(out.width).toBe(80);
  });

  it("draws centre and outside strokes", () => {
    const { doc, rect } = setup();
    doc.setStyle(rect, { strokeAlign: "CENTER" });
    expect(exportSvg(doc, [rect])!.svg).toContain('stroke-width="2"');
    doc.setStyle(rect, { strokeAlign: "OUTSIDE" });
    const { svg } = exportSvg(doc, [rect])!;
    expect(svg).toContain("<mask");
    expect(svg).toContain('stroke-width="4"');
  });

  it("isolates a frame set to Normal and leaves Pass through alone", () => {
    const { doc, rect } = setup();
    const frame = doc.createNode("FRAME", { parentId: doc.getNode(rect)!.parentId!, props: { name: "F", x: 0, y: 0, width: 50, height: 50 } });
    doc.setStyle(frame, { blendMode: "NORMAL" });
    expect(exportSvg(doc, [frame])!.svg).toContain("isolation:isolate");
    doc.setStyle(frame, { blendMode: "PASS_THROUGH" });
    expect(exportSvg(doc, [frame])!.svg).not.toContain("isolation");
    doc.setStyle(rect, { blendMode: "NORMAL" });
    expect(exportSvg(doc, [rect])!.svg).not.toContain("isolation");
  });

  it("leaves out the layers it is told to exclude", () => {
    const { doc, rect } = setup();
    const frame = doc.createNode("FRAME", { parentId: doc.getNode(rect)!.parentId!, props: { name: "F", x: 0, y: 0, width: 80, height: 80 } });
    const inside = doc.createNode("RECTANGLE", { parentId: frame, props: { name: "Bar", x: 0, y: 0, width: 80, height: 20, fills: [{ type: "SOLID", color: "#ff0000", opacity: 1 }] } });
    expect(exportSvg(doc, [frame])!.svg).toContain("#ff0000");
    expect(exportSvg(doc, [frame], { exclude: new Set([inside]) })!.svg).not.toContain("#ff0000");
    expect(exportSvg(doc, [frame])!.svg).toContain("#ff0000"); // the next export is not affected
  });

  it("exports blend modes and ignores unknown ones", () => {
    const { doc, rect } = setup();
    doc.setStyle(rect, { blendMode: "SOFT_LIGHT" });
    expect(exportSvg(doc, [rect])!.svg).toContain('style="mix-blend-mode:soft-light"');
    doc.setStyle(rect, { blendMode: "x;color:red" as never });
    expect(exportSvg(doc, [rect])!.svg).not.toContain("mix-blend-mode");
  });

  it("draws image fills as patterns with data urls and refuses other asset types", () => {
    const { doc, rect } = setup();
    const png = doc.addAsset("image/png", Uint8Array.from([137, 80, 78, 71]));
    doc.setStyle(rect, { fills: [{ type: "IMAGE", assetId: png, scaleMode: "FIT", opacity: 1 }] });
    const { svg } = exportSvg(doc, [rect])!;
    expect(svg).toContain("<pattern");
    expect(svg).toContain('href="data:image/png;base64,');
    expect(svg).toContain('preserveAspectRatio="xMidYMid meet"');
    const evil = doc.addAsset("text/html", Uint8Array.from([60, 98, 62]));
    doc.setStyle(rect, { fills: [{ type: "IMAGE", assetId: evil, scaleMode: "FILL", opacity: 1 }] });
    const bad = exportSvg(doc, [rect])!.svg;
    expect(bad).not.toContain("data:text/html");
    expect(bad).toContain('fill="#e5e5e5"');
  });

  it("draws independent corner radii as a path and clamps them", () => {
    const { doc, rect } = setup(); // 80 x 40
    doc.setStyle(rect, { cornerRadii: [4, 0, 8, 100] });
    const { svg } = exportSvg(doc, [rect])!;
    expect(svg).toContain("<path d=\"M4 0H80A0 0 0 0 1 80 0V32A8 8 0 0 1 72 40H20A20 20 0 0 1 0 20V4A4 4 0 0 1 4 0Z\"");
    doc.setStyle(rect, { cornerRadii: [6, 6, 6, 6] });
    expect(exportSvg(doc, [rect])!.svg).toContain('rx="6"');
  });

  it("draws linear and radial gradient fills", () => {
    const { doc, rect } = setup();
    const stops = [
      { position: 1, color: "#0000ff", opacity: 1 },
      { position: 0, color: "#ff0000", opacity: 0.5 },
    ];
    doc.setStyle(rect, { fills: [{ type: "GRADIENT_LINEAR", angle: 90, opacity: 1, stops }] });
    const { svg } = exportSvg(doc, [rect])!;
    expect(svg).toContain("<linearGradient");
    expect(svg).toContain('x1="0.5" y1="0" x2="0.5" y2="1"');
    expect(svg).toMatch(/fill="url\(#gf-/);
    expect(svg.indexOf('stop-color="#ff0000"')).toBeLessThan(svg.indexOf('stop-color="#0000ff"')); // sorted by position
    doc.setStyle(rect, { fills: [{ type: "GRADIENT_RADIAL", angle: 0, opacity: 1, stops: [{ position: 0, color: "x\" onload=\"y", opacity: 1 }, stops[0]!] }] });
    const radial = exportSvg(doc, [rect])!.svg;
    expect(radial).toContain("<radialGradient");
    expect(radial).not.toContain("onload");
  });

  it("adds a filter for shadows and blur and ignores hidden or malformed effects", () => {
    const { doc, rect } = setup();
    doc.setStyle(rect, {
      effects: [
        { type: "DROP_SHADOW", x: 0, y: 4, blur: 8, color: "#000000", opacity: 0.25, visible: true },
        { type: "INNER_SHADOW", x: 1, y: 2, blur: 4, color: "red\" onload=\"x", opacity: 1, visible: true },
        { type: "LAYER_BLUR", radius: 10, visible: false },
      ],
    });
    const { svg } = exportSvg(doc, [rect])!;
    expect(svg).toContain("<filter");
    expect(svg).toContain('filter="url(#fx-');
    expect(svg).toContain('dy="4"');
    expect(svg).toContain('stdDeviation="4"');
    expect(svg).not.toContain("onload");
    expect(svg).not.toContain('stdDeviation="5"'); // hidden blur is skipped
  });

  it("escapes text and keeps typography", () => {
    const { doc, text } = setup();
    const { svg } = exportSvg(doc, [text])!;
    expect(svg).toContain("Tom &amp; &quot;Jerry&quot; &lt;3");
    expect(svg).toContain('font-size="16"');
    expect(svg).toContain('font-weight="600"');
  });

  it("exports letter spacing, centred baseline for a fixed line height and alignment", () => {
    const { doc, text } = setup();
    doc.setText(text, { letterSpacing: 2, lineHeight: 40, textAlign: "CENTER" });
    const { svg } = exportSvg(doc, [text])!;
    expect(svg).toContain('letter-spacing="2"');
    expect(svg).toContain('text-anchor="middle"');
    expect(svg).toContain('y="26.4"'); // 16 + (40 - 19.2) / 2
    doc.setText(text, { letterSpacing: 0, lineHeight: "AUTO" });
    const auto = exportSvg(doc, [text])!.svg;
    expect(auto).not.toContain("letter-spacing");
    expect(auto).toContain('y="16"');
  });

  it("exports multi-line and wrapped text as one tspan per line", () => {
    const { doc, text } = setup();
    doc.setText(text, { characters: "one\ntwo", lineHeight: 20 });
    const hard = exportSvg(doc, [text])!.svg;
    expect(hard.match(/<tspan/g)).toHaveLength(2);
    expect(hard).toContain('dy="20"');
    doc.setText(text, { characters: "aaaa bbbb cccc dddd", textAutoResize: "HEIGHT", fontSize: 10, lineHeight: "AUTO" });
    doc.resizeNode(text, { width: 60 }); // ~10 chars per line with the estimate
    expect(exportSvg(doc, [text], { measure: (s) => s.length * 5.6 })!.svg.match(/<tspan/g)).toHaveLength(2);
  });

  it("clips frame content and nests children once", () => {
    const { doc, frame, rect } = setup();
    const { svg } = exportSvg(doc, [frame, rect])!; // rect is inside frame: drawn once
    expect(svg).toContain("<clipPath");
    expect(svg.match(/fill="#0d99ff"/g)).toHaveLength(1);
  });

  it("unions several layers and skips hidden ones", () => {
    const { doc, rect, text } = setup();
    const both = exportSvg(doc, [rect, text])!;
    expect(both.width).toBeGreaterThan(80);
    doc.setStyle(text, { visible: false });
    const onlyRect = exportSvg(doc, [rect, text])!;
    expect(onlyRect.width).toBe(80);
    expect(onlyRect.svg).not.toContain("Jerry");
  });

  it("embeds image layers as data urls and refuses other asset types", () => {
    const { doc, frame } = setup();
    const png = doc.addAsset("image/png", Uint8Array.from([137, 80, 78, 71]));
    const img = doc.createNode("IMAGE", { parentId: frame, props: { name: "Pic", x: 0, y: 0, width: 40, height: 30, cornerRadius: 4, assetId: png } });
    const { svg } = exportSvg(doc, [img])!;
    expect(svg).toContain(`href="data:image/png;base64,${btoa(String.fromCharCode(137, 80, 78, 71))}"`);
    expect(svg).toContain('rx="4"');

    const evil = doc.addAsset("text/html", Uint8Array.from([60, 98, 62]));
    const bad = doc.createNode("IMAGE", { parentId: frame, props: { name: "Bad", width: 10, height: 10, assetId: evil } });
    expect(exportSvg(doc, [bad])!.svg).not.toContain("data:text/html");
    expect(exportSvg(doc, [bad])!.svg).toContain("#e5e5e5");
  });

  it("returns null when nothing can be exported", () => {
    const { doc, page } = setup();
    expect(exportSvg(doc, [])).toBeNull();
    expect(exportSvg(doc, [page])).toBeNull();
  });
});

describe("multiple fills", () => {
  it("draws every fill, bottom first", () => {
    const doc = new DesignDoc();
    const page = doc.pages()[0]!.id;
    const id = doc.createNode("RECTANGLE", { parentId: page, props: { fills: [...solid("#ff0000"), ...solid("#0000ff", 0.5)] } });
    const svg = exportSvg(doc, [id])?.svg ?? "";
    expect(svg.indexOf('fill="#ff0000"')).toBeGreaterThan(-1);
    expect(svg.indexOf('fill="#0000ff"')).toBeGreaterThan(svg.indexOf('fill="#ff0000"'));
  });
});

describe("masks", () => {
  it("does not draw the mask layer and clips the layers above it", () => {
    const doc = new DesignDoc();
    const page = doc.pages()[0]!.id;
    const frame = doc.createNode("FRAME", { parentId: page, props: { width: 100, height: 100 } });
    const mask = doc.createNode("ELLIPSE", { parentId: frame, props: { width: 50, height: 50, fills: solid("#ff0000"), isMask: true } });
    doc.createNode("RECTANGLE", { parentId: frame, props: { width: 100, height: 100, fills: solid("#00ff00") } });
    const svg = exportSvg(doc, [frame])?.svg ?? "";
    expect(svg).toContain(`<mask id="mask-${mask}"`);
    expect(svg).toContain(`mask="url(#mask-${mask})"`);
    expect(svg).not.toContain("#ff0000");
    expect(svg).toContain("#00ff00");
  });

  it("leaves layers below the mask alone", () => {
    const doc = new DesignDoc();
    const page = doc.pages()[0]!.id;
    const frame = doc.createNode("FRAME", { parentId: page, props: { width: 100, height: 100 } });
    doc.createNode("RECTANGLE", { parentId: frame, props: { fills: solid("#0000ff") } });
    doc.createNode("ELLIPSE", { parentId: frame, props: { isMask: true } });
    const svg = exportSvg(doc, [frame])?.svg ?? "";
    const maskAt = svg.indexOf("<mask");
    expect(svg.indexOf("#0000ff")).toBeLessThan(maskAt);
  });
});

describe("multiple strokes", () => {
  it("draws every stroke, bottom first, sharing one clip for inside strokes", () => {
    const doc = new DesignDoc();
    const page = doc.pages()[0]!.id;
    const id = doc.createNode("RECTANGLE", { parentId: page, props: { fills: [], strokes: [...solid("#ff0000"), ...solid("#0000ff")], strokeWidth: 4, strokeAlign: "INSIDE" } });
    const svg = exportSvg(doc, [id])?.svg ?? "";
    expect(svg.match(/<clipPath/g)).toHaveLength(1);
    expect(svg.match(/stroke="#/g)).toHaveLength(2);
    expect(svg.indexOf('stroke="#ff0000"')).toBeLessThan(svg.indexOf('stroke="#0000ff"'));
  });

  it("still draws a single centered stroke", () => {
    const doc = new DesignDoc();
    const id = doc.createNode("RECTANGLE", { parentId: doc.pages()[0]!.id, props: { fills: [], strokes: solid("#00ff00"), strokeWidth: 2, strokeAlign: "CENTER" } });
    const svg = exportSvg(doc, [id])?.svg ?? "";
    expect(svg).toContain('stroke="#00ff00"');
    expect(svg).toContain('stroke-width="2"');
  });
});

describe("advanced strokes", () => {
  const rect = (props: Record<string, unknown>) => {
    const doc = new DesignDoc();
    const id = doc.createNode("RECTANGLE", { parentId: doc.pages()[0]!.id, props: { fills: [], strokes: solid("#123456"), strokeWidth: 2, strokeAlign: "CENTER", ...props } });
    return exportSvg(doc, [id])?.svg ?? "";
  };

  it("draws dashes, caps and joins", () => {
    const svg = rect({ strokeDash: [6, 3], strokeCap: "ROUND", strokeJoin: "BEVEL" });
    expect(svg).toContain('stroke-dasharray="6 3"');
    expect(svg).toContain('stroke-linecap="round"');
    expect(svg).toContain('stroke-linejoin="bevel"');
  });

  it("turns a miter angle into a miter limit", () => {
    expect(rect({ strokeMiterAngle: 60 })).toContain('stroke-miterlimit="2"');
    expect(rect({ strokeMiterAngle: 28.96 })).not.toContain("miterlimit");
    expect(rect({ strokeMiterAngle: 60, strokeJoin: "BEVEL" })).not.toContain("miterlimit");
  });

  it("blends a fill with the one below it", () => {
    const doc = new DesignDoc();
    const id = doc.createNode("RECTANGLE", { parentId: doc.pages()[0]!.id, props: { fills: [{ type: "SOLID", color: "#ff0000", opacity: 1 }, { type: "SOLID", color: "#0000ff", opacity: 1, blendMode: "MULTIPLY" }] } as never });
    const svg = exportSvg(doc, [id])?.svg ?? "";
    expect(svg.match(/mix-blend-mode:multiply/g)).toHaveLength(1);
  });

  it("exports a frame's contents only", () => {
    const doc = new DesignDoc();
    const frame = doc.createNode("FRAME", { parentId: doc.pages()[0]!.id, props: { width: 100, height: 100, fills: [{ type: "SOLID", color: "#123456", opacity: 1 }] } as never });
    doc.createNode("RECTANGLE", { parentId: frame, props: { width: 10, height: 10, fills: [{ type: "SOLID", color: "#abcdef", opacity: 1 }] } as never });
    expect(exportSvg(doc, [frame])?.svg).toContain("#123456");
    const only = exportSvg(doc, [frame], { contentsOnly: true })?.svg ?? "";
    expect(only).not.toContain("#123456");
    expect(only).toContain("#abcdef");
  });


  it("applies image adjustments through a filter on the picture", () => {
    const doc = new DesignDoc();
    const assetId = doc.addAsset("image/png", new Uint8Array([1, 2, 3]));
    const id = doc.createNode("RECTANGLE", { parentId: doc.pages()[0]!.id, props: { width: 40, height: 40, fills: [{ type: "IMAGE", assetId, scaleMode: "FILL", opacity: 1, adjustments: { contrast: 100, saturation: -100 } }] } as never });
    const svg = exportSvg(doc, [id])?.svg ?? "";
    expect(svg).toContain("<filter");
    expect(svg).toContain('slope="2"');
    expect(svg).toContain('values="0"');
    const plain = doc.createNode("RECTANGLE", { parentId: doc.pages()[0]!.id, props: { width: 40, height: 40, fills: [{ type: "IMAGE", assetId, scaleMode: "FILL", opacity: 1 }] } as never });
    expect(exportSvg(doc, [plain])?.svg ?? "").not.toContain("<filter");
  });


  it("warms and tints an image through per-channel slopes", () => {
    const doc = new DesignDoc();
    const assetId = doc.addAsset("image/png", new Uint8Array([1, 2, 3]));
    const id = doc.createNode("RECTANGLE", { parentId: doc.pages()[0]!.id, props: { width: 40, height: 40, fills: [{ type: "IMAGE", assetId, scaleMode: "FILL", opacity: 1, adjustments: { temperature: 100, tint: -100 } }] } as never });
    const svg = exportSvg(doc, [id])?.svg ?? "";
    expect(svg).toContain('<feFuncR type="linear" slope="1.3"');
    expect(svg).toContain('<feFuncG type="linear" slope="1.3"');
    expect(svg).toContain('<feFuncB type="linear" slope="0.7"');
  });

  it("lifts shadows and darkens highlights with a tone curve table", () => {
    const doc = new DesignDoc();
    const assetId = doc.addAsset("image/png", new Uint8Array([1, 2, 3]));
    const id = doc.createNode("RECTANGLE", { parentId: doc.pages()[0]!.id, props: { width: 40, height: 40, fills: [{ type: "IMAGE", assetId, scaleMode: "FILL", opacity: 1, adjustments: { shadows: 100, highlights: -100 } }] } as never });
    const svg = exportSvg(doc, [id])?.svg ?? "";
    expect(svg).toContain('type="table" tableValues="0.25 0.38 0.5 0.63 0.75"');
  });

  it("cuts the layer out of a drop shadow when it is not shown behind transparent areas", () => {
    const doc = new DesignDoc();
    const make = (showBehind?: boolean) => doc.createNode("RECTANGLE", { parentId: doc.pages()[0]!.id, props: { width: 40, height: 40, effects: [{ type: "DROP_SHADOW", x: 2, y: 2, blur: 4, color: "#000000", opacity: 0.5, visible: true, ...(showBehind === undefined ? {} : { showBehind }) }] } as never });
    expect(exportSvg(doc, [make()])?.svg ?? "").not.toContain('operator="out"');
    expect(exportSvg(doc, [make(true)])?.svg ?? "").not.toContain('operator="out"');
    const svg = exportSvg(doc, [make(false)])?.svg ?? "";
    expect(svg).toContain('<feComposite in="k0" in2="SourceAlpha" operator="out" result="s0"/>');
  });

  it("repeats a picture at its own size in Tile mode", () => {
    const doc = new DesignDoc();
    const assetId = doc.addAsset("image/png", new Uint8Array([1, 2, 3]));
    const id = doc.createNode("RECTANGLE", { parentId: doc.pages()[0]!.id, props: { width: 200, height: 100, fills: [{ type: "IMAGE", assetId, scaleMode: "TILE", imageWidth: 32, imageHeight: 16, tileScale: 2, opacity: 1 }] } as never });
    const svg = exportSvg(doc, [id])?.svg ?? "";
    expect(svg).toContain('width="64" height="32"');
    expect(svg).toContain('preserveAspectRatio="none"');
  });

  it("zooms and moves a picture in Crop mode about the centre of the layer", () => {
    const doc = new DesignDoc();
    const assetId = doc.addAsset("image/png", new Uint8Array([1, 2, 3]));
    const make = (extra: object) => doc.createNode("RECTANGLE", { parentId: doc.pages()[0]!.id, props: { width: 200, height: 100, fills: [{ type: "IMAGE", assetId, scaleMode: "CROP", opacity: 1, ...extra }] } as never });
    const svg = exportSvg(doc, [make({ cropZoom: 2, cropX: 10, cropY: -20 })])?.svg ?? "";
    expect(svg).toContain('transform="translate(110 30) scale(2) translate(-100 -50)"');
    expect(svg).toContain('preserveAspectRatio="xMidYMid slice"');
    expect(exportSvg(doc, [make({})])?.svg ?? "").not.toContain("scale(");
    // out-of-range numbers are clamped
    expect(exportSvg(doc, [make({ cropZoom: 999 })])?.svg ?? "").toContain("scale(10)");
    expect(exportSvg(doc, [make({ cropZoom: "x", cropX: NaN })])?.svg ?? "").not.toContain("NaN");
  });

  it("turns OpenType features into font-feature-settings and ignores unknown ones", () => {
    expect(fontFeatureSettings(["tnum", "-liga", "evil\"; x", "tnum"])).toBe('"tnum" 1, "liga" 0');
    expect(fontFeatureSettings([])).toBeUndefined();
    expect(fontFeatureSettings("tnum")).toBeUndefined();
    expect(textFontStyle({ fontFeatures: ["zero"] })).toEqual({ style: { fontFeatureSettings: '"zero" 1' } });
  });

  it("leaves a plain stroke plain", () => {
    const svg = rect({});
    expect(svg).not.toContain("stroke-dasharray");
    expect(svg).not.toContain("stroke-linecap");
    expect(svg).not.toContain("stroke-linejoin");
  });

  it("ignores unsafe values from a shared file", () => {
    const svg = rect({ strokeDash: [-5, "x", 99999, 4], strokeCap: "evil\"/><script>", strokeJoin: 7 });
    expect(svg).toContain('stroke-dasharray="4"');
    expect(svg).not.toContain("script");
  });

  it("gives a vector arrowheads through markers", () => {
    const doc = new DesignDoc();
    const id = doc.createNode("VECTOR", {
      parentId: doc.pages()[0]!.id,
      props: { viewBox: "0 0 100 10", markup: '<path d="M0 5H100"/>', fills: [], strokes: solid("#ff0000"), strokeWidth: 2, strokeEndCap: "ARROW_FILLED", strokeStartCap: "CIRCLE" },
    });
    const svg = exportSvg(doc, [id])?.svg ?? "";
    expect(svg).toContain(`<marker id="mk-e-${id}"`);
    expect(svg).toContain(`<marker id="mk-s-${id}"`);
    expect(svg).toContain(`marker-end="url(#mk-e-${id})"`);
    expect(svg).toContain('fill="#ff0000"');
  });
});

describe("corner smoothing", () => {
  const rect = (extra: object) => ({ id: "r", type: "RECTANGLE", x: 0, y: 0, width: 100, height: 100, cornerRadius: 20, fills: [{ type: "SOLID", color: "#ff0000", opacity: 1 }], strokes: [], strokeWidth: 0, ...extra }) as never;
  it("draws a smooth path instead of a plain rounded rect, and starts the curve earlier", () => {
    expect(shapeMarkup(rect({}))).toContain('rx="20"');
    const smooth = shapeMarkup(rect({ cornerSmoothing: 0.6 }));
    expect(smooth).toContain("<path");
    expect(smooth).not.toContain("rx=");
    expect(smooth).toContain("M32 0H68"); // 20 * 1.6 = 32 from each corner
    expect(smooth).toContain("C");
  });
  it("caps the curve at half the shorter side and clamps bad values", () => {
    expect(shapeMarkup(rect({ cornerRadius: 50, cornerSmoothing: 1 }))).toContain("M50 0H50");
    expect(shapeMarkup(rect({ cornerSmoothing: 5 }))).toContain("M40 0H60");
    expect(shapeMarkup(rect({ cornerSmoothing: -1 }))).toContain('rx="20"');
  });
});

describe("slices", () => {
  function setup() {
    const doc = new DesignDoc();
    const page = doc.pages()[0]!.id;
    const frame = doc.createNode("FRAME", { parentId: page, props: { x: 100, y: 100, width: 200, height: 200, fills: [{ type: "SOLID", color: "#ff0000", opacity: 1 }] } });
    const slice = doc.createNode("RECTANGLE", { parentId: page, props: { x: 150, y: 150, width: 80, height: 60, fills: [], strokes: [], strokeWidth: 0, isSlice: true } as never });
    return { doc, frame, slice };
  }
  it("exports what is under the slice, cropped to its box", () => {
    const { doc, slice } = setup();
    const out = exportSvg(doc, [slice])!;
    expect(out).toMatchObject({ width: 80, height: 60 });
    expect(out.svg).toContain("#ff0000");
    expect(out.svg).toContain("translate(-150 -150)");
  });
  it("is not drawn when something else is exported", () => {
    const { doc, frame } = setup();
    expect(exportSvg(doc, [frame])!.svg).not.toContain("slice");
    const inside = doc.createNode("RECTANGLE", { parentId: frame, props: { width: 10, height: 10, isSlice: true } as never });
    expect(exportSvg(doc, [frame])!.svg.match(/<g /g)!.length).toBeLessThan(exportSvg(doc, [frame, inside])!.svg.length);
  });
});

describe("individual stroke sides", () => {
  const rect = (extra: object) => ({ id: "r", type: "RECTANGLE", x: 0, y: 0, width: 100, height: 50, cornerRadius: 0, fills: [], strokes: [{ type: "SOLID", color: "#00ff00", opacity: 1 }], strokeWidth: 2, ...extra }) as never;
  it("draws one band per side with its own weight, clipped to the shape", () => {
    const out = shapeMarkup(rect({ strokeSides: [4, 0, 2, 0] }));
    expect(out).toContain('<rect x="0" y="0" width="100" height="4" fill="#00ff00"');
    expect(out).toContain('<rect x="0" y="48" width="100" height="2" fill="#00ff00"');
    expect(out).toContain("clip-path=");
    expect(out.match(/<rect x="[^"]*" y="[^"]*" width="[^"]*" height="[^"]*" fill="#00ff00"/g)).toHaveLength(2);
  });
  it("falls back to the normal stroke without sides", () => {
    expect(shapeMarkup(rect({}))).toContain('stroke-width="2"');
  });
});

describe("background blur", () => {
  const node = (effects: unknown[]) => ({ id: "r", type: "RECTANGLE", x: 0, y: 0, width: 10, height: 10, effects }) as never;
  it("is read separately from the layer filter", () => {
    expect(backgroundBlurOf(node([{ type: "BACKGROUND_BLUR", radius: 12, visible: true }]))).toBe(12);
    expect(backgroundBlurOf(node([{ type: "BACKGROUND_BLUR", radius: 12, visible: false }]))).toBe(0);
    expect(backgroundBlurOf(node([{ type: "LAYER_BLUR", radius: 5, visible: true }]))).toBe(0);
  });
  it("does not add a filter by itself", () => {
    expect(effectsFilter(node([{ type: "BACKGROUND_BLUR", radius: 12, visible: true }]))).toBeNull();
    expect(effectsFilter(node([{ type: "BACKGROUND_BLUR", radius: 12, visible: true }, { type: "LAYER_BLUR", radius: 4, visible: true }]))!.markup).toContain("feGaussianBlur");
  });
});

describe("shadow spread", () => {
  const node = (effects: unknown[]) => ({ id: "r", type: "RECTANGLE", x: 0, y: 0, width: 10, height: 10, effects }) as never;
  const drop = (spread?: number) => ({ type: "DROP_SHADOW", x: 0, y: 4, blur: 4, color: "#000000", opacity: 0.25, visible: true, ...(spread === undefined ? {} : { spread }) });
  it("grows a drop shadow with a positive spread and shrinks it with a negative one", () => {
    expect(effectsFilter(node([drop()]))!.markup).not.toContain("feMorphology");
    expect(effectsFilter(node([drop(3)]))!.markup).toContain('operator="dilate" radius="3"');
    expect(effectsFilter(node([drop(-2)]))!.markup).toContain('operator="erode" radius="2"');
  });
  it("spreads an inner shadow inwards", () => {
    const inner = { type: "INNER_SHADOW", x: 0, y: 0, blur: 2, color: "#000000", opacity: 0.5, visible: true, spread: 2 };
    const m = effectsFilter(node([inner]))!.markup;
    expect(m).toContain('operator="erode" radius="2"');
    expect(m).toContain('in2="m0"');
  });
  it("ignores a spread that is not a number", () => {
    expect(effectsFilter(node([drop(Number.NaN)]))!.markup).not.toContain("feMorphology");
  });
});

describe("text lists and direction", () => {
  const textNode = (extra: object) => ({ id: "t", type: "TEXT", x: 0, y: 0, width: 200, height: 40, rotation: 0, opacity: 1, visible: true, characters: "One\nTwo", fontFamily: "Inter", fontSize: 16, fontWeight: 400, lineHeight: "AUTO", letterSpacing: 0, textAlign: "LEFT", fills: [{ type: "SOLID", color: "#000000", opacity: 1 }], ...extra }) as never;
  it("adds bullets and running numbers to every paragraph", () => {
    expect(applyTextList(["a", "b"], "BULLET")).toEqual(["• a", "• b"]);
    expect(applyTextList(["a", "b"], "NUMBER")).toEqual(["1. a", "2. b"]);
    expect(applyTextList(["a", "b"], undefined)).toEqual(["a", "b"]);
    expect(layoutText(textNode({ textList: "NUMBER" })).lines).toEqual(["1. One", "2. Two"]);
  });
  it("places right to left text from the right edge", () => {
    expect(textPlacement({ width: 200, textAlign: "LEFT" })).toEqual({ x: 0, anchor: "start", rtl: false });
    expect(textPlacement({ width: 200, textAlign: "LEFT", textDirection: "RTL" })).toEqual({ x: 0, anchor: "end", rtl: true });
    expect(textPlacement({ width: 200, textAlign: "RIGHT", textDirection: "RTL" })).toEqual({ x: 200, anchor: "start", rtl: true });
    expect(textPlacement({ width: 200, textAlign: "CENTER", textDirection: "RTL" })).toEqual({ x: 100, anchor: "middle", rtl: true });
  });
  it("exports the direction and the list markers", () => {
    const doc = new DesignDoc();
    const id = doc.createNode("TEXT", { parentId: doc.pages()[0]!.id, props: { characters: "مرحبا", width: 200, textDirection: "RTL", textList: "BULLET" } as never });
    const svg = exportSvg(doc, [id])!.svg;
    expect(svg).toContain('direction="rtl"');
    expect(svg).toContain("• مرحبا");
  });
});

describe("text links", () => {
  it("underline linked text unless it has its own decoration", () => {
    expect(textFontStyle({ textLink: "https://x.dev" })).toEqual({ textDecoration: "underline" });
    expect(textFontStyle({ textLink: "https://x.dev", textDecoration: "STRIKETHROUGH" })).toEqual({ textDecoration: "line-through" });
    expect(textFontStyle({ textDecoration: "UNDERLINE", textDecorationStyle: "WAVY" })).toEqual({ textDecoration: "underline wavy" });
    expect(textFontStyle({ textCase: "SMALL_CAPS" })).toEqual({ fontVariant: "small-caps" });
    expect(textFontStyle({ textDecoration: "STRIKETHROUGH", textDecorationStyle: "DOTTED" })).toEqual({ textDecoration: "line-through dotted" });
    expect(textFontStyle({})).toEqual({});
  });
});

describe("rich text export", () => {
  it("draws styled stretches as their own tspans", () => {
    const doc = new DesignDoc();
    const id = doc.createNode("TEXT", { parentId: doc.pages()[0]!.id, props: { characters: "Hello world", width: 300, runs: [{ start: 6, end: 11, bold: true, underline: true }] } as never });
    const svg = exportSvg(doc, [id])!.svg;
    expect(svg).toContain('<tspan x="0" dy="0">Hello </tspan>');
    expect(svg).toContain('<tspan font-weight="700" text-decoration="underline">world</tspan>');
  });
  it("leaves plain text as one tspan per line", () => {
    const doc = new DesignDoc();
    const id = doc.createNode("TEXT", { parentId: doc.pages()[0]!.id, props: { characters: "Hello", width: 300 } as never });
    expect(exportSvg(doc, [id])!.svg).toContain('<tspan x="0" dy="0">Hello</tspan>');
  });
});

describe("angular and diamond gradients", () => {
  const stops = [{ position: 0, color: "#ff0000", opacity: 1 }, { position: 1, color: "#0000ff", opacity: 1 }];
  const rect = (fill: object) => ({ id: "g", type: "RECTANGLE", x: 0, y: 0, width: 100, height: 60, cornerRadius: 0, fills: [fill], strokes: [], strokeWidth: 0 }) as never;
  it("blends colour and opacity between stops", async () => {
    const { gradientAt } = await import("./appearance");
    expect(gradientAt(stops, 0).color).toBe("#ff0000");
    expect(gradientAt(stops, 1).color).toBe("#0000ff");
    expect(gradientAt(stops, 0.5).color).toBe("#800080");
    expect(gradientAt([{ position: 0, color: "#000000", opacity: 0 }, { position: 1, color: "#000000", opacity: 1 }], 0.5).opacity).toBeCloseTo(0.5);
    expect(gradientAt([], 0.3)).toEqual({ color: "#000000", opacity: 1 });
  });
  it("draws an angular gradient as wedges clipped to the shape", () => {
    const out = shapeMarkup(rect({ type: "GRADIENT_ANGULAR", stops, angle: 0, opacity: 1 }));
    expect(out).toContain('<clipPath id="sg-gf-g-0">');
    expect(out.match(/<path d="M50 30L/g)!.length).toBe(144);
    expect(out).toMatch(/fill="#f[de]0/);
  });
  it("draws a diamond gradient as nested diamonds on an edge colour", () => {
    const out = shapeMarkup(rect({ type: "GRADIENT_DIAMOND", stops, angle: 0, opacity: 0.5 }));
    expect(out).toContain('<rect width="100" height="60" fill="#0000ff"');
    expect(out.match(/<path d="M/g)!.length).toBe(64);
    expect(out).toContain('opacity="0.5"');
  });
});

describe("noise, texture and glass effects", () => {
  const node = (effects: unknown[]) => ({ id: "r", type: "RECTANGLE", x: 0, y: 0, width: 10, height: 10, effects }) as never;
  it("noise and texture add turbulence limited to the shape, merged over it", async () => {
    const { glassLightOf } = await import("./appearance");
    const noise = effectsFilter(node([{ type: "NOISE", size: 2, density: 0.5, opacity: 0.25, visible: true }]))!.markup;
    expect(noise).toContain("feTurbulence");
    expect(noise).toContain('baseFrequency="0.5"');
    expect(noise).toContain('operator="in"');
    expect(noise).toMatch(/<feMerge>.*n0.*<\/feMerge>/);
    const tex = effectsFilter(node([{ type: "TEXTURE", size: 4, density: 0.5, visible: true }]))!.markup;
    expect(tex).toContain('numOctaves="4"');
    expect(effectsFilter(node([{ type: "NOISE", size: 2, density: 0.5, opacity: 0.25, visible: false }]))).toBeNull();
    expect(glassLightOf(node([{ type: "GLASS", radius: 8, light: 2, visible: true }]))).toBe(1);
    expect(glassLightOf(node([]))).toBe(0);
  });
  it("glass blurs the background and adds no filter of its own", () => {
    const g = node([{ type: "GLASS", radius: 14, light: 0.3, visible: true }]);
    expect(backgroundBlurOf(g)).toBe(14);
    expect(effectsFilter(g)).toBeNull();
  });
  it("survives bad numbers", () => {
    const m = effectsFilter(node([{ type: "NOISE", size: Number.NaN, density: Number.NaN, opacity: Number.NaN, visible: true }]))!.markup;
    expect(m).not.toContain("NaN");
  });
});

describe("mask types", () => {
  function build(maskType?: string) {
    const doc = new DesignDoc();
    const page = doc.pages()[0]!.id;
    const frame = doc.createNode("FRAME", { parentId: page, props: { width: 100, height: 100 } });
    doc.createNode("RECTANGLE", { parentId: frame, props: { name: "Mask", width: 100, height: 100, isMask: true, ...(maskType ? { maskType } : {}), fills: [{ type: "SOLID", color: "#336699", opacity: 1 }] } as never });
    doc.createNode("RECTANGLE", { parentId: frame, props: { name: "Below", width: 100, height: 100, fills: [{ type: "SOLID", color: "#ff0000", opacity: 1 }] } as never });
    return exportSvg(doc, [frame])?.svg ?? "";
  }

  it("an alpha mask draws its shape in white", () => {
    const svg = build();
    expect(svg).toMatch(/<mask[^>]*>.*fill="#fff"/);
    expect(svg).not.toMatch(/<mask[^>]*>[^]*#336699[^]*<\/mask>/);
  });

  it("a luminance mask draws the shape with its own fill", () => {
    const svg = build("LUMINANCE");
    expect(svg).toMatch(/<mask[^>]*>[^]*#336699[^]*<\/mask>/);
  });
});

describe("text colours per range", () => {
  it("draws coloured characters in their own fill and ignores an unsafe colour", () => {
    const doc = new DesignDoc();
    const page = doc.pages()[0]!.id;
    const id = doc.createNode("TEXT", { parentId: page, props: { characters: "Hello", runs: [{ start: 0, end: 2, color: "#FF0000" }, { start: 3, end: 5, color: 'x" onload="y' }] } as never });
    const svg = exportSvg(doc, [id])?.svg ?? "";
    expect(svg).toContain('fill="#ff0000"');
    expect(svg).toContain(">He</tspan>");
    expect(svg).not.toContain("onload");
  });
});

describe("gradient strokes", () => {
  const gradient = { type: "GRADIENT_LINEAR" as const, angle: 90, opacity: 1, stops: [{ position: 0, color: "#ff0000", opacity: 1 }, { position: 1, color: "#0000ff", opacity: 1 }] };
  it("paints a shape stroke with the gradient", () => {
    const { doc, rect } = setup();
    doc.setStyle(rect, { strokes: [gradient] });
    const out = exportSvg(doc, [rect])!.svg;
    expect(out).toMatch(/<linearGradient id="sg-[^"]+-0"/);
    expect(out).toMatch(/stroke="url\(#sg-[^"]+-0\)"/);
    expect(out).toContain('stop-color="#0000ff"');
  });
  it("each stroke of a layer gets its own gradient and plain ones stay colours", () => {
    const { doc, rect } = setup();
    doc.setStyle(rect, { strokes: [{ type: "SOLID", color: "#00ff00", opacity: 1 }, gradient] });
    const out = exportSvg(doc, [rect])!.svg;
    expect(out).toContain('stroke="#00ff00"');
    expect(out).toMatch(/stroke="url\(#sg-[^"]+-1\)"/);
  });
});

describe("text with several fills", () => {
  it("draws the text once per fill, bottom first, and keeps a single fill as before", () => {
    const { doc, text } = setup();
    const single = exportSvg(doc, [text])!.svg;
    expect((single.match(/<text /g) ?? []).length).toBe(1);
    doc.setStyle(text, { fills: [{ type: "SOLID", color: "#111111", opacity: 1 }, { type: "GRADIENT_LINEAR", angle: 0, opacity: 0.5, stops: [{ position: 0, color: "#ff0000", opacity: 1 }, { position: 1, color: "#0000ff", opacity: 1 }] }] });
    const out = exportSvg(doc, [text])!.svg;
    expect((out.match(/<text /g) ?? []).length).toBe(2);
    expect(out.indexOf('fill="#111111"')).toBeLessThan(out.indexOf("url(#tg-"));
    expect(out).toContain('fill-opacity="0.5"');
    expect(out).toMatch(/<linearGradient id="tg-[^"]+-1"/);
  });
});

describe("text strokes", () => {
  it("outlines the letters with the first stroke", () => {
    const { doc, text } = setup();
    doc.setStyle(text, { strokes: solid("#ff0000"), strokeWidth: 3 });
    const out = exportSvg(doc, [text])!.svg;
    expect(out).toContain('stroke="#ff0000"');
    expect(out).toContain('stroke-width="3"');
    expect(out).not.toContain("paint-order");
  });
  it("an outside stroke is twice as wide and drawn behind the fill", () => {
    const { doc, text } = setup();
    doc.setStyle(text, { strokes: solid("#ff0000"), strokeWidth: 3, strokeAlign: "OUTSIDE" });
    const out = exportSvg(doc, [text])!.svg;
    expect(out).toContain('stroke-width="6"');
    expect(out).toContain('paint-order="stroke"');
  });
  it("a gradient stroke gets a definition and no stroke means no attributes", () => {
    const { doc, text } = setup();
    expect(exportSvg(doc, [text])!.svg).not.toContain("stroke=");
    doc.setStyle(text, { strokes: [{ type: "GRADIENT_LINEAR", angle: 0, opacity: 1, stops: [{ position: 0, color: "#ff0000", opacity: 1 }, { position: 1, color: "#0000ff", opacity: 1 }] }], strokeWidth: 2 });
    const out = exportSvg(doc, [text])!.svg;
    expect(out).toMatch(/<linearGradient id="ts-/);
    expect(out).toMatch(/stroke="url\(#ts-/);
  });
});
