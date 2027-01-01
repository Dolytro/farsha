import { beforeEach, describe, expect, it } from "vitest";
import { DesignDoc } from "@farsha/design-core";
import { armPasteMode, copyNodes, duplicateNodes, copyProperties, hasCopiedProperties, parseClip, pasteProperties, pasteNodes, pasteOver, pasteClips, pasteReplace, pasteSvg, pasteTarget, pasteColor, pastedColor, pasteText, resetClipboardState, selectAllIn, takePasteMode } from "./clipboard";

function setup() {
  const doc = new DesignDoc();
  const page = doc.pages()[0]!.id;
  const frame = doc.createNode("FRAME", { parentId: page, props: { name: "Card", x: 100, y: 100, width: 300, height: 200 } });
  const rect = doc.createNode("RECTANGLE", { parentId: frame, props: { name: "Box", x: 10, y: 20, width: 50, height: 40 } });
  const text = doc.createNode("TEXT", { parentId: frame, props: { name: "Label", characters: "Hello", x: 5, y: 80 } });
  return { doc, page, frame, rect, text };
}

beforeEach(() => resetClipboardState());

describe("copy and paste", () => {
  it("round-trips a frame with its children into a copy", () => {
    const { doc, page, frame } = setup();
    const clip = parseClip(copyNodes(doc, [frame])!)!;
    const [copy] = pasteNodes(doc, clip, page);

    expect(copy).toBeDefined();
    expect(copy).not.toBe(frame);
    expect(doc.getNode(copy!)).toMatchObject({ name: "Card", width: 300 });
    expect(doc.children(copy!).map((n) => n.name)).toEqual(["Box", "Label"]);
    expect(doc.children(frame)).toHaveLength(2); // original untouched
  });

  it("offsets a repeated paste into the same parent", () => {
    const { doc, page, frame } = setup();
    const clip = parseClip(copyNodes(doc, [frame])!)!;
    const [a] = pasteNodes(doc, clip, page);
    const [b] = pasteNodes(doc, clip, page);
    expect(doc.getNode(a!)).toMatchObject({ x: 116, y: 116 });
    expect(doc.getNode(b!)).toMatchObject({ x: 132, y: 132 });
  });

  it("keeps the position when pasting into a different parent", () => {
    const { doc, frame, rect } = setup();
    const clip = parseClip(copyNodes(doc, [rect])!)!;
    const [copy] = pasteNodes(doc, clip, frame);
    // same parent (the frame) as the source, so it is offset
    expect(doc.getNode(copy!)).toMatchObject({ x: 26, y: 36 });
    const other = doc.createNode("FRAME", { parentId: doc.pages()[0]!.id, props: { name: "Other" } });
    const [moved] = pasteNodes(doc, clip, other);
    expect(doc.getNode(moved!)).toMatchObject({ x: 10, y: 20 });
  });

  it("copies only the top-most layers of a selection", () => {
    const { doc, frame, rect } = setup();
    const clip = parseClip(copyNodes(doc, [frame, rect])!)!;
    expect(clip.nodes).toHaveLength(1);
    expect(clip.nodes[0]!.type).toBe("FRAME");
  });

  it("pastes as a single undo step", () => {
    const { doc, page, frame } = setup();
    doc.clearHistory();
    const clip = parseClip(copyNodes(doc, [frame])!)!;
    const [copy] = pasteNodes(doc, clip, page);
    doc.undo();
    expect(doc.hasNode(copy!)).toBe(false);
    expect(doc.children(page)).toHaveLength(1);
  });

  it("refuses to copy nothing or the page", () => {
    const { doc, page } = setup();
    expect(copyNodes(doc, [])).toBeNull();
    expect(copyNodes(doc, [page])).toBeNull();
  });

  it("ignores text that isn't a Farsha payload", () => {
    expect(parseClip("hello")).toBeNull();
    expect(parseClip("farsha:{not json")).toBeNull();
    expect(parseClip('farsha:{"v":2,"nodes":[]}')).toBeNull();
  });

  it("skips layers the target cannot hold", () => {
    const { doc, frame, rect } = setup();
    const clip = parseClip(copyNodes(doc, [frame])!)!;
    expect(pasteNodes(doc, clip, rect)).toEqual([]);
  });
});

describe("paste over selection and paste to replace", () => {
  it("centres pasted layers on a selected plain layer", () => {
    const { doc, frame, rect, text } = setup();
    const clip = parseClip(copyNodes(doc, [text])!)!;
    const [id] = pasteOver(doc, clip, [rect])!;
    const pasted = doc.getNode(id!)!;
    const copied = doc.getNode(text)!;
    // rect: x10 y20 50x40 -> centre (35, 40); pasted box is centred on it
    expect(pasted.x + pasted.width / 2).toBeCloseTo(35);
    expect(pasted.y + pasted.height / 2).toBeCloseTo(40);
    expect(pasted.parentId).toBe(frame);
    expect(copied.x).toBe(5); // original untouched
  });

  it("pastes inside a selected frame, centred", () => {
    const { doc, page, frame, rect } = setup();
    const clip = parseClip(copyNodes(doc, [rect])!)!;
    const [id] = pasteOver(doc, clip, [frame])!;
    const pasted = doc.getNode(id!)!;
    expect(pasted.parentId).toBe(frame);
    expect(pasted.x + pasted.width / 2).toBeCloseTo(150); // frame is 300 wide
    expect(pasted.y + pasted.height / 2).toBeCloseTo(100); // and 200 tall
    expect(doc.getNode(frame)!.parentId).toBe(page);
  });

  it("returns null without a single selection", () => {
    const { doc, rect, text } = setup();
    const clip = parseClip(copyNodes(doc, [rect])!)!;
    expect(pasteOver(doc, clip, [])).toBeNull();
    expect(pasteOver(doc, clip, [rect, text])).toBeNull();
    expect(pasteReplace(doc, clip, [])).toBeNull();
  });

  it("replaces the selected layer, keeping its stacking position, in one undo step", () => {
    const { doc, frame, rect, text } = setup();
    const extra = doc.createNode("ELLIPSE", { parentId: frame, props: { name: "Dot", x: 0, y: 0, width: 10, height: 10 } });
    const clip = parseClip(copyNodes(doc, [extra])!)!;
    doc.clearHistory();
    const [id] = pasteReplace(doc, clip, [rect])!;
    expect(doc.hasNode(rect)).toBe(false);
    expect(doc.children(frame).map((n) => n.id)).toEqual([id, text, extra]);
    doc.undo();
    expect(doc.hasNode(rect)).toBe(true);
    expect(doc.children(frame).map((n) => n.id)).toEqual([rect, text, extra]);
  });

  it("arms and resets the paste mode", () => {
    armPasteMode("over");
    expect(takePasteMode()).toBe("over");
    expect(takePasteMode()).toBe("offset");
  });
});

describe("copy and paste properties", () => {
  const blue = [{ type: "SOLID" as const, color: "#0d99ff", opacity: 1 }];

  it("applies fill, stroke, radius and opacity to other layers", () => {
    const { doc, frame, rect } = setup();
    const source = doc.createNode("RECTANGLE", {
      parentId: frame,
      props: { name: "Source", fills: blue, strokes: [{ type: "SOLID", color: "#ff0000", opacity: 1 }], strokeWidth: 3, cornerRadius: 12, opacity: 0.5 },
    });
    expect(copyProperties(doc, source)).toBe(true);
    expect(pasteProperties(doc, [rect])).toBe(1);
    expect(doc.getNode(rect)).toMatchObject({ fills: blue, strokeWidth: 3, cornerRadius: 12, opacity: 0.5 });
    expect(doc.getNode(rect)).toMatchObject({ x: 10, y: 20, width: 50, height: 40 }); // geometry untouched
  });

  it("skips properties the target does not have", () => {
    const { doc, frame, rect } = setup();
    const dot = doc.createNode("ELLIPSE", { parentId: frame, props: { name: "Dot" } });
    copyProperties(doc, rect);
    doc.setStyle(rect, { cornerRadius: 9 });
    copyProperties(doc, rect);
    pasteProperties(doc, [dot]);
    expect(doc.getNode(dot)).not.toHaveProperty("cornerRadius"); // ellipses have no radius
  });

  it("copies text style between text layers and the fill onto shapes", () => {
    const { doc, frame, rect, text } = setup();
    const big = doc.createNode("TEXT", { parentId: frame, props: { name: "Big", characters: "Big", fontSize: 40, fontWeight: 800, fills: blue } });
    copyProperties(doc, big);
    pasteProperties(doc, [text, rect]);
    expect(doc.getNode(text)).toMatchObject({ fontSize: 40, fontWeight: 800, fills: blue, characters: "Hello" });
    expect(doc.getNode(rect)).toMatchObject({ fills: blue });
    expect(doc.getNode(rect)).not.toHaveProperty("fontSize");
  });

  it("is one undo step and does nothing without a copy", () => {
    const { doc, frame, rect } = setup();
    expect(hasCopiedProperties()).toBe(false);
    expect(pasteProperties(doc, [rect])).toBe(0);
    const source = doc.createNode("RECTANGLE", { parentId: frame, props: { name: "S", fills: blue, opacity: 0.4 } });
    const before = doc.getNode(rect)!;
    copyProperties(doc, source);
    doc.clearHistory();
    pasteProperties(doc, [rect]);
    doc.undo();
    expect(doc.getNode(rect)).toMatchObject({ opacity: before.opacity, fills: (before as { fills: unknown }).fills });
  });
});

describe("paste converted layers (Figma)", () => {
  it("centres a block of layers from another app's coordinates on the target point", () => {
    const { doc, page } = setup();
    const clips = [
      { type: "RECTANGLE" as const, props: { name: "A", x: 15600, y: 7200, width: 100, height: 100 }, children: [] },
      { type: "RECTANGLE" as const, props: { name: "B", x: 15800, y: 7300, width: 100, height: 100 }, children: [] },
    ];
    doc.clearHistory();
    const ids = pasteClips(doc, clips, page, 500, 400);
    expect(ids).toHaveLength(2);
    // block spans x 15600..15900, y 7200..7400 -> centre (15750, 7300), moved to (500, 400)
    expect(doc.getNode(ids[0]!)).toMatchObject({ x: 350, y: 300 });
    expect(doc.getNode(ids[1]!)).toMatchObject({ x: 550, y: 400 });
    doc.undo();
    expect(ids.every((id) => !doc.hasNode(id))).toBe(true);
    expect(pasteClips(doc, [], page, 0, 0)).toEqual([]);
  });
});

describe("paste svg", () => {
  it("creates a frame of layers centred on the point, as one undo step", () => {
    const { doc, page } = setup();
    doc.clearHistory();
    const svg = '<svg width="24" height="24" viewBox="0 0 24 24"><rect width="24" height="12" fill="#f00"/><path d="M0 12L24 24" stroke="#000"/></svg>';
    const [id] = pasteSvg(doc, svg, page, 500, 400);
    expect(doc.getNode(id!)).toMatchObject({ type: "FRAME", name: "SVG", x: 488, y: 388, width: 24 });
    expect(doc.children(id!).map((n) => n.type)).toEqual(["RECTANGLE", "VECTOR"]);
    doc.undo();
    expect(doc.hasNode(id!)).toBe(false);
  });

  it("pastes nothing for an svg without shapes", () => {
    const { doc, page } = setup();
    expect(pasteSvg(doc, "<svg viewBox='0 0 1 1'></svg>", page, 0, 0)).toEqual([]);
  });
});

describe("paste target", () => {
  it("goes inside a selected frame, beside other layers, or onto the page", () => {
    const { doc, page, frame, rect } = setup();
    expect(pasteTarget(doc, [frame], page)).toBe(frame);
    expect(pasteTarget(doc, [rect], page)).toBe(frame);
    expect(pasteTarget(doc, [], page)).toBe(page);
    expect(pasteTarget(doc, [rect, frame], page)).toBe(page);
  });
});

describe("paste text and select all", () => {
  it("turns plain text into a text layer", () => {
    const { doc, page } = setup();
    const [id] = pasteText(doc, "  Some copied words  ", page, 40, 60);
    expect(doc.getNode(id!)).toMatchObject({ type: "TEXT", characters: "Some copied words", x: 40, y: 60 });
    expect(pasteText(doc, "   ", page, 0, 0)).toEqual([]);
  });

  it("selects visible, unlocked siblings", () => {
    const { doc, page, frame, rect, text } = setup();
    doc.setStyle(text, { locked: true });
    expect(selectAllIn(doc, [], page)).toEqual([frame]);
    expect(selectAllIn(doc, [rect], page)).toEqual([rect]);
  });
});

describe("duplicate (Ctrl+D)", () => {
  it("copies a frame with all its layers, offset by 10", () => {
    const doc = new DesignDoc();
    const page = doc.pages()[0]!.id;
    const frame = doc.createNode("FRAME", { parentId: page, props: { x: 5, y: 5 } });
    doc.createNode("RECTANGLE", { parentId: frame });
    const [copy] = duplicateNodes(doc, [frame]);
    expect(doc.getNode(copy!)).toMatchObject({ x: 15, y: 15, parentId: page });
    expect(doc.children(copy!)).toHaveLength(1);
  });

  it("duplicates a main component into a new main, and an instance into an instance with its layers once", () => {
    const doc = new DesignDoc();
    const page = doc.pages()[0]!.id;
    const main = doc.createNode("FRAME", { parentId: page });
    doc.createNode("RECTANGLE", { parentId: main });
    doc.createComponent([main]);
    const inst = doc.createInstance(main, page, 200, 0);
    const [mainCopy] = duplicateNodes(doc, [main]);
    expect(doc.getNode(mainCopy!)).toMatchObject({ isComponent: true });
    expect(doc.children(mainCopy!)).toHaveLength(1);
    const [instCopy] = duplicateNodes(doc, [inst]);
    expect(doc.instanceOf(instCopy!)?.id).toBe(instCopy);
    expect(doc.children(instCopy!)).toHaveLength(1);
  });
});

describe("copying an instance keeps what it overrides", () => {
  function setup() {
    const doc = new DesignDoc();
    const page = doc.pages()[0]!.id;
    const frame = doc.createNode("FRAME", { parentId: page, props: { name: "Card", width: 100, height: 50 } });
    doc.createNode("TEXT", { parentId: frame, props: { name: "Label", characters: "Old", fontSize: 12 } });
    const mainId = doc.createComponent([frame]);
    const inst = doc.createInstance(mainId, page, 300, 0);
    const label = doc.children(inst).find((n) => n.type === "TEXT")!;
    doc.setText(label.id, { characters: "Changed", fontSize: 24 });
    return { doc, page, mainId, inst };
  }

  it("a duplicate keeps the overridden text and size, and still follows the main for the rest", () => {
    const { doc, inst, mainId } = setup();
    const [copy] = duplicateNodes(doc, [inst]);
    const copyLabel = doc.children(copy!).find((n) => n.type === "TEXT") as unknown as { characters: string; fontSize: number; overrides?: string[] };
    expect(copyLabel.characters).toBe("Changed");
    expect(copyLabel.fontSize).toBe(24);
    expect(copyLabel.overrides).toEqual(expect.arrayContaining(["characters", "fontSize"]));
    // a change in the main that is not overridden still reaches the copy
    const mainLabel = doc.children(mainId).find((n) => n.type === "TEXT")!;
    doc.setText(mainLabel.id, { fontWeight: 700 });
    expect((doc.children(copy!).find((n) => n.type === "TEXT") as unknown as { fontWeight: number }).fontWeight).toBe(700);
    expect((doc.children(copy!).find((n) => n.type === "TEXT") as unknown as { characters: string }).characters).toBe("Changed");
  });

  it("copy and paste keeps them too", () => {
    const { doc, page, inst } = setup();
    const text = copyNodes(doc, [inst])!;
    const [pasted] = pasteNodes(doc, parseClip(text)!, page);
    expect((doc.children(pasted!).find((n) => n.type === "TEXT") as unknown as { characters: string }).characters).toBe("Changed");
  });

  it("an instance without overrides copies as before", () => {
    const { doc, page, mainId } = setup();
    const plain = doc.createInstance(mainId, page, 600, 0);
    const [copy] = duplicateNodes(doc, [plain]);
    expect((doc.children(copy!).find((n) => n.type === "TEXT") as unknown as { characters: string }).characters).toBe("Old");
  });
});

describe("pasted colours", () => {
  it("reads hex and CSS colours but not plain words", () => {
    expect(pastedColor("#FF0000")).toBe("#ff0000");
    expect(pastedColor("  #0af ")).toBe("#00aaff");
    expect(pastedColor("rgb(255, 0, 0)")).toBe("#ff0000");
    expect(pastedColor("bad")).toBeNull();
    expect(pastedColor("fee")).toBeNull();
    expect(pastedColor("#12")).toBeNull();
    expect(pastedColor("hello\n#fff")).toBeNull();
  });
  it("gives every selected layer that colour as its only fill, in one undo step", () => {
    const { doc, rect, text } = setup();
    expect(pasteColor(doc, [rect, text], "#00ff00")).toBe(2);
    expect(doc.getNode(rect)).toMatchObject({ fills: [{ type: "SOLID", color: "#00ff00", opacity: 1 }] });
    expect(doc.getNode(text)).toMatchObject({ fills: [{ type: "SOLID", color: "#00ff00" }] });
    doc.undo();
    expect(doc.getNode(rect)).not.toMatchObject({ fills: [{ color: "#00ff00" }] });
  });
  it("skips locked layers and layers without fills", () => {
    const { doc, rect, frame, page } = setup();
    doc.setStyle(rect, { locked: true });
    expect(pasteColor(doc, [rect, page], "#00ff00")).toBe(0);
    expect(pasteColor(doc, [frame], "#00ff00")).toBe(1);
  });

  it("keeps the gradient fills and effects of pasted layers", () => {
    const { doc, page } = setup();
    const stops = [{ position: 0, color: "#000000", opacity: 1 }, { position: 1, color: "#ffffff", opacity: 1 }];
    const [id] = pasteClips(doc, [{ type: "RECTANGLE" as const, props: { name: "G", x: 0, y: 0, width: 40, height: 40, fills: [{ type: "GRADIENT_LINEAR", stops, angle: 90, opacity: 1 }], effects: [{ type: "DROP_SHADOW", x: 0, y: 4, blur: 8, color: "#000000", opacity: 0.25, visible: true }] }, children: [] }], page, 100, 100);
    const n = doc.getNode(id!) as unknown as { fills: { type: string; angle: number }[]; effects: { type: string; blur: number }[] };
    expect(n.fills[0]).toMatchObject({ type: "GRADIENT_LINEAR", angle: 90 });
    expect(n.effects[0]).toMatchObject({ type: "DROP_SHADOW", blur: 8 });
  });

  it("lays out a pasted auto layout frame", () => {
    const { doc, page } = setup();
    const box = (name: string) => ({ type: "RECTANGLE" as const, props: { name, x: 0, y: 0, width: 20, height: 20 }, children: [] });
    const [id] = pasteClips(doc, [{ type: "FRAME" as const, props: { name: "Row", x: 0, y: 0, width: 100, height: 40, layoutMode: "HORIZONTAL", itemSpacing: 10, paddingLeft: 5, paddingRight: 5, paddingTop: 5, paddingBottom: 5, primaryAxisAlign: "MIN", counterAxisAlign: "MIN", primarySizing: "FIXED", counterSizing: "FIXED" }, children: [box("A"), box("B")] }], page, 100, 100);
    const kids = doc.getNode(id!) && doc.children(id!);
    expect(kids!.map((k) => Math.round(k.x))).toEqual([5, 35]);
  });
});
