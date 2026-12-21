export const groups = {
  "รายละเอียดสัญญา": {
    contractNo: "เลขที่สัญญา", contractDate: "วันที่ทำสัญญา",
    start: "วันเริ่มสัญญา", probation: "วันที่ทำสัญญาทดลองงานเดิม",
    signer: "ผู้มีอำนาจลงนาม", signerPosition: "ตำแหน่งผู้ลงนาม",
  },
  "ข้อมูลนายจ้าง": {
    companyTh: "ชื่อบริษัท (ไทย)", companyEn: "ชื่อบริษัท (อังกฤษ)",
    companyAddress: "ที่อยู่บริษัท", taxId: "เลขประจำตัวผู้เสียภาษี", companyPhone: "เบอร์โทรบริษัท",
  },
  "ข้อมูลลูกจ้าง": {
    nameTh: "ชื่อ-นามสกุล (ไทย)", nameEn: "ชื่อ-นามสกุล (อังกฤษ)", nickname: "ชื่อเล่น",
    nationality: "สัญชาติ", identity: "เลขบัตรประชาชน / พาสปอร์ต", phone: "เบอร์โทรพนักงาน",
    address: "ที่อยู่พนักงาน", position: "ตำแหน่ง", level: "ระดับ", department: "แผนก", division: "ฝ่าย / หน่วย",
  },
  "ค่าตอบแทน (บาท/เดือน)": {
    salary: "ฐานเงินเดือน", allowance: "ค่าตำแหน่ง", living: "ค่าครองชีพ",
    fuel: "ค่าน้ำมัน", protection: "ค่าตอบแทนพิเศษตามข้อตกลงปกป้องธุรกิจ", other: "อื่น ๆ",
  },
} as const;

export const amounts = groups["ค่าตอบแทน (บาท/เดือน)"];
export const labels = { ...groups["รายละเอียดสัญญา"], ...groups["ข้อมูลนายจ้าง"], ...groups["ข้อมูลลูกจ้าง"], ...amounts };
export type Fields = Record<keyof typeof labels, string>;
export const dates = ["contractDate", "start", "probation"];

export function endDate(start: string) {
  if (!start || !Number.isFinite(Date.parse(start))) return "";
  const date = new Date(start);
  date.setUTCDate(date.getUTCDate() + 364);
  return date.toISOString().slice(0, 10);
}

export function displayDate(iso: string, buddhist = false) {
  if (!iso) return "";
  const [year, month, day] = iso.split("-");
  return [day, month, Number(year) + (buddhist ? 543 : 0)].join("/");
}

export function money(value: string) {
  return value ? Number(value).toLocaleString("en-US", { maximumFractionDigits: 2 }) : "";
}

export function total(fields: Fields) {
  const values = (Object.keys(amounts) as (keyof typeof amounts)[]).map(key => fields[key]).filter(Boolean);
  return values.length ? money(String(values.reduce((sum, v) => sum + Math.round(Number(v) * 100), 0) / 100)) : "";
}

export function validate(fields: Fields) {
  for (const key of Object.keys(labels) as (keyof Fields)[]) {
    const v = fields[key];
    if (typeof v !== "string" || v.length > 300) return "กรุณาตรวจสอบ" + labels[key];
    if (!v) continue;
    if (dates.includes(key) && (!/^[12]\d{3}-\d\d-\d\d$/.test(v) || !Number.isFinite(Date.parse(v)) ||
      new Date(v).toISOString().slice(0, 10) !== v)) return "วันที่ไม่ถูกต้อง";
    if (key in amounts && !/^\d{1,12}(\.\d{1,2})?$/.test(v)) return "กรุณาตรวจสอบ" + labels[key];
  }
  return "";
}
