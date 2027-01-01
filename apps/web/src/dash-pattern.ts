/** Reads a dash pattern typed like Figma's field ("10, 5, 2, 5" or "10 5"): up to 8 non-negative numbers, or null when the text is not a pattern. An empty text is a solid line ([]). */
export function parseDashPattern(text: string): number[] | null {
  const t = text.trim();
  if (!t) return [];
  const parts = t.split(/[\s,;]+/).filter(Boolean);
  if (parts.length > 8) return null;
  const nums = parts.map(Number);
  if (nums.some((n) => !Number.isFinite(n) || n < 0 || n > 1000)) return null;
  if (!nums.some((n) => n > 0)) return [];
  return nums.length === 1 ? [nums[0]!, nums[0]!] : nums;
}

export const formatDashPattern = (dash: readonly number[] | undefined): string => (dash && dash.some((v) => v > 0) ? dash.join(", ") : "");
