import type { DesignDoc } from "@farsha/design-core";
import type { Easing, Interaction, InteractionAction, InteractionTrigger, MediaOp, OverlayPosition, TransitionType } from "@farsha/types";
import { MAX_EXTRA_CONDITIONS, flowsOf, prototypeFrames, startFrame, topFrameOf } from "../prototype";
import { useEditor } from "../store";
import { Select } from "./Select";
import { HexInput } from "./HexInput";
import { ColorSwatch } from "./ColorSwatch";

const TRIGGERS: [InteractionTrigger, string][] = [
  ["ON_CLICK", "On click"],
  ["ON_HOVER", "While hovering"],
  ["ON_MOUSE_ENTER", "Mouse enter"],
  ["ON_MOUSE_LEAVE", "Mouse leave"],
  ["ON_MOUSE_DOWN", "Mouse down"],
  ["ON_MOUSE_UP", "Mouse up"],
  ["ON_DRAG", "On drag"],
  ["AFTER_DELAY", "After delay"],
  ["ON_KEY", "Key press"],
];

const TRANSITIONS: [TransitionType, string][] = [
  ["INSTANT", "Instant"],
  ["SMART_ANIMATE", "Smart animate"],
  ["DISSOLVE", "Dissolve"],
  ["SLIDE_IN_LEFT", "Slide in from left"],
  ["SLIDE_IN_RIGHT", "Slide in from right"],
  ["SLIDE_IN_TOP", "Slide in from top"],
  ["SLIDE_IN_BOTTOM", "Slide in from bottom"],
  ["MOVE_IN_LEFT", "Move in from left"],
  ["MOVE_IN_RIGHT", "Move in from right"],
  ["MOVE_IN_TOP", "Move in from top"],
  ["MOVE_IN_BOTTOM", "Move in from bottom"],
  ["SLIDE_OUT_LEFT", "Slide out to left"],
  ["SLIDE_OUT_RIGHT", "Slide out to right"],
  ["SLIDE_OUT_TOP", "Slide out to top"],
  ["SLIDE_OUT_BOTTOM", "Slide out to bottom"],
  ["MOVE_OUT_LEFT", "Move out to left"],
  ["MOVE_OUT_RIGHT", "Move out to right"],
  ["MOVE_OUT_TOP", "Move out to top"],
  ["MOVE_OUT_BOTTOM", "Move out to bottom"],
  ["PUSH_LEFT", "Push from left"],
  ["PUSH_RIGHT", "Push from right"],
  ["PUSH_TOP", "Push from top"],
  ["PUSH_BOTTOM", "Push from bottom"],
];

const MEDIA_OPS: [MediaOp, string][] = [
  ["TOGGLE_PLAY", "Play / pause"],
  ["PLAY", "Play"],
  ["PAUSE", "Pause"],
  ["TOGGLE_MUTE", "Mute / unmute"],
  ["MUTE", "Mute"],
  ["UNMUTE", "Unmute"],
  ["SKIP_FORWARD", "Skip forward"],
  ["SKIP_BACK", "Skip back"],
];

const EASINGS: [Easing, string][] = [
  ["EASE_IN_OUT", "Ease in and out"],
  ["EASE_IN", "Ease in"],
  ["EASE_OUT", "Ease out"],
  ["LINEAR", "Linear"],
  ["SPRING", "Spring"],
];

const POSITIONS: [OverlayPosition, string][] = [
  ["CENTER", "Centre"],
  ["TOP", "Top"],
  ["BOTTOM", "Bottom"],
];

const KEYS: [string, string][] = [
  ["ArrowLeft", "Arrow left"],
  ["ArrowRight", "Arrow right"],
  ["ArrowUp", "Arrow up"],
  ["ArrowDown", "Arrow down"],
  ["Enter", "Enter"],
  [" ", "Space"],
];

/** The Prototype tab: interactions of the selected layer, and the Present button. */
export function PrototypePanel() {
  const doc = useEditor((s) => s.doc);
  const selection = useEditor((s) => s.selection);
  const setPresenting = useEditor((s) => s.setPresenting);
  const showToast = useEditor((s) => s.showToast);
  const device = useEditor((s) => s.presentDevice);
  const setDevice = useEditor((s) => s.setPresentDevice);
  const background = useEditor((s) => s.presentBackground);
  const setBackground = useEditor((s) => s.setPresentBackground);
  const zoom = useEditor((s) => s.presentScale);
  const setZoom = useEditor((s) => s.setPresentScale);
  useEditor((s) => s.version);
  const node = selection.length === 1 ? doc.getNode(selection[0]!) : undefined;
  const frames = prototypeFrames(doc);
  const flows = flowsOf(doc);
  const allMains = doc.pages().flatMap((p) => doc.descendants(p.id)).filter((n) => n.type === "FRAME" && n.isComponent);
  const allVideos = doc.pages().flatMap((p) => doc.descendants(p.id)).filter((n) => n.type === "RECTANGLE" && !!n.videoAssetId);
  const allVariables = [...doc.colorVariables(), ...doc.textVariables(), ...doc.valueVariables("NUMBER"), ...doc.valueVariables("BOOLEAN")];

  const present = () => {
    const frame = startFrame(doc, selection);
    if (frame) setPresenting(frame);
    else showToast("Add a frame to present");
  };

  const interactions = node?.interactions ?? [];
  const set = (next: Interaction[]) => node && doc.setStyle(node.id, { interactions: next });
  const defaultTarget = frames.find((f) => f.id !== node?.id)?.id;
  const navigate = (): InteractionAction => ({ type: "NAVIGATE", targetId: defaultTarget ?? "" });

  return (
    <>
      <section className="props__section">
        <button className="props__button props__button--primary" onClick={present} title="Present (Ctrl+Alt+Enter)">
          ▶ Present
        </button>
        <Select className="field__select field__select--wide" aria-label="Device" value={device} onChange={(e) => setDevice(e.target.value as "none" | "phone" | "tablet")}>
          <option value="none">No device frame</option>
          <option value="phone">Phone frame</option>
          <option value="tablet">Tablet frame</option>
        </Select>
        <Select className="field__select field__select--wide" aria-label="Scale" value={zoom} onChange={(e) => setZoom(e.target.value as "FIT" | "FILL" | "ACTUAL")}>
          <option value="FIT">Scale: fit</option>
          <option value="FILL">Scale: fill</option>
          <option value="ACTUAL">Scale: 100%</option>
        </Select>
        <div className="fill-row" title="Colour behind the frame while presenting">
          <ColorSwatch value={background} onChange={setBackground} />
          <HexInput value={background} onChange={setBackground} />
        </div>
        {flows.length > 0 && (
          <div className="flows" role="group" aria-label="Flows">
            {flows.map((f) => (
              <button key={f.frameId} className="props__button" onClick={() => setPresenting(f.frameId)} title="Present this flow">
                ▶ {f.name}
              </button>
            ))}
          </div>
        )}
      </section>
      {node && frames.some((f) => f.id === node.id) && (
        <section className="props__section">
          <label className="props__check">
            <input type="checkbox" aria-label="Flow starting point" checked={!!node.flowStart} onChange={(e) => doc.setStyle(node.id, { flowStart: e.target.checked ? true : null })} />
            Flow starting point
          </label>
          {node.flowStart && (
            <input className="field__input field__input--wide" aria-label="Flow name" placeholder="Flow name" defaultValue={node.type === "FRAME" ? (node.flowName ?? "") : ""} key={node.id} onBlur={(e) => doc.setStyle(node.id, { flowName: e.currentTarget.value.trim() || null })} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); }} />
          )}
          <Select
            className="field__select field__select--wide"
            aria-label="Scrolling"
            value={node.type === "FRAME" ? (node.overflowScroll ?? "NONE") : "NONE"}
            onChange={(e) => doc.setStyle(node.id, { overflowScroll: e.target.value === "NONE" ? null : (e.target.value as "VERTICAL") })}
          >
            <option value="NONE">No scrolling</option>
            <option value="VERTICAL">Vertical scrolling</option>
            <option value="HORIZONTAL">Horizontal scrolling</option>
            <option value="BOTH">Both</option>
          </Select>
        </section>
      )}
      {node && node.type !== "PAGE" && scrollsInside(doc, node.id) && (
        <section className="props__section">
          <label className="props__check" title="The layer stays in place while the frame scrolls in Present">
            <input type="checkbox" aria-label="Fixed position when scrolling" checked={!!node.fixedOnScroll} onChange={(e) => doc.setStyle(node.id, { fixedOnScroll: e.target.checked ? true : null })} />
            Fixed position when scrolling
          </label>
        </section>
      )}
      {!node || node.type === "PAGE" ? (
        <p className="props__empty">Select a layer to link it to a frame.</p>
      ) : (
        <section className="props__section">
          <h3 className="props__heading props__heading--row">
            Interactions
            <button className="props__add" title="Add interaction" disabled={!defaultTarget} onClick={() => defaultTarget && set([...interactions, { trigger: "ON_CLICK", action: navigate() }])}>
              +
            </button>
          </h3>
          {interactions.length === 0 && <p className="props__hint">{frames.length < 2 ? "Create at least two frames to link them." : "On click, navigate to a frame."}</p>}
          {interactions.map((it, i) => {
            const replace = (next: Interaction) => set(interactions.map((x, j) => (j === i ? next : x)));
            const patch = (p: Partial<Interaction>) => replace({ ...it, ...p });
            return (
              <div className="interaction" key={i}>
                <div className="interaction__row">
                  <Select
                    className="field__select"
                    aria-label="Trigger"
                    value={it.trigger}
                    onChange={(e) => {
                      const trigger = e.target.value as InteractionTrigger;
                      patch({ trigger, delayMs: trigger === "AFTER_DELAY" ? (it.delayMs ?? 1000) : undefined, key: trigger === "ON_KEY" ? (it.key ?? "ArrowRight") : undefined });
                    }}
                  >
                    {TRIGGERS.map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </Select>
                  <button className="props__add" title="Remove interaction" onClick={() => set(interactions.filter((_, j) => j !== i))}>
                    −
                  </button>
                </div>
                {it.trigger === "AFTER_DELAY" && (
                  <label className="field" title="Milliseconds after the frame appears">
                    <span className="field__label">ms</span>
                    <input className="field__input" type="number" min={0} step={100} aria-label="Delay" value={it.delayMs ?? 1000} onChange={(e) => patch({ delayMs: Math.max(0, Number(e.target.value) || 0) })} />
                  </label>
                )}
                {it.trigger === "ON_KEY" && (
                  <Select className="field__select field__select--wide" aria-label="Key" value={it.key ?? "ArrowRight"} onChange={(e) => patch({ key: e.target.value })}>
                    {KEYS.map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </Select>
                )}
                <Select
                  className="field__select field__select--wide"
                  aria-label="Action"
                  value={it.action.type}
                  onChange={(e) => patch({ action: e.target.value === "BACK" ? { type: "BACK" } : e.target.value === "OPEN_URL" ? { type: "OPEN_URL", url: "https://" } : e.target.value === "CLOSE_OVERLAY" ? { type: "CLOSE_OVERLAY" } : e.target.value === "OPEN_OVERLAY" || e.target.value === "SWAP_OVERLAY" ? { type: e.target.value, targetId: defaultTarget ?? "" } : e.target.value === "SCROLL_TO" ? { type: "SCROLL_TO", targetId: node?.id ?? "" } : e.target.value === "SET_MODE" ? { type: "SET_MODE", modeId: doc.activeModeId() } : e.target.value === "CHANGE_TO" ? { type: "CHANGE_TO", componentId: allMains.find((m) => m.id !== (node as { componentId?: string } | undefined)?.componentId)?.id ?? "" } : e.target.value === "MEDIA" ? { type: "MEDIA", targetId: allVideos[0]?.id ?? "", op: "TOGGLE_PLAY" } : e.target.value === "CONDITIONAL" ? { type: "CONDITIONAL", variableId: allVariables[0]?.id ?? "", op: "EQ", value: allVariables[0] ? (doc.resolveVariableValue(allVariables[0], doc.activeModeId())) : "", thenId: defaultTarget ?? "" } : e.target.value === "SET_VARIABLE" ? { type: "SET_VARIABLE", variableId: allVariables[0]?.id ?? "", value: allVariables[0] ? (doc.resolveVariableValue(allVariables[0], doc.activeModeId())) : "" } : navigate() })}
                >
                  <option value="NAVIGATE">Navigate to</option>
                  <option value="BACK">Back</option>
                  <option value="OPEN_OVERLAY">Open overlay</option>
                  <option value="SWAP_OVERLAY">Swap overlay</option>
                  <option value="CLOSE_OVERLAY">Close overlay</option>
                  <option value="SCROLL_TO">Scroll to</option>
                  <option value="SET_MODE">Set variable mode</option>
                  <option value="SET_VARIABLE">Set variable</option>
                  <option value="CONDITIONAL">Conditional</option>
                  <option value="CHANGE_TO">Change to</option>
                  <option value="MEDIA">Media controls</option>
                  <option value="OPEN_URL">Open link</option>
                </Select>
                {(it.action.type === "NAVIGATE" || it.action.type === "OPEN_OVERLAY" || it.action.type === "SWAP_OVERLAY") && (
                  <Select
                    className="field__select field__select--wide"
                    aria-label="Destination"
                    value={it.action.targetId}
                    onChange={(e) => patch({ action: { ...it.action, type: it.action.type === "OPEN_OVERLAY" || it.action.type === "SWAP_OVERLAY" ? it.action.type : "NAVIGATE", targetId: e.target.value } as InteractionAction })}
                  >
                    {!frames.some((f) => f.id === (it.action as { targetId: string }).targetId) && <option value={it.action.targetId}>Missing frame</option>}
                    {frames.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </Select>
                )}
                {(it.action.type === "OPEN_OVERLAY" || it.action.type === "SWAP_OVERLAY") && (
                  <>
                    <Select className="field__select field__select--wide" aria-label="Overlay position" value={it.action.position ?? "CENTER"} onChange={(e) => patch({ action: { ...it.action, position: e.target.value as OverlayPosition } as InteractionAction })}>
                      {POSITIONS.map(([v, label]) => (
                        <option key={v} value={v}>
                          Position: {label}
                        </option>
                      ))}
                    </Select>
                    <label className="props__check">
                      <input type="checkbox" aria-label="Close when clicking outside" checked={it.action.closeOnOutside !== false} onChange={(e) => patch({ action: { ...it.action, closeOnOutside: e.target.checked } as InteractionAction })} />
                      Close when clicking outside
                    </label>
                    <label className="props__check">
                      <input type="checkbox" aria-label="Dim the background" checked={it.action.dim !== false} onChange={(e) => patch({ action: { ...it.action, dim: e.target.checked } as InteractionAction })} />
                      Dim the background
                    </label>
                  </>
                )}
                {it.action.type === "CHANGE_TO" && (
                  <Select className="field__select field__select--wide" aria-label="Change to component" value={it.action.componentId} onChange={(e) => patch({ action: { type: "CHANGE_TO", componentId: e.target.value } })}>
                    {allMains.length === 0 && <option value="">No components yet</option>}
                    {allMains.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                        {m.type === "FRAME" && m.variantProps ? ` (${Object.entries(m.variantProps).map(([k, v]) => `${k}=${v}`).join(", ")})` : ""}
                      </option>
                    ))}
                  </Select>
                )}
                {it.action.type === "CONDITIONAL" && (() => {
                  const c = it.action;
                  const upd = (p: Partial<typeof c>) => patch({ action: { ...c, ...p } });
                  return (
                    <>
                      <Select className="field__select field__select--wide" aria-label="If variable" value={c.variableId} onChange={(e) => upd({ variableId: e.target.value })}>
                        {allVariables.length === 0 && <option value="">No variables yet</option>}
                        {allVariables.map((v) => (
                          <option key={v.id} value={v.id}>
                            If {v.name}
                          </option>
                        ))}
                      </Select>
                      <div className="props__grid props__grid--gap">
                        <Select className="field__select" aria-label="Comparison" value={c.op} onChange={(e) => upd({ op: e.target.value as typeof c.op })}>
                          <option value="EQ">is</option>
                          <option value="NEQ">is not</option>
                          <option value="GT">is greater than</option>
                          <option value="LT">is less than</option>
                        </Select>
                        <input className="field__input" aria-label="Compare to" defaultValue={c.value} key={c.variableId} onBlur={(e) => upd({ value: e.currentTarget.value })} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); }} />
                      </div>
                      {(c.more ?? []).length > 0 && (
                        <Select className="field__select field__select--wide" aria-label="Combine conditions" value={c.join ?? "AND"} onChange={(e) => upd({ join: e.target.value === "OR" ? "OR" : "AND" })}>
                          <option value="AND">All conditions must hold</option>
                          <option value="OR">Any condition can hold</option>
                        </Select>
                      )}
                      {(c.more ?? []).map((m, mi) => {
                        const setMore = (p: Partial<typeof m> | null) => upd({ more: (c.more ?? []).flatMap((x, xi) => (xi !== mi ? [x] : p ? [{ ...x, ...p }] : [])) });
                        return (
                          <div key={mi} className="props__grid props__grid--gap">
                            <Select className="field__select" aria-label={`Variable of condition ${mi + 2}`} value={m.variableId} onChange={(e) => setMore({ variableId: e.target.value })}>
                              {allVariables.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.name}
                                </option>
                              ))}
                            </Select>
                            <Select className="field__select" aria-label={`Comparison of condition ${mi + 2}`} value={m.op} onChange={(e) => setMore({ op: e.target.value as typeof m.op })}>
                              <option value="EQ">is</option>
                              <option value="NEQ">is not</option>
                              <option value="GT">is greater than</option>
                              <option value="LT">is less than</option>
                            </Select>
                            <input className="field__input" aria-label={`Compare condition ${mi + 2} to`} defaultValue={m.value} key={m.variableId} onBlur={(e) => setMore({ value: e.currentTarget.value })} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); }} />
                            <button className="props__add" title="Remove this condition" aria-label={`Remove condition ${mi + 2}`} onClick={() => setMore(null)}>
                              −
                            </button>
                          </div>
                        );
                      })}
                      {(c.more ?? []).length < MAX_EXTRA_CONDITIONS && allVariables.length > 0 && (
                        <button className="props__link" aria-label="Add condition" onClick={() => upd({ more: [...(c.more ?? []), { variableId: allVariables[0]!.id, op: "EQ", value: doc.resolveVariableValue(allVariables[0]!, doc.activeModeId()) }] })}>
                          + Add condition
                        </button>
                      )}
                      <Select className="field__select field__select--wide" aria-label="Then go to" value={c.thenId} onChange={(e) => upd({ thenId: e.target.value })}>
                        {frames.map((f) => (
                          <option key={f.id} value={f.id}>
                            Then: {f.name}
                          </option>
                        ))}
                      </Select>
                      <Select className="field__select field__select--wide" aria-label="Else go to" value={c.elseId ?? ""} onChange={(e) => upd({ elseId: e.target.value || undefined })}>
                        <option value="">Else: do nothing</option>
                        {frames.map((f) => (
                          <option key={f.id} value={f.id}>
                            Else: {f.name}
                          </option>
                        ))}
                      </Select>
                    </>
                  );
                })()}
                {it.action.type === "SET_VARIABLE" && (
                  <>
                    <Select className="field__select field__select--wide" aria-label="Variable" value={it.action.variableId} onChange={(e) => patch({ action: { type: "SET_VARIABLE", variableId: e.target.value, value: (() => { const nv = allVariables.find((v) => v.id === e.target.value); return nv ? doc.resolveVariableValue(nv, doc.activeModeId()) : ""; })() } })}>
                      {allVariables.length === 0 && <option value="">No variables yet</option>}
                      {allVariables.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                    </Select>
                    {allVariables.find((v) => v.id === (it.action as { variableId: string }).variableId)?.kind === "BOOLEAN" ? (
                      <Select className="field__select field__select--wide" aria-label="Value" value={it.action.value} onChange={(e) => patch({ action: { type: "SET_VARIABLE", variableId: (it.action as { variableId: string }).variableId, value: e.target.value } })}>
                        <option value="true">True</option>
                        <option value="false">False</option>
                      </Select>
                    ) : (
                      <input className="field__input field__input--wide" aria-label="Value" defaultValue={it.action.value} key={`${it.action.variableId}`} onBlur={(e) => patch({ action: { type: "SET_VARIABLE", variableId: (it.action as { variableId: string }).variableId, value: e.currentTarget.value } })} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); }} />
                    )}
                  </>
                )}
                {it.action.type === "SET_MODE" && (
                  <Select className="field__select field__select--wide" aria-label="Variable mode" value={it.action.modeId} onChange={(e) => patch({ action: { type: "SET_MODE", modeId: e.target.value } })}>
                    {doc.collections().flatMap((c, _i, all) => doc.modes(c.id).map((m) => (
                      <option key={m.id} value={m.id}>
                        {all.length > 1 ? `${c.name} / ${m.name}` : m.name}
                      </option>
                    )))}
                  </Select>
                )}
                {it.action.type === "SCROLL_TO" && (
                  <Select className="field__select field__select--wide" aria-label="Scroll to layer" value={it.action.targetId} onChange={(e) => patch({ action: { type: "SCROLL_TO", targetId: e.target.value } })}>
                    {[node!, ...doc.descendants(topFrameOf(doc, node!.id)?.id ?? node!.id)].filter((n, i, a) => a.findIndex((m) => m.id === n.id) === i).map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name}
                      </option>
                    ))}
                  </Select>
                )}
                {it.action.type === "MEDIA" && (() => {
                  const m = it.action;
                  const upd = (p: Partial<typeof m>) => patch({ action: { ...m, ...p } });
                  return (
                    <>
                      <Select className="field__select field__select--wide" aria-label="Video layer" value={m.targetId} onChange={(e) => upd({ targetId: e.target.value })}>
                        {allVideos.length === 0 && <option value="">No video layers yet</option>}
                        {allVideos.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name}
                          </option>
                        ))}
                      </Select>
                      <Select className="field__select field__select--wide" aria-label="Media control" value={m.op} onChange={(e) => upd({ op: e.target.value as MediaOp })}>
                        {MEDIA_OPS.map(([op, label]) => (
                          <option key={op} value={op}>
                            {label}
                          </option>
                        ))}
                      </Select>
                      {(m.op === "SKIP_FORWARD" || m.op === "SKIP_BACK") && (
                        <label className="field" title="Skip length in seconds">
                          <span className="field__label">s</span>
                          <input className="field__input" type="number" min={1} max={3600} aria-label="Skip seconds" value={m.seconds ?? 10} onChange={(e) => Number.isFinite(Number(e.target.value)) && upd({ seconds: Math.min(3600, Math.max(1, Number(e.target.value))) })} />
                        </label>
                      )}
                    </>
                  );
                })()}
                {it.action.type === "OPEN_URL" && (
                  <label className="field">
                    <span className="field__label">URL</span>
                    <input className="field__input" type="url" aria-label="Link" value={it.action.url} onChange={(e) => patch({ action: { type: "OPEN_URL", url: e.target.value } })} />
                  </label>
                )}
                {(it.action.type === "NAVIGATE" || it.action.type === "BACK") && (
                  <div className="interaction__row">
                    <Select
                      className="field__select"
                      aria-label="Animation"
                      value={it.transition?.type ?? "INSTANT"}
                      onChange={(e) => patch({ transition: e.target.value === "INSTANT" ? undefined : { type: e.target.value as TransitionType, durationMs: it.transition?.durationMs ?? 300 } })}
                    >
                      {TRANSITIONS.map(([v, label]) => (
                        <option key={v} value={v}>
                          {label}
                        </option>
                      ))}
                    </Select>
                    {it.transition && it.transition.type !== "INSTANT" && (
                      <Select className="field__select" aria-label="Easing" value={it.transition.easing ?? "EASE_IN_OUT"} onChange={(e) => patch({ transition: { ...it.transition!, easing: e.target.value as Easing } })}>
                        {EASINGS.map(([v, label]) => (
                          <option key={v} value={v}>
                            {label}
                          </option>
                        ))}
                      </Select>
                    )}
                    {it.transition && (
                      <label className="field" title="Duration in milliseconds">
                        <span className="field__label">ms</span>
                        <input
                          className="field__input"
                          type="number"
                          min={50}
                          step={50}
                          aria-label="Duration"
                          value={it.transition.durationMs}
                          onChange={(e) => patch({ transition: { type: it.transition!.type, durationMs: Math.max(50, Number(e.target.value) || 300) } })}
                        />
                      </label>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}
    </>
  );
}

/** Is the layer inside a frame that scrolls in a prototype (a layer can only stay fixed in one)? */
function scrollsInside(doc: DesignDoc, id: string): boolean {
  for (let p = doc.getNode(id)?.parentId; p; p = doc.getNode(p)?.parentId) {
    const n = doc.getNode(p);
    if (n?.type === "FRAME" && n.overflowScroll && n.overflowScroll !== "NONE") return true;
  }
  return false;
}
