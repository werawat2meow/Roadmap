export function personChoice(id: unknown, name: unknown) {
  if (id) {
    if (name || typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) return null;
    return { id, name: undefined };
  }
  if (typeof name !== "string" || name.length > 120 || /[\r\n\t]/.test(name)) return null;
  const clean = name.trim().replace(/\s+/g, " ");
  return clean ? { name: clean, id: undefined } : null;
}

export function samePersonName(a?: string, b?: string) {
  const key = (s: string) => s.normalize().replace(/\s+/g, "").toLowerCase();
  return !!a && !!b && key(a) === key(b);
}
