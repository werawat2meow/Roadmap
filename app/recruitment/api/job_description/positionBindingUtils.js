export function normalizePositionName(value) {
  return typeof value === "string" ? value.trim() : "";
}
