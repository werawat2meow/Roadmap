// Coordinates use the 794px-wide layout of REQUISITION.pdf, measured from the top.
type Option = [label: string, x: number, y: number];
type Field = {
  key: string;
  label: string;
  x: number;
  y: number;
  width: number;
  type: "text" | "date" | "check" | "select";
  options?: Option[];
};
export type CheckValues = Record<string, string>;

const text = (key: string, label: string, x: number, y: number, width: number): Field =>
  ({ key, label, x, y, width, type: "text" });
const date = (key: string, label: string, x: number, y: number): Field =>
  ({ key, label, x, y, width: 0, type: "date" });
const check = (key: string, label: string, x: number, y: number): Field =>
  ({ key, label, x, y, width: 0, type: "check" });
const select = (key: string, label: string, ...options: Option[]): Field =>
  ({ key, label, x: 0, y: 0, width: 0, type: "select", options });
function status(key: string, y: number, pending = false, x = 285) {
  const options: Option[] = [["มี", x, y], ["ไม่มี", x + 25, y]];
  if (pending) options.push(["รอดำเนินการ", x, y + 16]);
  return select(key, "สถานะ", ...options);
}
function row(title: string, y: number, ...fields: Field[]) {
  return { title, fields: [...fields, check("original" + y, "ต้นฉบับ", 658, y), check("copy" + y, "สำเนา", 706, y)] };
}

export const sections = [
  { title: "ข้อมูลผู้สมัคร / พนักงาน", fields: [
    text("name", "ชื่อ–นามสกุล", 50, 221, 336), text("company", "บริษัทที่รับเข้าทำงาน", 565, 221, 176),
    text("nationality", "สัญชาติ", 166, 250, 218), text("position", "ตำแหน่ง", 538, 250, 202),
    text("phone", "โทรศัพท์", 141, 279, 245), date("start", "วันที่เริ่มงาน", 533, 279),
  ] },
  row("1. หนังสือเดินทาง", 391,
    select("book", "ประเภท", ["เล่มเขียว (พม่า)", 285, 375], ["เล่มแดง (พม่า)", 285, 391], ["ต่างชาติ", 285, 407]),
    text("passport", "เลขที่ Passport", 491, 375, 152), date("issued", "วันออก", 454, 391), date("expires", "วันหมดอายุ", 465, 407)),
  row("2. Visa / Permission to Stay", 441, status("visa", 441),
    text("visaType", "ประเภท Visa", 477, 433, 166), date("stay", "อนุญาตให้อยู่ถึง", 509, 449)),
  row("3. E-Work Permit", 499, status("permit", 508, false, 95),
    select("appointment", "ใบนัดถ่ายรูป", ["มี", 285, 483], ["ไม่มี", 285, 516]),
    date("photo", "วันที่นัดถ่ายรูป", 285, 499), text("permitNo", "เลขที่ใบอนุญาต", 487, 475, 157),
    date("permitEnd", "วันหมดอายุ", 471, 491), text("employer", "ชื่อนายจ้าง", 462, 507, 180),
    text("employerPhone", "โทรศัพท์นายจ้าง", 486, 524, 156)),
  row("4. สิทธิประกันสังคม", 551, status("insurance", 551)),
  row("5. รายงานตัว 90 วัน (TM.47)", 586, status("tm47", 586),
    date("reported", "วันที่รายงานล่าสุด", 497, 578), date("nextReport", "วันนัดครั้งถัดไป", 521, 594)),
  row("6. หลักฐานแจ้งที่พัก TM.30", 627, status("tm30", 627),
    date("notified", "วันที่แจ้ง", 459, 619), text("province", "จังหวัด", 453, 635, 189)),
  row("7. หลักฐานการเดินทางเข้าไทย TM.6", 668, status("tm6", 668),
    text("tm6No", "เลขที่ TM.6", 481, 660, 161), check("hasTm6", "มีใบ TM.6", 417, 660),
    check("stamp", "ตรวจตราประทับแล้ว", 417, 676)),
  row("8. เอกสาร ทร.38/1", 736, status("tr38", 728, true),
    text("tr38No", "เลขที่", 442, 728, 199), date("tr38Date", "วันออก / ตรวจสอบ", 524, 744)),
  row("9. ทะเบียนใบอนุญาตทำงาน", 777, status("register", 786, false, 95),
    select("system", "ระบบ", ["ระบบเก่า", 285, 769], ["ระบบใหม่", 285, 785]),
    text("registerNo", "เลขที่ใบอนุญาต", 487, 769, 157), date("registerEnd", "วันหมดอายุ", 471, 785)),
  row("10. บัตรประจำตัวคนซึ่งไม่มีสัญชาติไทย (Pink Card)", 820, status("pink", 812, true),
    text("pinkNo", "เลขประจำตัว", 475, 812, 166), date("pinkEnd", "วันหมดอายุ", 471, 828)),
  row("11. เอกสาร MOU / Name List", 862, status("mou", 854, true)),
  { title: "หมายเหตุเพิ่มเติมจาก HR", fields: [
    text("note", "บรรทัดที่ 1", 121, 940, 618), text("note2", "บรรทัดที่ 2", 50, 976, 688),
  ] },
];

export function validValues(data: unknown): data is CheckValues {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  return sections.every(section => section.fields.every(field => {
    const value = (data as CheckValues)[field.key];
    if (value === undefined || value === "") return true;
    if (typeof value !== "string" || value.length > 250) return false;
    if (field.type === "check") return value === "yes";
    if (field.type === "select") return field.options?.some(([label]) => label === value);
    if (field.type === "date") return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
    return true;
  }));
}
