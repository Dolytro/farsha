import { duplicateNodes } from "../clipboard";
import { rememberCopyMove } from "../duplicate-offset";
import { COMPONENT_DRAG } from "../asset-search";
import { buildScaleUpdates } from "../scale";
import { textFontStyle, verticalTextOffset } from "@farsha/canvas-engine";
import { PINCH_STRENGTH, WHEEL_STRENGTH, wheelZoomFactor } from "../prefs";
import { showPixelGrid, visibleWorld } from "../pixel-grid";
import { CommentsLayer } from "./CommentsLayer";
import { PencilLayer } from "./PencilLayer";
import { PenLayer } from "./PenLayer";
import { VectorEditLayer } from "./VectorEditLayer";
import { gridRects, maskMarkup } from "@farsha/canvas-engine";
import { useEffect, useRef, useState, type PointerEvent, type ReactElement } from "react";
import { cssBlendMode, isolatesBlend, paintColor, type Box, type DesignNode, type NodeType } from "@farsha/types";
import { startShapeParams } from "../shape-params";
import { groupBox, resizeGroup, rotateGroup, type GroupItem, type TurnItem } from "../multi-resize";
import { snapBoxToPixels, snapMoveToPixels } from "../pixel-snap";
import { componentSetFrames } from "../component-set-frames";
import { insertionIndex, reorderTarget } from "../auto-layout-reorder";
import { dropInto } from "../reparent-drop";
import { lockAxis } from "../axis-lock";
import { drawBox } from "../draw-box";
import { DEFAULT_STAR_RATIO, polygonPatch } from "../shape-params";
import { cornerDot, draggedRadius, withCornerRadius, type Corner } from "../corner-radius";
import { spacingBands, spacingDrag, type SpacingSide } from "../spacing-overlay";
import { layoutText, lineHeightPx, resizeBox, resizeBoxFlip, resizeRotatedBox, snapMove, snapResize, type Guide, type Handle, effectsFilter, backgroundBlurOf, glassLightOf, cornerRadiiOf, nodeTransform, arrowShape, hitTest, lineBetween, lineShape, polygonShape, starShape, isDrawnVector, vectorMarkerDefs, vectorPaintAttrs, textFill, textFills, textStroke, textBaseline, textPlacement, textPathData, booleanGroupVector, lineSegments, adjustRuns, rangeColor, rangeHas, setRangeColor, setRangeStyle, measure, neighbourGaps, screenToWorld, shapeGeometry, shapeMarkup, unionBox, zoomAt, gradientAxis, starInnerDot, starRatioAt, arcParams, arcPoint, arcAt, dragArcStart, dragArcEnd, dragArcRatio, gradientCenterPoint, centerFromPoint, stopAt, stopPositionAt, withoutStop, type GradientLine } from "@farsha/canvas-engine";
import { smartQuote } from "../smart-quotes";
import { assetUrl, isImageFile } from "../images";
import { canTakeImageFill, fillShapeWithImage, placeMediaFile } from "../place-image";
import { isVideoFile, videoUrl } from "../video";
import { useEditor, type Tool } from "../store";
import { canvasMeasure, fitText } from "../text-layout";
import { gridSnapLines } from "../grid-snap";
import { isFarshaFileName, maybeFarshaDragItem } from "../farsha-file";
import { openLocalFile } from "../local-file";
import { nearestFrame } from "../actions";
import { connectorPath, connectorsIn } from "../prototype";
import { loadDefaults, withDefaults } from "../defaults";
import { nextLayerName, renamedWithText } from "../layer-names";


type Drag =
  | { kind: "pan"; sx: number; sy: number; vx: number; vy: number }
  | { kind: "move"; wx: number; wy: number; origins: Record<string, { x: number; y: number }>; startBox?: Box; targets: Box[]; copied?: boolean }
  | { kind: "resize"; id: string; corner: Handle; wx: number; wy: number; box: Box; flipX: boolean; flipY: boolean; offset: { x: number; y: number }; targets: Box[]; rotation: number }
  | { kind: "multiresize"; corner: Handle; wx: number; wy: number; box: Box; items: GroupItem[] }
  | { kind: "multirotate"; wx: number; wy: number; items: TurnItem[]; cx: number; cy: number; start: number }
  | { kind: "gradient"; id: string; index: number; wx: number; wy: number; cx: number; cy: number }
  | { kind: "spacing"; id: string; side: SpacingSide; horizontal: boolean; start: { top: number; right: number; bottom: number; left: number; gap: number }; wx: number; wy: number }
  | { kind: "radius"; id: string; corner: Corner; box: Box; radii: [number, number, number, number]; wx: number; wy: number }
  | { kind: "arc"; id: string; part: "start" | "end" | "ratio"; box: Box; params: { start: number; sweep: number; ratio: number }; wx: number; wy: number }
  | { kind: "starratio"; id: string; box: Box; points: number; wx: number; wy: number }
  | { kind: "gradientcenter"; id: string; fill: number; wx: number; wy: number }
  | { kind: "gradientstop"; id: string; fill: number; stop: number; line: GradientLine; wx: number; wy: number }
  | { kind: "draw"; id: string; wx: number; wy: number; px: number; py: number }
  | { kind: "scale"; id: string; corner: Handle; wx: number; wy: number; box: Box; snapshot: DesignNode[] }
  | { kind: "rotate"; id: string; wx: number; wy: number; cx: number; cy: number; start: number; base: number }
  | { kind: "line"; id: string; wx: number; wy: number; px: number; py: number; arrow: boolean }
  | { kind: "marquee"; wx: number; wy: number; additive: boolean; base: string[] };

const CREATE: Partial<Record<Tool, NodeType>> = { section: "FRAME", slice: "RECTANGLE", frame: "FRAME", rect: "RECTANGLE", ellipse: "ELLIPSE", text: "TEXT", line: "VECTOR", arrow: "VECTOR", polygon: "VECTOR", star: "VECTOR" };
const NAMES: Partial<Record<Tool, string>> = { section: "Section", slice: "Slice", frame: "Frame", rect: "Rectangle", ellipse: "Ellipse", text: "Text", line: "Line", arrow: "Arrow", polygon: "Polygon", star: "Star" };

/** Starting geometry and paint of the vector tools: lines are stroked, polygons and stars are filled grey. */
function vectorStart(tool: Tool): Record<string, unknown> {
  const black = [{ type: "SOLID", color: "#000000", opacity: 1 }];
  const grey = [{ type: "SOLID", color: "#d9d9d9", opacity: 1 }];
  if (tool === "line") return { ...lineShape(1), fills: [], strokes: black, strokeWidth: 1 };
  if (tool === "arrow") return { ...arrowShape(1), fills: [], strokes: black, strokeWidth: 1 };
  return { ...(tool === "star" ? starShape() : polygonShape()), ...startShapeParams(tool === "star" ? "STAR" : "POLYGON"), fills: grey, strokes: [], strokeWidth: 1 };
}
const ACCENT = "#0d99ff";
/** Main components and instances are outlined in purple, like Figma. */
const COMPONENT_ACCENT = "#9747ff";
const accentOf = (n: DesignNode | undefined): string => (n && n.type === "FRAME" && (n.isComponent || n.componentId) ? COMPONENT_ACCENT : ACCENT);

const solid = (color: string) => [{ type: "SOLID" as const, color, opacity: 1 }];
const fillOf = (n: DesignNode) => {
  const p = "fills" in n ? n.fills?.[0] : undefined;
  return p ? { color: paintColor(p), opacity: p.opacity } : { color: "none", opacity: 1 };
};
const blendStyle = (n: DesignNode) => {
  const m = cssBlendMode(n.blendMode);
  if (m) return { mixBlendMode: m as "multiply" };
  return isolatesBlend(n) ? { isolation: "isolate" as const } : undefined;
};
const fxUrl = (n: DesignNode) => {
  const fx = effectsFilter(n);
  return fx ? `url(#${fx.id})` : undefined;
};
const fxDefs = (n: DesignNode) => {
  const fx = effectsFilter(n);
  const blur = backgroundBlurOf(n);
  const radii = cornerRadiiOf(n);
  return (
    <>
      {fx ? <defs dangerouslySetInnerHTML={{ __html: fx.markup }} /> : null}
      {blur > 0 && n.width > 0 && n.height > 0 && (
        <foreignObject x={0} y={0} width={n.width} height={n.height} pointerEvents="none">
          <div style={{ width: "100%", height: "100%", backdropFilter: `blur(${blur}px)`, WebkitBackdropFilter: `blur(${blur}px)`, background: glassLightOf(n) ? `rgba(255,255,255,${glassLightOf(n) * 0.35})` : undefined, boxShadow: glassLightOf(n) ? "inset 0 0 0 1px rgba(255,255,255,0.35)" : undefined, borderRadius: n.type === "ELLIPSE" ? "50%" : radii ? radii.map((r) => `${r}px`).join(" ") : 0 }} />
        </foreignObject>
      )}
    </>
  );
};

const intersects = (a: Box, b: Box) =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

export function Canvas() {
  const { doc, pageId, selection, select, viewport, setViewport, tool, setTool, devMode, viewer, setMenu } = useEditor();
  const signedIn = useEditor((s) => s.drive.user !== null);
  const editingPath = useEditor((s) => s.editingPath);
  const pixelGrid = useEditor((s) => s.pixelGrid);
  const outlines = useEditor((s) => s.outlines);
  const view = useEditor((s) => s.view);
  const prototypeMode = useEditor((s) => s.prototypeMode);
  const spellCheck = useEditor((s) => s.prefs.spellCheck);
  const smartQuotes = useEditor((s) => s.prefs.smartQuotes);
  const hoverHighlight = useEditor((s) => s.prefs.hoverHighlight);
  const showDimensions = useEditor((s) => s.prefs.showDimensions);
  const hideUiWhileChanging = useEditor((s) => s.prefs.hideUiWhileChanging);
  const rightPanMoved = useRef(false);
  useEditor((s) => s.version);
  const drag = useRef<Drag | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [dragGaps, setDragGaps] = useState<ReturnType<typeof neighbourGaps>>([]);
  const svgRef = useRef<SVGSVGElement>(null);
  const pendingEdit = useRef<string | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [marquee, setMarquee] = useState<Box | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  // Figma: leaving the editor with no words in the text removes the layer
  const wasEditing = useRef<string | null>(null);
  // the text layer the Text tool just made: leaving it empty takes it back out of the history too, so Undo does not bring an empty layer back
  const freshText = useRef<string | null>(null);
  useEffect(() => {
    const prev = wasEditing.current;
    wasEditing.current = editing;
    if (prev && prev !== editing) {
      const st = useEditor.getState();
      const n = st.doc.getNode(prev);
      if (n?.type === "TEXT" && n.characters.trim() === "") {
        st.doc.stopCapturing();
        if (freshText.current === prev) {
          for (let i = 0; i < 50 && st.doc.hasNode(prev) && st.doc.canUndo(); i++) st.doc.undo();
          if (st.doc.hasNode(prev)) st.doc.deleteNode(prev);
        } else st.doc.deleteNode(prev);
        freshText.current = null;
        st.doc.stopCapturing();
        if (st.selection.includes(prev)) st.select(st.selection.filter((id) => id !== prev));
      }
    }
  }, [editing]);
  // Enter on a selected text layer (handled in App) asks the canvas to open the text editor
  useEffect(() => {
    const onEdit = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (typeof id === "string" && useEditor.getState().doc.getNode(id)?.type === "TEXT") setEditing(id);
    };
    window.addEventListener("farsha:edit-text", onEdit);
    return () => window.removeEventListener("farsha:edit-text", onEdit);
  }, []);
  const editRef = useRef<HTMLTextAreaElement | null>(null);
  const movePoint = useRef<{ x: number; y: number } | null>(null);
  const [editSel, setEditSel] = useState<[number, number]>([0, 0]);
  const [altDown, setAltDown] = useState(false);
  const [changing, setChanging] = useState(false);
  const z = viewport.zoom;

  // Selecting something else ends the point editing of a pen path.
  useEffect(() => {
    if (editingPath && selection[0] !== editingPath) useEditor.getState().setEditingPath(null);
  }, [editingPath, selection]);

  // Holding Alt shows distances between the selection and the hovered layer (Figma redlines).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Alt") return;
      e.preventDefault(); // keep the browser menu bar from stealing focus on Alt release
      setAltDown(e.type === "keydown");
    };
    const clear = () => setAltDown(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", clear);
    };
  }, []);

  const world = (e: { clientX: number; clientY: number }) => {
    const r = svgRef.current!.getBoundingClientRect();
    return screenToWorld(viewport, e.clientX - r.left, e.clientY - r.top);
  };

  // Click target: the whole group, unless a layer inside that group is already selected (then its siblings are reachable).
  const pick = (x: number, y: number) => {
    const outer = hitTest(doc, pageId, x, y);
    const s = selection[0] ? doc.getNode(selection[0]) : undefined;
    if (outer?.type === "GROUP" && s?.parentId && s.id !== outer.id && doc.isAncestor(outer.id, s.id)) {
      let cur: DesignNode | undefined = hitTest(doc, pageId, x, y, true);
      while (cur && cur.parentId !== s.parentId) cur = cur.parentId ? doc.getNode(cur.parentId) : undefined;
      if (cur) return cur;
    }
    return outer;
  };

  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    // a right-button drag that panned the canvas does not open the menu
    if (rightPanMoved.current) {
      rightPanMoved.current = false;
      return;
    }
    openContextMenu(e);
  };

  /** Select what is under the pointer (when it is outside the selection) and open the right-click menu there. */
  const openContextMenu = (e: { clientX: number; clientY: number; shiftKey: boolean; target: EventTarget | null }) => {
    const w = world(e);
    const labelId = (e.target as SVGElement).dataset?.labelId;
    const hit = labelId ? doc.getNode(labelId) : pick(w.x, w.y);
    // Like Figma: right-clicking a layer outside the selection selects it first.
    if (hit && !selection.includes(hit.id)) select([hit.id]);
    else if (!hit && !e.shiftKey) select([]);
    setMenu({ x: e.clientX, y: e.clientY, wx: w.x, wy: w.y });
  };

  const onPointerDown = (e: PointerEvent) => {
    // capture on the canvas itself: the element under the pointer can be re-rendered (and removed) while a drag is going on
    (svgRef.current ?? (e.target as Element)).setPointerCapture?.(e.pointerId);
    setEditing(null);
    const w = world(e);
    if (e.button === 1 || spaceDown || tool === "hand" || (e.button === 2 && useEditor.getState().prefs.rightDragPan)) {
      rightPanMoved.current = false;
      drag.current = { kind: "pan", sx: e.clientX, sy: e.clientY, vx: viewport.x, vy: viewport.y };
      return;
    }
    if (e.button === 0 && e.ctrlKey && useEditor.getState().prefs.ctrlClickMenu) {
      // Preferences > Ctrl+click opens right-click menus (what Ctrl+click does on a Mac)
      e.preventDefault();
      openContextMenu(e);
      return;
    }
    if (tool === "comment" && !viewer) {
      // the Comment tool drops a pin where you click and opens the box for the text
      useEditor.getState().setActiveComment({ draft: { x: w.x, y: w.y } });
      return;
    }
    const el = e.target as SVGElement;
    if (devMode) {
      // Inspect only: selecting never modifies the design.
      const labelTarget = el.dataset.labelId;
      const hit = labelTarget ? doc.getNode(labelTarget) : pick(w.x, w.y);
      select(hit ? [hit.id] : []);
      return;
    }
    if (el.dataset.gradient && selection[0]) {
      // Dragging the gradient handle turns the gradient: the angle is where the pointer is, seen from the middle of the layer
      const abs = doc.absoluteBox(selection[0]);
      const node = doc.getNode(selection[0]);
      const paint = node && "fills" in node && Array.isArray(node.fills) ? node.fills[Number(el.dataset.gradient)] : undefined;
      if (abs) {
        const o = paint?.type === "GRADIENT_ANGULAR" ? gradientCenterPoint(paint, abs) : { x: abs.x + abs.width / 2, y: abs.y + abs.height / 2 };
        doc.stopCapturing();
        drag.current = { kind: "gradient", id: selection[0], index: Number(el.dataset.gradient), wx: w.x, wy: w.y, cx: o.x, cy: o.y };
      }
      return;
    }
    if (el.dataset.starHandle && selection[0]) {
      // Dragging the dot of a star changes how deep its points are
      const n = doc.getNode(selection[0]);
      const box = doc.absoluteBox(selection[0]);
      if (n?.type === "VECTOR" && n.shapeKind === "STAR" && box) {
        doc.stopCapturing();
        drag.current = { kind: "starratio", id: n.id, box, points: n.shapeSides ?? 5, wx: w.x, wy: w.y };
      }
      return;
    }
    if (el.dataset.arcHandle && selection[0]) {
      // Dragging a dot of an ellipse changes its arc: the start, the end or the inner ratio
      const n = doc.getNode(selection[0]);
      const box = doc.absoluteBox(selection[0]);
      if (n?.type === "ELLIPSE" && box) {
        doc.stopCapturing();
        drag.current = { kind: "arc", id: n.id, part: el.dataset.arcHandle as "start" | "end" | "ratio", box, params: arcParams(n), wx: w.x, wy: w.y };
      }
      return;
    }
    if (el.dataset.cornerRadius && selection[0]) {
      // Dragging a dot inside a corner changes the corner radius (Alt: only that corner)
      const n = doc.getNode(selection[0]);
      const box = doc.absoluteBox(selection[0]);
      if (n && box && (n.type === "RECTANGLE" || n.type === "FRAME")) {
        doc.stopCapturing();
        drag.current = { kind: "radius", id: n.id, corner: Number(el.dataset.cornerRadius) as Corner, box, radii: cornerRadiiOf(n) ?? [0, 0, 0, 0], wx: w.x, wy: w.y };
      }
      return;
    }
    if (el.dataset.spacingHandle && selection[0]) {
      // Dragging a handle of an auto layout frame changes its padding or gap
      const n = doc.getNode(selection[0]);
      if (n?.type === "FRAME" && n.layoutMode) {
        doc.stopCapturing();
        drag.current = { kind: "spacing", id: n.id, side: el.dataset.spacingHandle as SpacingSide, horizontal: n.layoutMode === "HORIZONTAL", start: { top: n.paddingTop ?? 0, right: n.paddingRight ?? 0, bottom: n.paddingBottom ?? 0, left: n.paddingLeft ?? 0, gap: n.itemSpacing ?? 0 }, wx: w.x, wy: w.y };
      }
      return;
    }
    if (el.dataset.gradientCenter && selection[0]) {
      // Dragging the dot in the middle of a radial gradient moves its centre
      doc.stopCapturing();
      drag.current = { kind: "gradientcenter", id: selection[0], fill: Number(el.dataset.gradientCenter), wx: w.x, wy: w.y };
      return;
    }
    if (el.dataset.gradientStop && selection[0]) {
      // Dragging a colour stop of a linear gradient slides it along the gradient line
      const [fill, stop] = el.dataset.gradientStop.split(":").map(Number) as [number, number];
      const node = doc.getNode(selection[0]);
      const abs = doc.absoluteBox(selection[0]);
      const fills = node && "fills" in node && Array.isArray(node.fills) ? node.fills : [];
      const paint = fills[fill];
      const line = abs && paint && paint.type !== "SOLID" && paint.type !== "IMAGE" ? gradientAxis(paint, abs) : null;
      if (line && e.altKey && paint && (paint.type === "GRADIENT_LINEAR" || paint.type === "GRADIENT_RADIAL")) {
        // Alt+click on a stop removes it (a gradient keeps two)
        const stops = withoutStop(paint.stops, stop);
        if (stops !== paint.stops) {
          doc.stopCapturing();
          doc.setStyle(selection[0], { fills: fills.map((f, i) => (i === fill ? { ...paint, stops } : f)) } as never);
          doc.stopCapturing();
        }
        return;
      }
      if (line) {
        doc.stopCapturing();
        drag.current = { kind: "gradientstop", id: selection[0], fill, stop, line, wx: w.x, wy: w.y };
      }
      return;
    }
    if (el.dataset.gradientLine && selection[0]) {
      // Clicking the gradient line adds a colour stop there (mixed from the stops around it) and starts dragging it
      const fill = Number(el.dataset.gradientLine);
      const node = doc.getNode(selection[0]);
      const abs = doc.absoluteBox(selection[0]);
      const fills = node && "fills" in node && Array.isArray(node.fills) ? node.fills : [];
      const paint = fills[fill];
      const line = abs && paint && paint.type !== "SOLID" && paint.type !== "IMAGE" ? gradientAxis(paint, abs) : null;
      if (abs && line && paint && (paint.type === "GRADIENT_LINEAR" || paint.type === "GRADIENT_RADIAL") && paint.stops.length < 16) {
        const position = stopPositionAt(line, w);
        const mixed = stopAt(paint.stops, position);
        if (mixed) {
          doc.stopCapturing();
          const stops = [...paint.stops, { position, color: mixed.color, opacity: mixed.opacity }];
          doc.setStyle(selection[0], { fills: fills.map((f, i) => (i === fill ? { ...paint, stops } : f)) } as never);
          drag.current = { kind: "gradientstop", id: selection[0], fill, stop: stops.length - 1, line, wx: w.x, wy: w.y };
        }
      }
      return;
    }
    if (el.dataset.rotate && selection.length > 1 && !viewer) {
      // Several layers turn together round the middle of the box that holds them
      const items = selection.map((id) => doc.getNode(id)).filter((n): n is NonNullable<typeof n> => !!n && !n.locked).map((n) => ({ id: n.id, x: n.x, y: n.y, width: n.width, height: n.height, rotation: n.rotation }));
      const union = unionBox(selection.map((id) => doc.absoluteBox(id)).filter((b): b is Box => !!b));
      if (union && items.length === selection.length && new Set(selection.map((id) => doc.getNode(id)?.parentId)).size === 1) {
        const cx = union.x + union.width / 2;
        const cy = union.y + union.height / 2;
        doc.stopCapturing();
        drag.current = { kind: "multirotate", wx: w.x, wy: w.y, items, cx, cy, start: Math.atan2(w.y - cy, w.x - cx) };
      }
      return;
    }
    if (el.dataset.rotate && selection[0]) {
      // Rotating: the angle between the pointer and the layer's centre decides the rotation.
      const node = doc.getNode(selection[0])!;
      const abs = doc.absoluteBox(node.id)!;
      const cx = abs.x + abs.width / 2;
      const cy = abs.y + abs.height / 2;
      doc.stopCapturing();
      drag.current = { kind: "rotate", id: node.id, wx: w.x, wy: w.y, cx, cy, start: Math.atan2(w.y - cy, w.x - cx), base: node.rotation };
      return;
    }
    const corner = el.dataset.corner as Handle | undefined;
    if (corner && selection.length > 1 && !viewer) {
      // Several layers: the box around them resizes and every layer follows it (layers must share a parent so their positions are comparable)
      const items = selection.map((id) => doc.getNode(id)).filter((n): n is NonNullable<typeof n> => !!n && !n.locked).map((n) => ({ id: n.id, x: n.x, y: n.y, width: n.width, height: n.height }));
      const box = groupBox(items);
      if (box && items.length === selection.length && new Set(selection.map((id) => doc.getNode(id)?.parentId)).size === 1) {
        doc.stopCapturing();
        drag.current = { kind: "multiresize", corner, wx: w.x, wy: w.y, box, items };
      }
      return;
    }
    if (corner && selection[0]) {
      const box = doc.getNode(selection[0])!;
      doc.stopCapturing();
      if (tool === "scale") {
        // the Scale tool grows the layer and everything in it; the layers are remembered as they were so each move starts from them
        drag.current = { kind: "scale", id: box.id, corner, wx: w.x, wy: w.y, box: { x: box.x, y: box.y, width: box.width, height: box.height }, snapshot: [box, ...doc.descendants(box.id)] };
        return;
      }
      // Smart guides while resizing: the box is in its parent's coordinates, the other layers and the parent frame are in canvas coordinates
      const abs = doc.absoluteBox(box.id);
      const parent = box.parentId ? doc.getNode(box.parentId) : undefined;
      const targets = (box.parentId ? doc.children(box.parentId) : [])
        .filter((n) => n.visible && n.id !== box.id)
        .map((n) => doc.absoluteBox(n.id))
        .filter((b): b is Box => !!b);
      const parentBox = parent && parent.type !== "PAGE" && parent.type !== "DOCUMENT" ? doc.absoluteBox(parent.id) : undefined;
      if (parentBox) targets.push(parentBox);
      drag.current = { kind: "resize", id: box.id, corner, wx: w.x, wy: w.y, box: { x: box.x, y: box.y, width: box.width, height: box.height }, flipX: !!box.flipX, flipY: !!box.flipY, offset: abs ? { x: abs.x - box.x, y: abs.y - box.y } : { x: 0, y: 0 }, targets, rotation: box.rotation };
      return;
    }
    const labelId = el.dataset.labelId;
    if ((tool === "select" || tool === "scale")) {
      const labelHit = labelId ? doc.getNode(labelId) : undefined;
      const hit = labelHit ? (labelHit.locked ? undefined : labelHit) : pick(w.x, w.y);
      if (!hit) {
        const base = e.shiftKey ? selection : [];
        if (!e.shiftKey) select([]);
        drag.current = { kind: "marquee", wx: w.x, wy: w.y, additive: e.shiftKey, base };
        return;
      }
      let next = selection;
      if (e.shiftKey) next = selection.includes(hit.id) ? selection.filter((i) => i !== hit.id) : [...selection, hit.id];
      else if (!selection.includes(hit.id)) next = [hit.id];
      select(next);
      if (next.includes(hit.id)) {
        doc.stopCapturing();
        // Figma: Alt+drag drags a copy and leaves the original where it was
        let copied = false;
        if (e.altKey && !viewer) {
          const copies = duplicateNodes(doc, next, 0, false, useEditor.getState().prefs.renameDuplicates);
          if (copies.length) {
            next = copies;
            copied = true;
            select(copies);
          }
        }
        const origins: Record<string, { x: number; y: number }> = {};
        for (const id of next) {
          const n = doc.getNode(id);
          if (n) origins[id] = { x: n.x, y: n.y };
        }
        // Smart guides: snap to the other layers in the same parent, and to the parent frame itself.
        const first = doc.getNode(next[0]!);
        const parent = first?.parentId ? doc.getNode(first.parentId) : undefined;
        const targets = (first?.parentId ? doc.children(first.parentId) : [])
          .filter((n) => n.visible && !next.includes(n.id))
          .map((n) => doc.absoluteBox(n.id))
          .filter((b): b is Box => !!b);
        const parentBox = parent && parent.type !== "PAGE" && parent.type !== "DOCUMENT" ? doc.absoluteBox(parent.id) : undefined;
        if (parentBox) targets.push(parentBox);
        const startBox = unionBox(next.map((id) => doc.absoluteBox(id)).filter((b): b is Box => !!b));
        drag.current = { kind: "move", wx: w.x, wy: w.y, origins, startBox, targets, copied };
      }
      return;
    }
    const type = CREATE[tool];
    if (!type) return;
    // Figma: clicking an existing text with the Text tool edits that text instead of starting another one
    if (tool === "text") {
      const existing = hitTest(doc, pageId, w.x, w.y, true);
      if (existing?.type === "TEXT" && !existing.locked) {
        select([existing.id]);
        setTool("select");
        pendingEdit.current = existing.id; // the editor opens on pointer up, after the click has moved the focus
        return;
      }
    }
    // Draw a new shape, positioned relative to the frame under the cursor (if any).
    const under = hitTest(doc, pageId, w.x, w.y);
    // sections always sit on the page itself
    const parentFrame = tool !== "section" ? nearestFrame(doc, under) : undefined;
    const pb = parentFrame ? (doc.absoluteBox(parentFrame.id) ?? { x: 0, y: 0 }) : { x: 0, y: 0 };
    doc.stopCapturing();
    const id = doc.createNode(type, {
      parentId: parentFrame?.id ?? pageId,
      props: withDefaults(type, {
        name: NAMES[tool] && tool !== "text" && tool !== "section" && tool !== "slice" ? nextLayerName(doc, NAMES[tool]!) : NAMES[tool],
        x: w.x - pb.x,
        y: w.y - pb.y,
        width: 1,
        height: 1,
        ...(tool === "text" ? { fills: solid("#111111"), characters: "" } : {}),
        ...(tool === "slice" ? { isSlice: true, fills: [], strokes: [], strokeWidth: 0 } : {}),
        ...(tool === "section" ? { isSection: true, clipsContent: false, fills: solid("#eceef2") } : {}),
        ...(type === "VECTOR" ? vectorStart(tool) : {}),
        ...(tool === "line" || tool === "arrow" ? { height: 0 } : {}),
      }, tool === "section" || tool === "slice" ? null : loadDefaults()),
    });
    if (tool === "text") freshText.current = id;
    drag.current = tool === "line" || tool === "arrow" ? { kind: "line", id, wx: w.x, wy: w.y, px: pb.x, py: pb.y, arrow: tool === "arrow" } : { kind: "draw", id, wx: w.x, wy: w.y, px: pb.x, py: pb.y };
    select([id]);
  };

  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) {
      if ((tool === "select" || tool === "scale")) {
        const w = world(e);
        const labelId = (e.target as SVGElement).dataset.labelId;
        setHoverId(labelId ?? pick(w.x, w.y)?.id ?? null);
      }
      return;
    }
    if (d.kind === "pan") {
      if (e.buttons === 2 && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 3) rightPanMoved.current = true;
      setViewport({ ...viewport, x: d.vx + e.clientX - d.sx, y: d.vy + e.clientY - d.sy });
      return;
    }
    if (hideUiWhileChanging && !changing && (d.kind === "move" || d.kind === "resize" || d.kind === "rotate" || d.kind === "scale")) setChanging(true);
    const w = world(e);
    let dx = w.x - d.wx;
    let dy = w.y - d.wy;
    if (d.kind === "move") movePoint.current = w;
    if (d.kind === "move") {
      // Shift keeps the layers on one line
      if (e.shiftKey) ({ dx, dy } = lockAxis(dx, dy));
      let aligned = false;
      if (d.startBox && !e.ctrlKey && !e.metaKey && useEditor.getState().prefs.snapping) {
        const page = doc.getNode(pageId);
        const guideList = useEditor.getState().rulers && !useEditor.getState().guidesHidden && page?.type === "PAGE" ? (page.guides ?? []) : [];
        const grid = parentGridLines(Object.keys(d.origins)[0]);
        const snap = snapMove({ ...d.startBox, x: d.startBox.x + dx, y: d.startBox.y + dy }, d.targets, 5 / viewport.zoom, {
          xs: [...guideList.filter((g) => g.axis === "x").map((g) => g.position), ...grid.xs],
          ys: [...guideList.filter((g) => g.axis === "y").map((g) => g.position), ...grid.ys],
        });
        dx += snap.dx;
        dy += snap.dy;
        setGuides(snap.guides);
        aligned = snap.guides.length > 0;
      } else setGuides([]);
      if (d.startBox && d.targets.length > 0) setDragGaps(neighbourGaps({ ...d.startBox, x: d.startBox.x + dx, y: d.startBox.y + dy }, d.targets));
      // Snap to pixel grid: the first layer lands on a whole pixel (the others keep their distance to it), unless a smart guide already holds it
      const first = Object.values(d.origins)[0];
      if (first && !aligned && !e.ctrlKey && !e.metaKey && useEditor.getState().prefs.pixelSnap) ({ dx, dy } = snapMoveToPixels(first, { dx, dy }));
      // A layer inside an auto layout frame is reordered by dragging instead of being moved: it takes the slot the pointer is over
      let reordering = false;
      const draggedIds = Object.keys(d.origins);
      const dragged = draggedIds.length === 1 ? doc.getNode(draggedIds[0]!) : undefined;
      const layoutParent = dragged?.parentId ? doc.getNode(dragged.parentId) : undefined;
      if (dragged && layoutParent?.type === "FRAME" && (layoutParent.layoutMode === "HORIZONTAL" || layoutParent.layoutMode === "VERTICAL") && dragged.layoutPositioning !== "ABSOLUTE") {
        const horizontal = layoutParent.layoutMode === "HORIZONTAL";
        const order = doc.children(layoutParent.id).map((c) => c.id);
        const others = doc.children(layoutParent.id).filter((c) => c.id !== dragged.id && c.visible && c.layoutPositioning !== "ABSOLUTE");
        const centres = others.map((c) => {
          const b = doc.absoluteBox(c.id);
          return b ? (horizontal ? b.x + b.width / 2 : b.y + b.height / 2) : 0;
        });
        const slot = insertionIndex(centres, horizontal ? w.x : w.y);
        const target = reorderTarget(order, dragged.id, others.map((c) => c.id), slot);
        if (target !== null) doc.reorderNode(dragged.id, target);
        reordering = true;
      }
      if (!reordering) for (const [id, o] of Object.entries(d.origins)) doc.setPosition(id, o.x + dx, o.y + dy);
    } else if (d.kind === "rotate") {
      const turned = ((Math.atan2(w.y - d.cy, w.x - d.cx) - d.start) * 180) / Math.PI;
      const next = d.base + turned;
      doc.rotateNode(d.id, e.shiftKey ? Math.round(next / 15) * 15 : Math.round(next * 10) / 10);
    } else if (d.kind === "scale") {
      const next = resizeBox(d.box, d.corner, dx, dy, { keepRatio: true, fromCenter: e.altKey });
      doc.patchNodes(buildScaleUpdates(d.snapshot, next));
    } else if (d.kind === "multirotate") {
      const raw = ((Math.atan2(w.y - d.cy, w.x - d.cx) - d.start) * 180) / Math.PI;
      const turned = e.shiftKey ? Math.round(raw / 15) * 15 : raw;
      doc.patchNodes(rotateGroup(d.items, turned));
    } else if (d.kind === "gradient") {
      const node = doc.getNode(d.id);
      if (node && "fills" in node && Array.isArray(node.fills)) {
        const raw = (Math.atan2(w.y - d.cy, w.x - d.cx) * 180) / Math.PI;
        const snapped = e.shiftKey ? Math.round(raw / 15) * 15 : Math.round(raw * 10) / 10;
        const angle = ((snapped % 360) + 360) % 360;
        doc.setStyle(d.id, { fills: node.fills.map((f, i) => (i === d.index && f.type !== "SOLID" && f.type !== "IMAGE" ? { ...f, angle } : f)) } as never);
      }
    } else if (d.kind === "starratio") {
      const node = doc.getNode(d.id);
      if (node?.type === "VECTOR" && node.shapeKind === "STAR") {
        const ratio = starRatioAt(d.points, [((w.x - d.box.x) / (d.box.width || 1)) * 100, ((w.y - d.box.y) / (d.box.height || 1)) * 100]);
        doc.patchNodes({ [d.id]: polygonPatch("STAR", d.points, ratio, node.shapeRadius ?? 0) });
      }
    } else if (d.kind === "arc") {
      const at = arcAt(d.box, w);
      const snap = (v: number) => (e.shiftKey ? Math.round(v / 15) * 15 : v);
      if (d.part === "start") {
        const r = dragArcStart(d.params, snap(at.angle));
        doc.setStyle(d.id, { arcStart: r.start, arcSweep: r.sweep } as never);
      } else if (d.part === "end") doc.setStyle(d.id, { arcSweep: dragArcEnd(d.params, snap(at.angle)) } as never);
      else doc.setStyle(d.id, { arcRatio: dragArcRatio(at.fraction) } as never);
    } else if (d.kind === "radius") {
      const r = draggedRadius(d.box, d.corner, d.radii[d.corner], { x: d.wx, y: d.wy }, w);
      doc.setStyle(d.id, (e.altKey ? { cornerRadii: withCornerRadius(d.radii, d.corner, r) } : { cornerRadius: r, cornerRadii: null }) as never);
    } else if (d.kind === "spacing") {
      // along the band's axis; padding grows away from the frame edge
      const delta = d.side === "gap" ? (d.horizontal ? dx : dy) : d.side === "top" ? dy : d.side === "bottom" ? -dy : d.side === "left" ? dx : -dx;
      doc.setStyle(d.id, spacingDrag(d.side, d.start, delta, { alt: e.altKey, shift: e.shiftKey }) as never);
    } else if (d.kind === "gradientcenter") {
      const node = doc.getNode(d.id);
      const abs = doc.absoluteBox(d.id);
      if (abs && node && "fills" in node && Array.isArray(node.fills)) {
        const c = centerFromPoint(abs, w, e.shiftKey ? 0 : 6 / viewport.zoom);
        doc.setStyle(d.id, { fills: node.fills.map((f, i) => (i === d.fill && (f.type === "GRADIENT_RADIAL" || f.type === "GRADIENT_ANGULAR" || f.type === "GRADIENT_DIAMOND") ? { ...f, ...c } : f)) } as never);
      }
    } else if (d.kind === "gradientstop") {
      const node = doc.getNode(d.id);
      if (node && "fills" in node && Array.isArray(node.fills)) {
        let position = stopPositionAt(d.line, w);
        if (e.shiftKey) position = Math.round(position * 20) / 20;
        doc.setStyle(d.id, {
          fills: node.fills.map((f, i) => (i === d.fill && (f.type === "GRADIENT_LINEAR" || f.type === "GRADIENT_RADIAL") ? { ...f, stops: f.stops.map((s, j) => (j === d.stop ? { ...s, position } : s)) } : f)),
        } as never);
      }
    } else if (d.kind === "multiresize") {
      const to = resizeBox(d.box, d.corner, dx, dy, { keepRatio: e.shiftKey, fromCenter: e.altKey });
      const next = resizeGroup(d.items, d.box, to);
      for (const [id, box] of Object.entries(next)) {
        const before = d.items.find((i) => i.id === id)!;
        doc.resizeNode(id, box);
        const node = doc.getNode(id);
        if (node?.type === "TEXT") {
          if (box.height !== before.height) doc.setText(id, { textAutoResize: "NONE" });
          else if (box.width !== before.width && (node.textAutoResize ?? "WIDTH_AND_HEIGHT") === "WIDTH_AND_HEIGHT") doc.setText(id, { textAutoResize: "HEIGHT" });
          fitText(doc, id);
        }
      }
    } else if (d.kind === "resize") {
      // Shift keeps the ratio (so does a layer with locked proportions), Alt resizes from the centre (Figma).
      const locked = !!doc.getNode(d.id)?.lockAspect;
      const opts = { keepRatio: e.shiftKey || locked, fromCenter: e.altKey };
      const flipping = useEditor.getState().prefs.flipWhileResizing && !d.rotation;
      // A turned layer grows along its own sides with the opposite corner fixed on the canvas; it does not flip or snap while turned
      const turned = d.rotation
        ? { box: resizeRotatedBox(d.box, d.corner, dx, dy, d.rotation, opts), flipX: false, flipY: false }
        : flipping
          ? resizeBoxFlip(d.box, d.corner, dx, dy, opts)
          : { box: resizeBox(d.box, d.corner, dx, dy, opts), flipX: false, flipY: false };
      let next = turned.box;
      // Edges snap to other layers and ruler guides unless Ctrl is held; not while the ratio is kept, resizing from the centre, or flipping
      if (!e.ctrlKey && !e.metaKey && useEditor.getState().prefs.snapping && !opts.keepRatio && !opts.fromCenter && !turned.flipX && !turned.flipY && !doc.getNode(d.id)?.rotation) {
        const page = doc.getNode(pageId);
        const guideList = useEditor.getState().rulers && !useEditor.getState().guidesHidden && page?.type === "PAGE" ? (page.guides ?? []) : [];
        const grid = parentGridLines(d.id);
        const snapped = snapResize({ x: next.x + d.offset.x, y: next.y + d.offset.y, width: next.width, height: next.height }, d.corner, d.targets, 5 / viewport.zoom, {
          xs: [...guideList.filter((g) => g.axis === "x").map((g) => g.position), ...grid.xs],
          ys: [...guideList.filter((g) => g.axis === "y").map((g) => g.position), ...grid.ys],
        });
        next = { x: snapped.box.x - d.offset.x, y: snapped.box.y - d.offset.y, width: snapped.box.width, height: snapped.box.height };
        setGuides(snapped.guides);
      } else setGuides([]);
      if (!e.ctrlKey && !e.metaKey && useEditor.getState().prefs.pixelSnap && !turned.flipX && !turned.flipY && !doc.getNode(d.id)?.rotation && !(opts.keepRatio && !locked)) next = snapBoxToPixels(next);
      doc.resizeNode(d.id, next);
      setDragGaps(doc.getNode(d.id)?.rotation ? [] : neighbourGaps({ x: next.x + d.offset.x, y: next.y + d.offset.y, width: next.width, height: next.height }, d.targets));
      if (flipping) {
        const now = doc.getNode(d.id);
        const wantX = d.flipX !== turned.flipX;
        const wantY = d.flipY !== turned.flipY;
        if (now && (!!now.flipX !== wantX || !!now.flipY !== wantY)) doc.setStyle(d.id, { flipX: wantX, flipY: wantY });
      }
      const node = doc.getNode(d.id);
      if (node?.type === "TEXT") {
        // Figma: dragging the width gives auto height, dragging the height gives a fixed box.
        if (next.height !== d.box.height) doc.setText(d.id, { textAutoResize: "NONE" });
        else if (next.width !== d.box.width && (node.textAutoResize ?? "WIDTH_AND_HEIGHT") === "WIDTH_AND_HEIGHT") doc.setText(d.id, { textAutoResize: "HEIGHT" });
        fitText(doc, d.id);
      }
    } else if (d.kind === "line") {
      placeLine(d, w.x, w.y, e.shiftKey);
    } else if (d.kind === "draw") {
      const raw = drawBox({ x: d.wx, y: d.wy }, w, { shift: e.shiftKey, alt: e.altKey });
      const drawn = { x: raw.x - d.px, y: raw.y - d.py, width: raw.width, height: raw.height };
      doc.resizeNode(d.id, !e.ctrlKey && !e.metaKey && useEditor.getState().prefs.pixelSnap ? snapBoxToPixels(drawn) : drawn);
    } else {
      const box = { x: Math.min(d.wx, w.x), y: Math.min(d.wy, w.y), width: Math.abs(dx), height: Math.abs(dy) };
      setMarquee(box);
      const hits = doc
        .children(pageId)
        .filter((n) => n.visible && !n.locked && intersects(doc.absoluteBox(n.id)!, box))
        .map((n) => n.id);
      select(d.additive ? [...new Set([...d.base, ...hits])] : hits);
    }
  };

  /** Stretch a Line / Arrow from its start point to (x, y); Shift snaps the angle to 15 degrees. */
  const placeLine = (d: Extract<Drag, { kind: "line" }>, x: number, y: number, snap: boolean) => {
    const l = lineBetween(d.wx, d.wy, x, y, snap);
    doc.resizeNode(d.id, { x: l.x - d.px, y: l.y - d.py, width: l.length, height: 0 });
    doc.rotateNode(d.id, l.rotation);
    doc.setVector(d.id, d.arrow ? arrowShape(l.length) : lineShape(l.length));
  };

  const onPointerUp = () => {
    if (pendingEdit.current) {
      const id = pendingEdit.current;
      pendingEdit.current = null;
      if (doc.hasNode(id)) setEditing(id);
    }
    const d = drag.current;
    drag.current = null;
    setChanging(false);
    setMarquee(null);
    setGuides([]);
    setDragGaps([]);
    if (!d || d.kind === "pan" || d.kind === "marquee") return;
    if (d.kind === "move") {
      // Let go over another frame (or over empty canvas): the layers move into that frame (or out to the page), keeping their place on the canvas
      const at = movePoint.current;
      movePoint.current = null;
      if (d.copied) {
        // remember how far the Alt+drag copies went, so Ctrl+D repeats it
        const ids = Object.keys(d.origins);
        const n = doc.getNode(ids[0]!);
        const o = d.origins[ids[0]!];
        if (n && o) rememberCopyMove(ids, { x: Math.round((n.x - o.x) * 100) / 100, y: Math.round((n.y - o.y) * 100) / 100 });
      }
      if (at && !viewer && Math.hypot(at.x - d.wx, at.y - d.wy) > 4 / viewport.zoom) dropInto(doc, pageId, Object.keys(d.origins), at);
    }
    if (d.kind === "line") {
      // A plain click makes a 100 px line.
      if (doc.getNode(d.id)!.width < 4) placeLine(d, d.wx + 100, d.wy, false);
      if (!useEditor.getState().prefs.keepTool) setTool("select");
    }
    if (d.kind === "draw") {
      const n = doc.getNode(d.id)!;
      if (n.width < 4 && n.height < 4) {
        doc.resizeNode(d.id, n.type === "TEXT" ? { width: 120, height: 24 } : { width: 100, height: 100 });
      }
      // text always goes back to Move because it opens the editor
      if (n.type === "TEXT" || !useEditor.getState().prefs.keepTool) setTool("select");
      if (n.type === "TEXT") {
        // Figma: a click makes auto-width text, dragging a box makes auto-height text.
        if (n.width >= 4 || n.height >= 4) doc.setText(d.id, { textAutoResize: "HEIGHT" });
        fitText(doc, d.id);
        setEditing(d.id);
      }
    }
    doc.stopCapturing();
  };

  /** Layout grid lines of the frame a layer sits in, when that frame shows grids (layers snap to column and row edges). */
  const parentGridLines = (layerId: string | undefined) => {
    const parentId = layerId ? doc.getNode(layerId)?.parentId : undefined;
    const parent = parentId ? doc.getNode(parentId) : undefined;
    const box = parentId ? doc.absoluteBox(parentId) : undefined;
    return parent?.type === "FRAME" && box ? gridSnapLines(parent.layoutGrids, box) : { xs: [], ys: [] };
  };

  // Drop image files from the desktop or another tab onto the canvas.
  const dropFiles = (e: React.DragEvent) => [...e.dataTransfer.files].filter((f) => isImageFile(f) || isVideoFile(f));
  const onDragOver = (e: React.DragEvent) => {
    if (viewer || devMode) return;
    if (e.dataTransfer.types.includes(COMPONENT_DRAG)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      return;
    }
    if ([...e.dataTransfer.items].some((i) => maybeFarshaDragItem(i) || (i.kind === "file" && (i.type.startsWith("image/") || i.type.startsWith("video/"))))) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    }
  };
  const onDrop = (e: React.DragEvent) => {
    if (viewer || devMode) return;
    const componentId = e.dataTransfer.getData(COMPONENT_DRAG);
    if (componentId) {
      // dragged from the Assets panel: an instance lands under the pointer, inside the frame it is dropped on
      e.preventDefault();
      const main = doc.getNode(componentId);
      if (main?.type !== "FRAME" || !main.isComponent) return;
      const w = world(e);
      const under = hitTest(doc, pageId, w.x, w.y);
      let frame = under?.type === "FRAME" ? under : undefined;
      // an instance cannot sit inside its own main component
      if (frame && (frame.id === componentId || doc.isAncestor(componentId, frame.id))) frame = undefined;
      const origin = frame ? (doc.absoluteBox(frame.id) ?? { x: 0, y: 0 }) : { x: 0, y: 0 };
      try {
        doc.stopCapturing();
        const inst = doc.createInstance(componentId, frame?.id ?? pageId, Math.round(w.x - origin.x - main.width / 2), Math.round(w.y - origin.y - main.height / 2));
        doc.stopCapturing();
        select([inst]);
      } catch (err) {
        useEditor.getState().showToast(err instanceof Error ? `Couldn't do that: ${err.message}` : "Couldn't do that");
      }
      return;
    }
    // a .farsha file dropped on the canvas opens as a separate working copy, like File > Open local file
    const farsha = [...e.dataTransfer.files].find((f) => isFarshaFileName(f.name));
    if (farsha) {
      e.preventDefault();
      void openLocalFile(farsha);
      return;
    }
    const files = dropFiles(e);
    if (!files.length) return;
    e.preventDefault();
    const w = world(e);
    const under = hitTest(doc, pageId, w.x, w.y);
    // one picture dropped on a shape fills it
    if (files.length === 1 && files[0]!.type.startsWith("image/") && under && !under.locked && canTakeImageFill(under.type) && !("videoAssetId" in under && under.videoAssetId)) {
      void fillShapeWithImage(files[0]!, under.id);
      return;
    }
    const frame = under?.type === "FRAME" ? under : undefined;
    const origin = frame ? (doc.absoluteBox(frame.id) ?? { x: 0, y: 0 }) : { x: 0, y: 0 };
    files.forEach((file, i) => void placeMediaFile(file, frame?.id ?? pageId, w.x - origin.x + i * 24, w.y - origin.y + i * 24));
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    if (devMode) return;
    // Double-clicking a frame's name above it renames it (the name box opens in the Layers list)
    const labelId = (e.target as SVGElement).dataset?.labelId;
    if (labelId && !viewer && doc.hasNode(labelId)) {
      const st = useEditor.getState();
      select([labelId]);
      st.setLeftTab("layers");
      st.setRenaming(labelId);
      return;
    }
    const w = world(e);
    const deep = hitTest(doc, pageId, w.x, w.y, true);
    if (!deep) return;
    // Double-clicking a group (or a layer inside one) enters it one level, like Figma.
    const s = selection[0];
    let target: DesignNode = deep;
    if (s && s !== deep.id && doc.isAncestor(s, deep.id)) {
      while (target.parentId && target.parentId !== s) target = doc.getNode(target.parentId)!;
    } else if (!s || s === deep.id) {
      target = deep;
    }
    select([target.id]);
    if (target.type === "TEXT") setEditing(target.id);
    else if (target.type === "VECTOR" && target.penPoints && !viewer) useEditor.getState().setEditingPath(target.id);
  };

  // React's onWheel is passive, so it cannot stop the browser from zooming the whole page on
  // Ctrl + wheel / trackpad pinch. A native non-passive listener can.
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: globalThis.WheelEvent) => {
      e.preventDefault();
      const { viewport: v, setViewport: set } = useEditor.getState();
      const r = el.getBoundingClientRect();
      const { wheelZoom, invertZoom } = useEditor.getState().prefs;
      if (e.ctrlKey || e.metaKey || wheelZoom) set(zoomAt(v, e.clientX - r.left, e.clientY - r.top, wheelZoomFactor(e.deltaY, invertZoom, e.ctrlKey || e.metaKey ? PINCH_STRENGTH : WHEEL_STRENGTH)));
      else set({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  /** Sibling layers bottom to top; a mask layer is not drawn and clips everything above it. */
  function renderChildren(all: DesignNode[]): ReactElement[] {
    const list = all.filter(inView);
    const at = list.findIndex((c) => c.isMask && c.visible);
    if (at < 0) return list.map(renderNode).filter((e): e is ReactElement => !!e);
    const mask = maskMarkup(list[at]!);
    return [
      ...list.slice(0, at).map(renderNode).filter((e): e is ReactElement => !!e),
      <mask key={mask.id} id={mask.id} maskUnits="userSpaceOnUse" x={-1e6} y={-1e6} width={2e6} height={2e6} dangerouslySetInnerHTML={{ __html: mask.inner }} />,
      <g key={`masked-${list[at]!.id}`} mask={`url(#${mask.id})`}>
        {renderChildren(list.slice(at + 1))}
      </g>,
    ];
  }

  // Layers outside the window are not drawn (a design with several large boards stays fast); hit-testing and
  // selection read the document, not the drawn elements.
  const svgBox = svgRef.current?.getBoundingClientRect();
  const winBox = svgBox && svgBox.width > 0 ? visibleWorld(viewport, svgBox.width, svgBox.height) : null;
  const inView = (n: DesignNode): boolean => {
    if (!winBox || n.isMask || selection.includes(n.id)) return true;
    const b = doc.absoluteBox(n.id);
    if (!b) return true;
    const pad = 400;
    return b.x + b.width + pad >= winBox.x && b.x - pad <= winBox.x + winBox.width && b.y + b.height + pad >= winBox.y && b.y - pad <= winBox.y + winBox.height;
  };

  const renderNode = (n: DesignNode): ReactElement | null => {
    if (!n.visible || n.isMask) return null;
    const { color } = fillOf(n);
    const transform = nodeTransform(n);
    const kids = renderChildren(doc.paintOrder(n.id));
    const video = n.type === "RECTANGLE" ? videoUrl(doc, n.videoAssetId) : undefined;
    if (video && n.type === "RECTANGLE") {
      // a video layer shows the first frame; it plays when the prototype is previewed
      return (
        <g key={n.id} transform={transform} opacity={n.opacity} style={blendStyle(n)} filter={fxUrl(n)}>
          {fxDefs(n)}
          <g dangerouslySetInnerHTML={{ __html: shapeMarkup(n, (id) => assetUrl(doc, id)) }} />
          <foreignObject x={0} y={0} width={n.width} height={n.height} pointerEvents="none">
            <video src={`${video}#t=0.1`} preload="metadata" muted playsInline style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", background: "#1e1e1e" }} />
          </foreignObject>
          <path d={`M${n.width / 2 - 10} ${n.height / 2 - 14}L${n.width / 2 + 14} ${n.height / 2}L${n.width / 2 - 10} ${n.height / 2 + 14}z`} fill="#fff" fillOpacity={0.85} pointerEvents="none" />
          {kids}
        </g>
      );
    }
    if (n.type === "ELLIPSE") {
      return (
        <g key={n.id} transform={transform} opacity={n.opacity} style={blendStyle(n)} filter={fxUrl(n)}>
          {fxDefs(n)}
          <g dangerouslySetInnerHTML={{ __html: shapeMarkup(n, (id) => assetUrl(doc, id)) }} />
          {kids}
        </g>
      );
    }
    if (n.type === "TEXT") {
      if (editing === n.id) return <g key={n.id} transform={transform} />;
      const pathD = textPathData(doc, n);
      if (pathD) {
        const pid = `tp-${n.id.replace(/[^A-Za-z0-9_-]/g, "_")}`;
        return (
          <g key={n.id} transform={transform} opacity={n.opacity} style={blendStyle(n)} filter={fxUrl(n)}>
            {fxDefs(n)}
            <defs>
              <path id={pid} d={pathD} fill="none" />
            </defs>
            <text letterSpacing={n.letterSpacing || undefined} fill={color} fontFamily={n.fontFamily} fontSize={n.fontSize} fontWeight={n.fontWeight} {...textFontStyle(n)} textAnchor={n.textAlign === "CENTER" ? "middle" : n.textAlign === "RIGHT" ? "end" : undefined}>
              <textPath href={`#${pid}`} startOffset={n.textAlign === "CENTER" ? "50%" : n.textAlign === "RIGHT" ? "100%" : undefined}>
                {layoutText(n, canvasMeasure).lines.join(" ")}
              </textPath>
            </text>
          </g>
        );
      }
      // several fills draw the text once per fill, bottom first
      const fills = textFills(n);
      const tf = textFill(n);
      const ts = textStroke(n);
      return (
        <g key={n.id} transform={transform} opacity={n.opacity} style={blendStyle(n)} filter={fxUrl(n)}>
          {fxDefs(n)}
          {fills.map((f, fi) => f.defs && <defs key={`defs-${fi}`} dangerouslySetInnerHTML={{ __html: f.defs }} />)}
          {ts?.defs && <defs dangerouslySetInnerHTML={{ __html: ts.defs }} />}
          {(fills.length > 1 ? fills : [{ defs: tf.defs, fill: tf.fill, opacity: 1 }]).map((f, fi) => (
            <text
              key={`fill-${fi}`}
              xmlSpace="preserve"
              x={textPlacement(n).x}
              textAnchor={textPlacement(n).anchor}
              direction={textPlacement(n).rtl ? "rtl" : undefined}
              unicodeBidi={textPlacement(n).rtl ? "plaintext" : undefined}
              y={textBaseline(n) + verticalTextOffset(n, layoutText(n, canvasMeasure).height)}
              letterSpacing={n.letterSpacing || undefined}
              fill={f.defs ? f.fill : fills.length > 1 ? f.fill : color}
              fillOpacity={fills.length > 1 && f.opacity !== 1 ? f.opacity : undefined}
            {...(ts ? { stroke: ts.stroke, strokeWidth: ts.width, strokeOpacity: ts.opacity !== 1 ? ts.opacity : undefined, strokeLinejoin: "round" as const, paintOrder: ts.behind ? "stroke" : undefined } : {})}
              fontFamily={n.fontFamily}
              fontSize={n.fontSize}
              fontWeight={n.fontWeight}
              {...textFontStyle(n)}
            >
              {(() => {
                const layout = layoutText(n, canvasMeasure);
                return layout.lines.flatMap((line, i) =>
                  lineSegments(line, layout.starts[i] ?? 0, n.runs).map((seg, j) => (
                    <tspan
                      key={`${i}-${j}`}
                      x={j === 0 ? textPlacement(n).x + (textPlacement(n).anchor === "start" && !textPlacement(n).rtl ? layout.indent[i] ?? 0 : 0) : undefined}
                      dy={j === 0 && i ? lineHeightPx(n) + (layout.lineGap[i] ?? 0) : undefined}
                      wordSpacing={layout.wordSpacing[i] || undefined}
                      fill={seg.color}
                      fontWeight={seg.bold ? 700 : undefined}
                      fontStyle={seg.italic ? "italic" : undefined}
                      textDecoration={seg.underline && seg.strikethrough ? "underline line-through" : seg.underline ? "underline" : seg.strikethrough ? "line-through" : undefined}
                    >
                      {seg.text}
                    </tspan>
                  )),
                );
              })()}
            </text>
          ))}
        </g>
      );
    }
    if (n.type === "IMAGE") {
      const href = assetUrl(doc, n.assetId);
      const clipId = `img-${n.id}`;
      return (
        <g key={n.id} transform={transform} opacity={n.opacity} style={blendStyle(n)} filter={fxUrl(n)}>
          {fxDefs(n)}
          {href ? (
            <>
              <clipPath id={clipId} dangerouslySetInnerHTML={{ __html: shapeGeometry(n, "") }} />
              <image href={href} width={n.width} height={n.height} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${clipId})`} />
            </>
          ) : (
            <g dangerouslySetInnerHTML={{ __html: shapeGeometry(n, ' fill="#e5e5e5"') }} />
          )}
        </g>
      );
    }
    if (n.type === "VECTOR") {
      // markup is one allow-listed shape element built by the SVG importer (see svg-import.ts)
      return (
        <g key={n.id} transform={transform} opacity={n.opacity} style={blendStyle(n)} filter={fxUrl(n)}>
          {fxDefs(n)}
          {isDrawnVector(n) ? (
            <svg width={n.width} height={Math.max(n.height, 0.001)} viewBox={n.viewBox} preserveAspectRatio="none" overflow="visible" dangerouslySetInnerHTML={{ __html: `<defs>${vectorMarkerDefs(n)}</defs><g ${vectorPaintAttrs(n)}>${n.markup}</g>` }} />
          ) : (
            <svg width={n.width} height={n.height} viewBox={n.viewBox} overflow="visible" dangerouslySetInnerHTML={{ __html: n.markup }} />
          )}
        </g>
      );
    }
    if (n.type === "GROUP") {
      // a live boolean group draws the combined outline of its children instead of the children
      const bv = booleanGroupVector(doc, n);
      if (bv) {
        const pseudo = { ...bv, id: n.id, type: "VECTOR" } as unknown as DesignNode;
        return (
          <g key={n.id} transform={transform} opacity={n.opacity} style={blendStyle(n)} filter={fxUrl(n)}>
            {fxDefs(n)}
            <g transform={`translate(${bv.x} ${bv.y})`}>
              <svg width={bv.width} height={Math.max(bv.height, 0.001)} viewBox={bv.viewBox} preserveAspectRatio="none" overflow="visible" dangerouslySetInnerHTML={{ __html: `<defs>${vectorMarkerDefs(pseudo)}</defs><g ${vectorPaintAttrs(pseudo)}>${bv.markup}</g>` }} />
            </g>
          </g>
        );
      }
    }
    const isFrame = n.type === "FRAME";
    return (
      <g key={n.id} transform={transform} opacity={n.opacity} style={blendStyle(n)} filter={fxUrl(n)}>
          {fxDefs(n)}
        <g dangerouslySetInnerHTML={{ __html: shapeMarkup(n, (id) => assetUrl(doc, id)) }} />
        {isFrame ? (
          <>
            {n.clipsContent === false ? (
              <g>{kids}</g>
            ) : (
              <>
                <clipPath id={`clip-${n.id}`} dangerouslySetInnerHTML={{ __html: shapeGeometry(n, "") }} />
                <g clipPath={`url(#clip-${n.id})`}>{kids}</g>
              </>
            )}
            {n.type === "FRAME" && !devMode && (n.layoutGrids ?? []).filter((g) => g.visible).map((g, gi) => (
              <g key={`grid-${gi}`} pointerEvents="none" fill={/^#[0-9a-fA-F]{3,8}$/.test(g.color) ? g.color : "#ff0000"} fillOpacity={Math.min(1, Math.max(0, Number(g.opacity) || 0.1))}>
                {gridRects(g, n.width, n.height).map((r, ri) => (
                  <rect key={ri} x={r.x} y={r.y} width={r.width} height={r.height} />
                ))}
              </g>
            ))}
          </>
        ) : (
          kids
        )}
      </g>
    );
  };

  const boxes = selection.map((id) => doc.absoluteBox(id)).filter((b): b is Box => !!b);
  const sel: Box | undefined = unionBox(boxes);
  const hoverBox = hoverHighlight && hoverId && !selection.includes(hoverId) ? doc.absoluteBox(hoverId) : undefined;
  // Measurements are an inspect feature: public view-only links don't get them.
  const canInspect = !viewer || (viewer === "inspect" && signedIn);
  const measurements = canInspect && altDown && sel && hoverBox ? measure(sel, hoverBox) : dragGaps;
  const RED = "#f24822";
  const hs = 8 / z;
  const sw = 1 / z;
  const editNode = editing ? doc.getNode(editing) : undefined;
  const editBox = editing ? doc.absoluteBox(editing) : undefined;

  const CURSORS: Record<Handle, string> = { n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize", nw: "nwse-resize", se: "nwse-resize", ne: "nesw-resize", sw: "nesw-resize" };
  const selNode = selection.length === 1 ? doc.getNode(selection[0]!) : undefined;
  const rotated = !!selNode && !!selNode.rotation;
  // Several layers of one parent, none locked or turned: the box around them gets resize handles
  const multiResizable =
    selection.length > 1 && !devMode && !viewer && new Set(selection.map((id) => doc.getNode(id)?.parentId)).size === 1 && selection.every((id) => { const n = doc.getNode(id); return !!n && !n.locked && !n.rotation; });
  // Several layers of one parent, none locked: they can be turned together
  const multiTurnable = selection.length > 1 && !devMode && !viewer && new Set(selection.map((id) => doc.getNode(id)?.parentId)).size === 1 && selection.every((id) => !doc.getNode(id)?.locked);
  // The handle of a gradient fill (the top one): a dot on the edge of the layer in the direction of the gradient
  const gradientHandle = (() => {
    if (!selNode || !sel || devMode || viewer || rotated || selNode.flipX || selNode.flipY || !("fills" in selNode) || !Array.isArray(selNode.fills)) return null;
    for (let i = selNode.fills.length - 1; i >= 0; i--) {
      const f = selNode.fills[i]!;
      if (f.type === "SOLID" || f.type === "IMAGE") continue;
      const a = (f.angle * Math.PI) / 180;
      const o = f.type === "GRADIENT_ANGULAR" ? gradientCenterPoint(f, sel) : { x: sel.x + sel.width / 2, y: sel.y + sel.height / 2 };
      return { index: i, type: f.type, ox: o.x, oy: o.y, x: o.x + (Math.cos(a) * sel.width) / 2, y: o.y + (Math.sin(a) * sel.height) / 2 };
    }
    return null;
  })();
  const corners: { c: Handle; x: number; y: number }[] = sel
    ? [
        { c: "nw", x: sel.x, y: sel.y },
        { c: "ne", x: sel.x + sel.width, y: sel.y },
        { c: "sw", x: sel.x, y: sel.y + sel.height },
        { c: "se", x: sel.x + sel.width, y: sel.y + sel.height },
      ]
    : [];

  const cursor = tool === "hand" || spaceDown ? "grab" : tool !== "select" && tool !== "scale" ? "crosshair" : "default";

  return (
    <main
      className="canvas"
      aria-label={`Design canvas, page ${doc.getNode(pageId)?.name ?? ""}. ${selection.length ? `${selection.length} ${selection.length === 1 ? "layer" : "layers"} selected.` : "Nothing selected."}`}
      style={{ cursor, background: doc.pageBackground(pageId) }}
      tabIndex={0}
      onKeyDown={(e) => e.code === "Space" && setSpaceDown(true)}
      onKeyUp={(e) => e.code === "Space" && setSpaceDown(false)}
    >
      <svg
        ref={svgRef}
        className="canvas__svg"
        onPointerDown={onPointerDown}
        onContextMenu={onContextMenu}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => setHoverId(null)}
        onDoubleClick={onDoubleClick}
        onDragOver={onDragOver}
        onDrop={onDrop}
      >
        <g className={`${outlines ? "canvas__outlines" : ""}${view.pixelPreview ? " canvas__pixel" : ""}`.trim() || undefined} transform={`translate(${viewport.x} ${viewport.y}) scale(${z})`}>
          {renderChildren(doc.children(pageId))}
          {showPixelGrid(pixelGrid, z) && (() => {
            const r = svgRef.current?.getBoundingClientRect();
            const v = visibleWorld(viewport, r?.width ?? 1200, r?.height ?? 800);
            return (
              <g pointerEvents="none">
                <defs>
                  <pattern id="pixel-grid" width={1} height={1} patternUnits="userSpaceOnUse">
                    <path d="M1 0H0V1" fill="none" stroke="#0d99ff" strokeOpacity={0.25} strokeWidth={1 / z} />
                  </pattern>
                </defs>
                <rect x={v.x} y={v.y} width={v.width} height={v.height} fill="url(#pixel-grid)" />
              </g>
            );
          })()}

          {prototypeMode && !viewer && (
            <g pointerEvents="none">
              <defs>
                <marker id="proto-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse">
                  <path d="M0 0L8 4L0 8z" fill="#7a5af8" />
                </marker>
              </defs>
              {connectorsIn(doc, pageId).map((c, i) => (
                <g key={`conn-${c.id}-${i}`}>
                  <circle cx={c.from.x} cy={c.from.y} r={4 / z} fill="#7a5af8" />
                  <path d={connectorPath(c)} fill="none" stroke="#7a5af8" strokeWidth={1.5 / z} markerEnd="url(#proto-arrow)" />
                </g>
              ))}
            </g>
          )}

          {view.frameOutlines &&
            doc
              .descendants(pageId)
              .filter((n) => n.type === "FRAME" && n.visible)
              .map((n) => {
                const abs = doc.absoluteBox(n.id) ?? n;
                return <rect key={`fo-${n.id}`} x={abs.x} y={abs.y} width={abs.width} height={abs.height} fill="none" stroke="#0d99ff" strokeOpacity={0.7} strokeWidth={1 / z} pointerEvents="none" />;
              })}
          {view.maskOutlines &&
            doc
              .descendants(pageId)
              .filter((n) => n.isMask)
              .map((n) => {
                const abs = doc.absoluteBox(n.id) ?? n;
                return <rect key={`mo-${n.id}`} x={abs.x} y={abs.y} width={abs.width} height={abs.height} fill="none" stroke="#9747ff" strokeWidth={1.5 / z} strokeDasharray={`${4 / z} ${3 / z}`} pointerEvents="none" />;
              })}
          {view.annotations &&
            doc
              .descendants(pageId)
              .filter((n) => n.visible && !!n.devNote)
              .map((n) => {
                const abs = doc.absoluteBox(n.id) ?? n;
                const label = n.devNote!.length > 40 ? `${n.devNote!.slice(0, 40)}…` : n.devNote!;
                const w = (label.length * 6.2 + 16) / z;
                return (
                  <g key={`an-${n.id}`} pointerEvents="none" transform={`translate(${abs.x} ${abs.y - 24 / z})`}>
                    <rect width={w} height={20 / z} rx={4 / z} fill="#fbbf24" />
                    <text x={8 / z} y={14 / z} fontSize={11 / z} fill="#1f2937">
                      {label}
                    </text>
                  </g>
                );
              })}
          {view.slices &&
            doc
              .descendants(pageId)
              .filter((n) => n.type === "RECTANGLE" && n.isSlice && n.visible)
            .map((n) => {
              const abs = doc.absoluteBox(n.id) ?? n;
              return <rect key={`slice-${n.id}`} x={abs.x} y={abs.y} width={abs.width} height={abs.height} fill="rgba(13,185,100,0.08)" stroke="#0db964" strokeWidth={1 / z} strokeDasharray={`${4 / z} ${3 / z}`} pointerEvents="none" />;
            })}

          {!devMode &&
            componentSetFrames(doc, pageId).map((f) => (
              <g key={`set-${f.setId}`} pointerEvents="none">
                <rect x={f.box.x} y={f.box.y} width={f.box.width} height={f.box.height} fill="none" stroke="#9747ff" strokeWidth={1 / z} strokeDasharray={`${6 / z} ${4 / z}`} rx={4 / z} />
                <text x={f.box.x} y={f.box.y - 6 / z} fontSize={11 / z} fill="#9747ff">
                  ❖ {f.name} · {f.count} variants
                </text>
              </g>
            ))}
          {[...doc.children(pageId).filter((n) => n.type === "FRAME"), ...doc.children(pageId).filter((n) => n.type === "FRAME" && n.isSection).flatMap((s) => doc.children(s.id).filter((c) => c.type === "FRAME"))]
            .filter((n) => n.visible)
            .map((n) => {
              const abs = doc.absoluteBox(n.id) ?? n;
              return (
              <text
                key={`label-${n.id}`}
                className="canvas__frame-label"
                data-label-id={n.id}
                x={abs.x}
                y={abs.y - (n.type === "FRAME" && n.isSection ? 8 : 6) / z}
                fontSize={(n.type === "FRAME" && n.isSection ? 14 : 11) / z}
                fontWeight={n.type === "FRAME" && n.isSection ? 700 : undefined}
                fill={selection.includes(n.id) ? accentOf(n) : n.type === "FRAME" && n.isSection ? "#4b5563" : "#8c8c8c"}
              >
                {n.flowStart ? "▶ " : ""}
                {n.flowStart && n.type === "FRAME" && n.flowName?.trim() ? `${n.flowName.trim()} · ` : ""}
                {n.name}
                {n.devStatus && <tspan fill={n.devStatus === "READY" ? "#14ae5c" : "#7a5af8"}>{n.devStatus === "READY" ? "  ● Ready for dev" : "  ✓ Completed"}</tspan>}
              </text>
              );
            })}

          {!devMode && !viewer && !changing && selection.length === 1 && (selNode?.type === "RECTANGLE" || (selNode?.type === "FRAME" && !selNode.isSection)) && !rotated && !selNode.flipX && !selNode.flipY && !selNode.locked && (() => {
            const fb = doc.absoluteBox(selNode.id);
            if (!fb || Math.min(fb.width, fb.height) * z < 60) return null;
            const radii = cornerRadiiOf(selNode) ?? [0, 0, 0, 0];
            return (
              <g data-corner-radius-handles="">
                {([0, 1, 2, 3] as Corner[]).map((c) => {
                  const dot = cornerDot(fb, c, radii[c], 16 / z);
                  return <circle key={c} className="radius-dot" data-corner-radius={c} cx={dot.x} cy={dot.y} r={3.5 / z} style={{ cursor: "pointer" }} />;
                })}
              </g>
            );
          })()}

          {!devMode && !viewer && selection.length === 1 && selNode?.type === "FRAME" && selNode.layoutMode && !rotated && !selNode.locked && (() => {
            const fb = doc.absoluteBox(selNode.id);
            if (!fb) return null;
            const kids = doc.children(selNode.id).filter((c) => c.visible && c.layoutPositioning !== "ABSOLUTE").map((c) => doc.absoluteBox(c.id)).filter((b): b is Box => !!b);
            return (
              <g data-spacing-handles="">
                {spacingBands(selNode, fb, kids, { includeZero: true }).filter((b) => b.side !== "gap" || selNode.primaryAxisAlign !== "SPACE_BETWEEN").map((b, i) => {
                  const vertical = b.side === "left" || b.side === "right" || (b.side === "gap" && selNode.layoutMode === "HORIZONTAL");
                  const pw = (vertical ? 5 : 20) / z;
                  const ph = (vertical ? 20 : 5) / z;
                  // a thin or empty padding band: keep the pill a little inside the frame so it does not sit on the resize edge
                  const inset = 8 / z;
                  const cx = b.side === "left" ? b.x + Math.max(b.width / 2, inset) : b.side === "right" ? b.x + b.width - Math.max(b.width / 2, inset) : b.x + b.width / 2;
                  const cy = b.side === "top" ? b.y + Math.max(b.height / 2, inset) : b.side === "bottom" ? b.y + b.height - Math.max(b.height / 2, inset) : b.y + b.height / 2;
                  return (
                    <g key={i} className="spacing-handle" data-spacing-band={b.side}>
                      <rect className="spacing-handle__band" x={b.x} y={b.y} width={b.width} height={b.height} pointerEvents="none" />
                      <rect className="spacing-handle__pill" data-spacing-handle={b.side} x={cx - pw / 2} y={cy - ph / 2} width={pw} height={ph} rx={2 / z} style={{ cursor: vertical ? "ew-resize" : "ns-resize" }} />
                    </g>
                  );
                })}
              </g>
            );
          })()}

          {devMode && selNode?.type === "FRAME" && selNode.layoutMode && !rotated && (() => {
            const fb = doc.absoluteBox(selNode.id);
            if (!fb) return null;
            const kids = doc.children(selNode.id).filter((c) => c.visible && c.layoutPositioning !== "ABSOLUTE").map((c) => doc.absoluteBox(c.id)).filter((b): b is Box => !!b);
            return (
              <g pointerEvents="none" data-spacing-overlay="">
                {spacingBands(selNode, fb, kids).map((b, i) => {
                  const label = String(b.value);
                  const w = (label.length * 6 + 8) / z;
                  const cx = b.x + b.width / 2;
                  const cy = b.y + b.height / 2;
                  const showLabel = b.kind === "gap" || (b.width >= w && b.height >= 12 / z);
                  return (
                    <g key={i} data-spacing={b.kind} data-value={b.value}>
                      <rect x={b.x} y={b.y} width={b.width} height={b.height} fill={b.kind === "padding" ? "#7ed321" : "#f24822"} fillOpacity={0.25} />
                      {showLabel && (
                        <>
                          <rect x={cx - w / 2} y={cy - 8 / z} width={w} height={16 / z} rx={3 / z} fill="#0d99ff" />
                          <text x={cx} y={cy + 3.5 / z} textAnchor="middle" fontSize={10 / z} fill="#fff">{label}</text>
                        </>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })()}

          {hoverBox && <rect x={hoverBox.x} y={hoverBox.y} width={hoverBox.width} height={hoverBox.height} fill="none" stroke={altDown ? RED : accentOf(hoverId ? doc.getNode(hoverId) : undefined)} strokeWidth={sw * 1.5} pointerEvents="none" />}

          {measurements.length > 0 && (
            <g pointerEvents="none">
              {measurements.map((m, i) => {
                const horizontal = m.y1 === m.y2;
                const tick = 4 / z;
                const label = String(m.value);
                const w = (label.length * 6.5 + 10) / z;
                const cx = (m.x1 + m.x2) / 2;
                const cy = (m.y1 + m.y2) / 2;
                return (
                  <g key={i}>
                    <line x1={m.x1} y1={m.y1} x2={m.x2} y2={m.y2} stroke={RED} strokeWidth={sw} />
                    {horizontal ? (
                      <>
                        <line x1={m.x1} y1={m.y1 - tick} x2={m.x1} y2={m.y1 + tick} stroke={RED} strokeWidth={sw} />
                        <line x1={m.x2} y1={m.y2 - tick} x2={m.x2} y2={m.y2 + tick} stroke={RED} strokeWidth={sw} />
                      </>
                    ) : (
                      <>
                        <line x1={m.x1 - tick} y1={m.y1} x2={m.x1 + tick} y2={m.y1} stroke={RED} strokeWidth={sw} />
                        <line x1={m.x2 - tick} y1={m.y2} x2={m.x2 + tick} y2={m.y2} stroke={RED} strokeWidth={sw} />
                      </>
                    )}
                    <rect x={cx - w / 2} y={cy - 9 / z} width={w} height={18 / z} rx={3 / z} fill={RED} />
                    <text x={cx} y={cy + 4 / z} textAnchor="middle" fontSize={11 / z} fill="#fff">
                      {label}
                    </text>
                  </g>
                );
              })}
            </g>
          )}

          {sel && !changing && (
            <g>
              <g transform={rotated && selNode ? `rotate(${selNode.rotation} ${sel.x + sel.width / 2} ${sel.y + sel.height / 2})` : undefined}>
              <rect x={sel.x} y={sel.y} width={sel.width} height={sel.height} fill="none" stroke={selection.length === 1 ? accentOf(selNode) : ACCENT} strokeWidth={sw} pointerEvents="none" />
              {(selection.length === 1 || multiTurnable) && !devMode && !viewer &&
                // Invisible discs just outside the corners rotate the layer (Shift snaps to 15 degrees).
                corners.map(({ c, x, y }) => (
                  <circle
                    key={`rot-${c}`}
                    data-rotate="1"
                    cx={x + (c.includes("w") ? -1 : 1) * (hs * 1.1)}
                    cy={y + (c.includes("n") ? -1 : 1) * (hs * 1.1)}
                    r={hs * 1.1}
                    fill="transparent"
                    style={{ cursor: "alias" }}
                  />
                ))}
              {(selection.length === 1 || multiResizable) && !devMode && !viewer &&
                // Invisible strips along the four sides, so every edge can be dragged like in Figma.
                ([
                  ["n", sel.x, sel.y - hs / 2, sel.width, hs],
                  ["s", sel.x, sel.y + sel.height - hs / 2, sel.width, hs],
                  ["w", sel.x - hs / 2, sel.y, hs, sel.height],
                  ["e", sel.x + sel.width - hs / 2, sel.y, hs, sel.height],
                ] as [Handle, number, number, number, number][]).map(([h, x, y, w, ht]) => (
                  <rect key={h} className="canvas__handle" data-corner={h} x={x} y={y} width={w} height={ht} fill="transparent" style={{ cursor: CURSORS[h] }} />
                ))}
              {(selection.length === 1 || multiResizable) && !devMode && !viewer &&
                corners.map(({ c, x, y }) => (
                  <rect
                    key={c}
                    className="canvas__handle"
                    data-corner={c}
                    x={x - hs / 2}
                    y={y - hs / 2}
                    width={hs}
                    height={hs}
                    fill="#fff"
                    stroke={ACCENT}
                    strokeWidth={sw}
                    style={{ cursor: CURSORS[c] }}
                  />
                ))}
              </g>
              {gradientHandle && sel && (
                <g>
                  {gradientHandle.type !== "GRADIENT_RADIAL" && gradientHandle.type !== "GRADIENT_DIAMOND" && (
                    <>
                      <line x1={gradientHandle.ox} y1={gradientHandle.oy} x2={gradientHandle.x} y2={gradientHandle.y} stroke="#fff" strokeWidth={2.5 / z} pointerEvents="none" />
                      <line x1={gradientHandle.ox} y1={gradientHandle.oy} x2={gradientHandle.x} y2={gradientHandle.y} stroke={ACCENT} strokeWidth={1 / z} pointerEvents="none" />
                      <circle data-gradient={gradientHandle.index} cx={gradientHandle.x} cy={gradientHandle.y} r={5 / z} fill="#fff" stroke={ACCENT} strokeWidth={sw} style={{ cursor: "grab" }} />
                    </>
                  )}
                  {(() => {
                    // The colour stops of a linear gradient sit on the gradient line; drag one to move it
                    const f = selNode && "fills" in selNode && Array.isArray(selNode.fills) ? selNode.fills[gradientHandle.index] : undefined;
                    const line = f && f.type !== "SOLID" && f.type !== "IMAGE" ? gradientAxis(f, sel) : null;
                    if (!line || (f?.type !== "GRADIENT_LINEAR" && f?.type !== "GRADIENT_RADIAL")) return null;
                    const underCentre = (pos: number) => f.type === "GRADIENT_RADIAL" && pos <= 0.001;
                    return [<line key="hit" data-gradient-line={gradientHandle.index} x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} stroke="transparent" strokeWidth={10 / z} style={{ cursor: "copy" }} />, ...f.stops.map((s, j) => underCentre(s.position) ? null : (
                      <circle
                        key={j}
                        data-gradient-stop={`${gradientHandle.index}:${j}`}
                        cx={line.x1 + (line.x2 - line.x1) * s.position}
                        cy={line.y1 + (line.y2 - line.y1) * s.position}
                        r={4 / z}
                        fill={/^#[0-9a-fA-F]{3,8}$/.test(s.color) ? s.color : "#888"}
                        stroke="#fff"
                        strokeWidth={1.5 / z}
                        style={{ cursor: "ew-resize" }}
                      />
                    ))];
                  })()}
                  {(() => {
                    const f = selNode && "fills" in selNode && Array.isArray(selNode.fills) ? selNode.fills[gradientHandle.index] : undefined;
                    if (f?.type !== "GRADIENT_RADIAL" && f?.type !== "GRADIENT_ANGULAR" && f?.type !== "GRADIENT_DIAMOND") return null;
                    const c = gradientCenterPoint(f, sel);
                    return <circle data-gradient-center={gradientHandle.index} cx={c.x} cy={c.y} r={6 / z} fill="#fff" stroke={ACCENT} strokeWidth={sw} style={{ cursor: "move" }} />;
                  })()}
                </g>
              )}
              {showDimensions && (
              <g pointerEvents="none" transform={`translate(${sel.x + sel.width / 2} ${sel.y + sel.height + 14 / z})`}>
                <rect x={-34 / z} y={-9 / z} width={68 / z} height={18 / z} rx={3 / z} fill={ACCENT} />
                <text textAnchor="middle" y={4 / z} fontSize={11 / z} fill="#fff">
                  {Math.round(sel.width)} × {Math.round(sel.height)}
                </text>
              </g>
              )}
            </g>
          )}

          {!devMode && !viewer && !changing && selection.length === 1 && selNode?.type === "VECTOR" && selNode.shapeKind === "STAR" && !rotated && !selNode.locked && (() => {
            const fb = doc.absoluteBox(selNode.id);
            if (!fb || Math.min(fb.width, fb.height) * z < 40) return null;
            const d = starInnerDot(selNode.shapeSides ?? 5, selNode.starRatio ?? DEFAULT_STAR_RATIO);
            return <circle className="radius-dot" data-star-handle="1" cx={fb.x + (d[0] / 100) * fb.width} cy={fb.y + (d[1] / 100) * fb.height} r={4 / z} style={{ cursor: "pointer" }} />;
          })()}

          {!devMode && !viewer && !changing && selection.length === 1 && selNode?.type === "ELLIPSE" && !rotated && !selNode.locked && (() => {
            const fb = doc.absoluteBox(selNode.id);
            if (!fb || Math.min(fb.width, fb.height) * z < 40) return null;
            const p = arcParams(selNode);
            const dots: { part: "start" | "end" | "ratio"; at: { x: number; y: number } }[] = [
              { part: "start", at: arcPoint(fb, p.start) },
              { part: "end", at: arcPoint(fb, p.start + p.sweep) },
              { part: "ratio", at: arcPoint(fb, p.start, Math.max(p.ratio, 0.06)) },
            ];
            return (
              <g data-arc-handles="">
                {dots.map((d) => <circle key={d.part} className="radius-dot" data-arc-handle={d.part} cx={d.at.x} cy={d.at.y} r={4 / z} style={{ cursor: "pointer" }} />)}
              </g>
            );
          })()}

          {guides.map((g, i) => (
            <line key={i} x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} stroke={RED} strokeWidth={sw} pointerEvents="none" />
          ))}
          {editingPath && !viewer && !devMode && tool === "select" && <VectorEditLayer nodeId={editingPath} svgRef={svgRef} viewport={viewport} />}
          <CommentsLayer zoom={z} />
          {(tool === "pencil" || tool === "marker" || tool === "highlighter") && !viewer && !devMode && <PencilLayer kind={tool} svgRef={svgRef} viewport={viewport} spaceDown={spaceDown} />}
          {tool === "pen" && !viewer && !devMode && <PenLayer svgRef={svgRef} viewport={viewport} spaceDown={spaceDown} />}
          {marquee && <rect x={marquee.x} y={marquee.y} width={marquee.width} height={marquee.height} fill={ACCENT} fillOpacity={0.08} stroke={ACCENT} strokeWidth={sw} pointerEvents="none" />}

          {editing && editNode?.type === "TEXT" && editBox && (
            <foreignObject x={editBox.x} y={editBox.y} width={Math.max(editBox.width + 24, 160)} height={Math.max(editBox.height, editNode.fontSize * 1.6) + 8}>
              <textarea
                ref={editRef}
                className="canvas__text-edit"
                onSelect={(e) => setEditSel([e.currentTarget.selectionStart, e.currentTarget.selectionEnd])}
                autoFocus
                rows={1}
                spellCheck={spellCheck}
                value={editNode.characters}
                style={{ fontSize: editNode.fontSize, fontFamily: editNode.fontFamily, fontWeight: editNode.fontWeight, letterSpacing: editNode.letterSpacing, lineHeight: `${lineHeightPx(editNode)}px`, whiteSpace: (editNode.textAutoResize ?? "WIDTH_AND_HEIGHT") === "WIDTH_AND_HEIGHT" ? "pre" : "pre-wrap", textAlign: editNode.textAlign.toLowerCase() as "left", color: fillOf(editNode).color }}
                onPointerDown={(e) => e.stopPropagation()}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => {
                  const el = e.currentTarget;
                  const value = smartQuotes ? smartQuote(editNode.characters, el.value, el.selectionStart) : el.value;
                  const renamed = renamedWithText(editNode.name, editNode.characters, value);
                  doc.setText(editNode.id, { characters: value, runs: adjustRuns(editNode.runs, editNode.characters, value) });
                  if (renamed) doc.rename(editNode.id, renamed);
                  fitText(doc, editNode.id);
                  const caret = el.selectionStart;
                  requestAnimationFrame(() => el.setSelectionRange(caret, caret));
                }}
                onBlur={() => setEditing(null)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Escape") setEditing(null); // Enter adds a new line, like Figma
                  // Ctrl+B / I / U and Ctrl+Shift+X style only the selected characters (rich text); with nothing selected they do nothing
                  const k = e.key.toLowerCase();
                  const flag = !(e.ctrlKey || e.metaKey) || e.altKey ? undefined : !e.shiftKey ? ({ b: "bold", i: "italic", u: "underline" } as const)[k as "b"] : k === "x" ? "strikethrough" : undefined;
                  if (flag) {
                    e.preventDefault();
                    const a = e.currentTarget.selectionStart;
                    const b = e.currentTarget.selectionEnd;
                    if (a === b) return;
                    const on = !rangeHas(editNode.runs, a, b, flag);
                    doc.stopCapturing();
                    doc.setText(editNode.id, { runs: setRangeStyle(editNode.runs, editNode.characters.length, a, b, flag, on) });
                    doc.stopCapturing();
                    fitText(doc, editNode.id);
                  }
                }}
              />
            </foreignObject>
          )}
          {editing && editNode?.type === "TEXT" && editBox && (
            // Colour for the selected characters: preset swatches that keep the focus in the text box, so the selection survives the click
            <foreignObject x={editBox.x} y={editBox.y - 34 / z} width={300 / z} height={30 / z}>
              <div className="textcolors" role="toolbar" aria-label="Text colour" style={{ transform: `scale(${1 / z})`, transformOrigin: "0 0", width: 300, height: 30 }} onPointerDown={(e) => e.stopPropagation()} onMouseDown={(e) => e.preventDefault()}>
                {["#000000", "#ffffff", "#ef4444", "#f59e0b", "#22c55e", "#0ea5e9", "#8b5cf6", "#ec4899"].map((c) => {
                  const [a, b] = editSel;
                  const current = rangeColor(editNode.runs, editNode.characters.length, a, b);
                  return (
                    <button
                      key={c}
                      className={`textcolors__swatch${current === c ? " textcolors__swatch--on" : ""}`}
                      style={{ background: c }}
                      disabled={a === b}
                      title={a === b ? "Select some characters first" : `Colour the selected characters ${c}`}
                      aria-label={`Text colour ${c}`}
                      onClick={() => {
                        const el = editRef.current;
                        const from = el ? el.selectionStart : a;
                        const to = el ? el.selectionEnd : b;
                        if (from === to) return;
                        doc.stopCapturing();
                        doc.setText(editNode.id, { runs: setRangeColor(editNode.runs, editNode.characters.length, from, to, c) });
                        doc.stopCapturing();
                        fitText(doc, editNode.id);
                      }}
                    />
                  );
                })}
                <button
                  className="textcolors__reset"
                  disabled={editSel[0] === editSel[1]}
                  title="Back to the layer's own colour"
                  aria-label="Reset text colour"
                  onClick={() => {
                    const el = editRef.current;
                    const from = el ? el.selectionStart : editSel[0];
                    const to = el ? el.selectionEnd : editSel[1];
                    if (from === to) return;
                    doc.stopCapturing();
                    doc.setText(editNode.id, { runs: setRangeColor(editNode.runs, editNode.characters.length, from, to, null) });
                    doc.stopCapturing();
                    fitText(doc, editNode.id);
                  }}
                >
                  A⃠
                </button>
              </div>
            </foreignObject>
          )}
        </g>
      </svg>
    </main>
  );
}
