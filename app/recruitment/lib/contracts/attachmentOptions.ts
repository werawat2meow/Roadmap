import { personChoice, samePersonName } from "@/components/employment_contract_attachments/personChoice";
import type { EmploymentAttachmentKey } from "@/components/employment_contract_attachments/types";

export type AttachmentOptions = {
  orientationDate?: string;
  orientationLocation?: string;
  businessDate?: string;
  businessRate?: number;
  briefedById?: string;
  witnessOneId?: string;
  witnessTwoId?: string;
  briefedByName?: string;
  witnessOneName?: string;
  witnessTwoName?: string;
};

export function parseAttachmentOptions(keys: readonly EmploymentAttachmentKey[], raw: unknown) {
  const input = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const options: AttachmentOptions = {};
  if (keys.includes("driving_accident")) {
    const person = personChoice(input.briefedById, input.briefedByName);
    if (!person) return { error: "กรุณาเลือกหรือพิมพ์ชื่อหัวหน้าแผนก / ผู้ชี้แจง" } as const;
    options.briefedById = person.id;
    options.briefedByName = person.name;
  }
  if (keys.includes("restaurant_staff_trip")) {
    const one = personChoice(input.witnessOneId, input.witnessOneName);
    const two = personChoice(input.witnessTwoId, input.witnessTwoName);
    if (!one || !two) return { error: "กรุณาระบุพยานเอกสารเงินทิปให้ครบ 2 คน" } as const;
    if ((one.id && one.id.toLowerCase() === two.id?.toLowerCase()) || samePersonName(one.name, two.name))
      return { error: "กรุณาระบุพยานคนละคน" } as const;
    options.witnessOneId = one.id;
    options.witnessOneName = one.name;
    options.witnessTwoId = two.id;
    options.witnessTwoName = two.name;
  }
  if (keys.includes("orientation_acknowledgement")) {
    const date = input.orientationDate;
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)
      || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
      return { error: "กรุณาเลือกวันที่ปฐมนิเทศให้ถูกต้อง" } as const;
    }
    const location = typeof input.orientationLocation === "string" ? input.orientationLocation.trim() : "";
    if (!location || location.length > 120 || /[\r\n]/.test(location)) {
      return { error: "กรุณากรอกสถานที่ปฐมนิเทศไม่เกิน 120 ตัวอักษร" } as const;
    }
    options.orientationDate = date;
    options.orientationLocation = location;
  }
  if (keys.includes("business_agreement_letter")) {
    const date = input.businessDate;
    if (date !== undefined) {
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)
        || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)
        return { error: "กรุณาเลือกวันที่ทำข้อตกลงให้ถูกต้อง" } as const;
      options.businessDate = date;
    }
    const rate = input.businessRate;
    const amount = typeof rate === "string" || typeof rate === "number" ? String(rate).trim() : "";
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(amount)
      || !Number.isSafeInteger(Math.round(Number(amount.replaceAll(",", "")) * 100))) {
      return { error: "กรุณากรอกอัตราค่าตอบแทนตั้งแต่ 0 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง" } as const;
    }
    options.businessRate = Number(amount.replaceAll(",", ""));
  }
  return { options } as const;
}
