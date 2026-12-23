export const groups = [
  { title: "ข้อมูลสัญญา", fields: [
    ["place", "ทำที่"], ["date", "วันที่ทำสัญญา", "date"],
    ["company", "บริษัท (ไทย)"], ["companyEn", "บริษัท (อังกฤษ)"],
    ["limit", "วงเงินค้ำประกัน (บาท)", "number"],
  ] },
  { title: "ข้อมูลผู้ค้ำประกัน", fields: [
    ["guarantor", "ชื่อ–นามสกุลผู้ค้ำประกัน"], ["identity", "เลขบัตรประชาชน"],
    ["guarantorAge", "อายุผู้ค้ำประกัน", "number"], ["occupation", "อาชีพ"],
    ["phone", "โทรศัพท์"], ["guarantorAddress", "ที่อยู่ผู้ค้ำประกัน"],
  ] },
  { title: "พนักงานผู้ได้รับการค้ำประกัน", fields: [
    ["employee", "ชื่อ–นามสกุล (ไทย)"], ["employeeEn", "ชื่อ–นามสกุล (อังกฤษ)"],
    ["age", "อายุ ณ วันทำสัญญา", "number"], ["start", "วันที่เริ่มงาน", "date"],
    ["position", "ตำแหน่ง"], ["address", "ที่อยู่พนักงาน"],
  ] },
] as const;

type Key = typeof groups[number]["fields"][number][0];
export type GuaranteeFields = Record<Key, string>;
export const keys = groups.flatMap(group => group.fields.map(field => field[0]));
export const blankFields = Object.fromEntries(keys.map(key => [key, ""])) as GuaranteeFields;

export function ageAt(birth: string, date: string) {
  if (!birth || !date || date < birth) return "";
  return String(Number(date.slice(0, 4)) - Number(birth.slice(0, 4)) - Number(date.slice(5) < birth.slice(5)));
}

export function validFields(value: unknown): value is GuaranteeFields {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const f = value as GuaranteeFields;
  if (!keys.every(k => typeof f[k] === "string" && f[k].length <= 500)) return false;
  return [f.start, f.date].every(d => !d || (/^\d{4}-\d{2}-\d{2}$/.test(d) &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d)) &&
    [f.age, f.guarantorAge].every(n => !n || /^\d{1,3}$/.test(n)) &&
    (!f.limit || /^\d{1,12}(\.\d{1,2})?$/.test(f.limit));
}
