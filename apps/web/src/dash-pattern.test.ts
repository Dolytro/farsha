import { describe, expect, it } from "vitest";
import { formatDashPattern, parseDashPattern } from "./dash-pattern";

describe("parseDashPattern", () => {
  it("reads commas and spaces", () => {
    expect(parseDashPattern("10, 5, 2, 5")).toEqual([10, 5, 2, 5]);
    expect(parseDashPattern("10 5")).toEqual([10, 5]);
  });
  it("one number is dash and gap alike", () => expect(parseDashPattern("6")).toEqual([6, 6]));
  it("empty or all zeros is solid", () => {
    expect(parseDashPattern("")).toEqual([]);
    expect(parseDashPattern("0, 0")).toEqual([]);
  });
  it("rejects junk, negatives and long lists", () => {
    expect(parseDashPattern("a, 2")).toBeNull();
    expect(parseDashPattern("-1, 2")).toBeNull();
    expect(parseDashPattern("1 1 1 1 1 1 1 1 1")).toBeNull();
  });
  it("formats back", () => {
    expect(formatDashPattern([10, 5, 2])).toBe("10, 5, 2");
    expect(formatDashPattern([])).toBe("");
    expect(formatDashPattern(undefined)).toBe("");
  });
});
