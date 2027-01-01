import type { BlendMode } from "@farsha/types";

/** Figma's blend modes in the order its dropdown lists them. */
/** Groups and frames also list Pass through (their default) first. */
export const blendModesFor = (type: string): [BlendMode, string][] => (type === "FRAME" || type === "GROUP" ? [["PASS_THROUGH", "Pass through"], ...BLEND_MODES] : BLEND_MODES);

export const BLEND_MODES: [BlendMode, string][] = [
  ["NORMAL", "Normal"],
  ["DARKEN", "Darken"],
  ["MULTIPLY", "Multiply"],
  ["COLOR_BURN", "Color burn"],
  ["LIGHTEN", "Lighten"],
  ["SCREEN", "Screen"],
  ["COLOR_DODGE", "Color dodge"],
  ["OVERLAY", "Overlay"],
  ["SOFT_LIGHT", "Soft light"],
  ["HARD_LIGHT", "Hard light"],
  ["DIFFERENCE", "Difference"],
  ["EXCLUSION", "Exclusion"],
  ["HUE", "Hue"],
  ["SATURATION", "Saturation"],
  ["COLOR", "Color"],
  ["LUMINOSITY", "Luminosity"],
];
