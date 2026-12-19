export function canDelegate(level?: string | null) {
  return /^P?(7|8|9|10)$/i.test(level?.trim() ?? "");
}

export const departments = ["HRM / HRD", "Accounting", "SPD / Purchase", "IT", "แผนกต้นสังกัด"] as const;

// Coordinates are checkbox centres from the top of the 708 × 1000 template preview.
export const groups: { title: string; rows: [string, string, number, number][] }[] = [
  { title: "การบริหารบุคลากรและบทลงโทษ", rows: [
    ["1.1", "สัมภาษณ์รับพนักงานใหม่", 1, 338.5],
    ["1.2", "ลงนามอนุมัติใบลา", 1, 358],
    ["1.3", "พิจารณาบทลงโทษทางวินัยบุคลากร", 1, 377.5],
    ["1.4", "พิจารณาบทลงโทษเหตุการณ์ในแผนก", 1, 397],
    ["1.5", "อนุมัติการรับพนักงานเข้าทำงาน", 1, 416],
    ["1.6", "ออกหนังสือเตือน", 1, 435.5],
  ] },
  { title: "การประเมินผลการทำงาน", rows: [
    ["2.1", "ประเมินผล Roadmap (4P)", 1, 506],
    ["2.2", "ประเมินผลค่าตอบแทนพิเศษ", 1, 525.5],
    ["2.3", "ประเมินผลปรับเงินเดือนประจำปี", 1, 545],
  ] },
  { title: "การอนุมัติสั่งซื้อสินค้า / สปอย", rows: [
    ["3.1", "ซื้อวัตถุดิบประกอบอาหาร", 1, 616.5],
    ["3.2", "ซื้อสินค้าคงคลัง (วัตถุดิบ F&B / ทั่วไป)", 1, 635],
    ["3.3", "ซื้ออุปกรณ์ดำเนินงานทั่วไป (OE)", 1, 654],
    ["3.4.1", "ซื้อทรัพย์สินถาวรทดแทน (ครบอายุใช้งาน)", 1, 689.5],
    ["3.4.2", "ซื้อทดแทนก่อนครบอายุ / ซื้อใหม่เพิ่มจำนวน", 1, 708],
    ["3.5", "อนุมัติสปอยวัตถุดิบและอุปกรณ์ทั่วไป", 1, 727],
    ["3.6", "อนุมัติสปอยทรัพย์สิน", 1, 747],
  ] },
  { title: "การลงนามประกาศ SOP", rows: [
    ["4.1", "ลงนามอนุมัติ / ประกาศใช้ SOP", 1, 819],
  ] },
  { title: "การเข้าถึงข้อมูล", rows: [
    ["5.1", "ผลประกอบการบริษัท", 1, 889.5],
    ["5.2", "รายงานแคชเชียร์", 1, 908.5],
    ["5.3", "รายงานเงินเดือนตามสายบังคับบัญชา", 1, 928],
    ["5.4", "กล้องวงจรปิด", 2, 101],
    ["5.5", "รายงานงบกำไรขาดทุน", 2, 120],
    ["5.6", "เพจโซเชียลมีเดีย", 2, 139.5],
  ] },
  { title: "การเรียกประชุมและนำประชุม", rows: [
    ["6.1", "นำประชุมระดับกลุ่มบริษัท", 2, 210.5],
    ["6.2", "นำประชุมระดับบริษัทในเครือ", 2, 230],
    ["6.3", "นำประชุมระดับแผนก", 2, 249],
  ] },
  { title: "การรับรองลูกค้าและบุคคลสำคัญ", rows: [
    ["7.1", "การตรวจเยี่ยมและทดลองใช้บริการ", 2, 320],
    ["7.2", "การให้บริการโดยไม่คิดค่าใช้จ่าย", 2, 339.5],
    ["7.3.1", "อนุมัติบิลรับรองไกด์ / แท็กซี่ / เรือหางยาว", 2, 375],
    ["7.3.2", "อนุมัติบิลรับรองอินฟลูเอนเซอร์", 2, 394.5],
    ["7.3.3", "อนุมัติบิลรับรองเอเจนต์", 2, 414],
    ["7.3.4", "อนุมัติบิลรับรองราชการ / ซัพพลายเออร์", 2, 433],
    ["7.3.5", "อนุมัติบิลรับรองผู้บริหาร VIP", 2, 452.5],
  ] },
  { title: "การอนุมัติผังองค์กร", rows: [
    ["8.1", "ผัง Group", 2, 523],
    ["8.2", "ผังสังกัด", 2, 542.5],
    ["8.3", "ผังแผนก", 2, 562],
  ] },
];

export type AuthorityForm = {
  employeeId: string;
  approverId: string;
  issueDate: string;
  grants: Record<string, string>;
  notified: string[];
};

const codes = new Set(groups.flatMap(group => group.rows.map(row => row[0])));
export function validForm(form: AuthorityForm) {
  return typeof form?.employeeId === "string" && !!form.employeeId &&
    typeof form.approverId === "string" && !!form.approverId &&
    typeof form.issueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(form.issueDate) &&
    Number.isFinite(Date.parse(form.issueDate)) &&
    new Date(form.issueDate).toISOString().startsWith(form.issueDate) &&
    Array.isArray(form.notified) && form.notified.every(name => departments.some(d => d === name)) &&
    !!form.grants && typeof form.grants === "object" && !Array.isArray(form.grants) &&
    Object.entries(form.grants).every(([code, scope]) =>
      codes.has(code) && typeof scope === "string" && scope.length <= 100 && !!scope.trim());
}
