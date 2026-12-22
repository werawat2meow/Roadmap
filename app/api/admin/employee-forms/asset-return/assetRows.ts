// Coordinates in PDF points from the bottom left of each AssetForm.pdf page.
export type AssetField = "quantity" | "size" | "hats" | "color" | "detail" | "received" | "returned" | "recipient";
export type AssetValues = Partial<Record<AssetField, string>>;
type Slot = { key: AssetField; x: number; width: number };
type Row = { label: string; y: number; slots: Slot[] };

const qty = (center: number, width = 16): Slot => ({ key: "quantity", x: center - width / 2, width });
const size = (x: number, width = 330 - x): Slot => ({ key: "size", x, width });
const hats = (x: number): Slot => ({ key: "hats", x, width: 16 });
const other: Slot = { key: "detail", x: 115, width: 215 };
const row = (label: string, y: number, ...slots: Slot[]): Row => ({ label, y, slots });

export const assetSections = [
  { page: 0, title: "หน้า 1 · ทรัพย์สินและเครื่องแบบ", rows: [
    row("ป้ายชื่อพนักงาน", 599.5, qty(192)),
    row("เสื้อ Service/Hostess ช/ญ", 577.42, qty(193), size(249)),
    row("กางเกงกระโปรง Service/Hostess ญ", 555.31, qty(231, 13), size(282)),
    row("ผ้าพันคอ Hostess", 533.23, qty(224), { key: "color", x: 288, width: 43 }),
    row("เสื้อ Service สีเขียว ผู้หญิงแขนยาว", 511.15, qty(228), size(283)),
    row("เสื้อ Service สีเขียว ผู้หญิงแขนสั้น", 489.07, qty(228), size(283)),
    row("เสื้อ Service สีเขียว ผู้ชายแขนยาว", 466.87, qty(228), size(283)),
    row("เสื้อ Service สีเขียว ผู้ชายแขนสั้น", 444.79, qty(228), size(283)),
    row("เสื้อ Runner/Steward", 422.71, qty(164), size(216, 22), hats(270)),
    row("เสื้อ Kitchen", 400.63, qty(119), size(172, 26), hats(289)),
    row("ผ้ากันเปื้อนเต็มตัว Kitchen + Service", 378.55, qty(232)),
    row("ผ้ากันเปื้อนเต็มตัวสีดำ Kitchen", 356.45, qty(203)),
    row("ผ้ากันเปื้อนครึ่งตัว Kitchen + Service", 334.25, qty(232)),
    row("เสื้อเชิ้ตสีครีมแขนยาว Service", 312.17, qty(207), size(259)),
    row("กางเกงขายาวสีดำ", 290.09, qty(155), size(215)),
    row("กางเกงขาสั้น", 268.01, qty(154), size(215)),
    row("เสื้อเชิ้ตสีครีมแขนสั้น Service", 245.93, qty(222), size(287)),
    row("เสื้อยืดสีดำ Waiter/Waitress", 223.85, qty(195), size(246)),
    row("หมวกสีครีม", 201.65, qty(137)),
    row("เสื้อยืดสีดำ Cashier", 179.54, qty(165), size(228)),
    row("เสื้อยืดสีน้ำตาล แม่บ้าน/ครัว", 157.46, qty(192, 12), size(241)),
    row("เสื้อซาฟารี Driver", 135.38, qty(138, 14), size(188)),
    row("เสื้อกุ๊ก", 113.3, qty(200), size(260)),
    row("เสื้อยืด Mountain Excursion", 91.224, qty(207), size(260)),
    row("เสื้อยืด Mountain Operation", 67.944, qty(207), size(260)),
  ] },
  { page: 1, title: "หน้า 2 · ทรัพย์สินและเครื่องแบบ", rows: [
    row("เสื้อเชิ้ตสีน้ำเงิน Manager", 768.12, qty(203), size(260)),
    row("เสื้อยืดสีเหลือง คอเขียว", 746.02, qty(203), size(260)),
    row("เสื้อยืดสีดำ คอเหลือง", 723.82, qty(203), size(261)),
    row("เสื้อโปโลสีดำ ปกเหลือง", 701.74, qty(203), size(263)),
    row("หมวกกุ๊กตาข่าย", 679.66, qty(203), size(261)),
    row("หมวกกุ๊ก", 657.58, qty(203), size(263)),
    row("เสื้อโปโลน้ำเงิน", 635.5, qty(203), size(262)),
    row("เสื้อโปโลน้ำเงิน รุ่นเก่า", 613.3, qty(203), size(262, 22)),
    row("เสื้อยืดสีขาว", 591.22, qty(203), size(263)),
    row("เสื้อแขนยาว Security", 569.14, qty(203), size(265)),
    row("กางเกงขายาว Security", 547.03, qty(203), size(266)),
    row("หมวกแก๊ปดำ (OP/PA/SC)", 524.95, qty(203), size(266)),
    row("หมวกแก๊ปน้ำเงิน", 502.87, qty(203), size(268)),
    row("หมวกแก๊ปดำ (House Keeping)", 480.67, qty(215), size(269)),
    row("เสื้อคอปกสีครีมหนุมานแขนสั้น OP", 458.59, qty(220, 11), size(267)),
    row("เสื้อไกด์ซิปไลน์", 436.51, qty(203), size(267)),
    row("เสื้อแขนยาว Maintenance", 414.43, qty(203), size(266)),
    row("เสื้อแขนยาว Technician", 392.35, qty(203), size(267)),
    row("เสื้อแขนยาว Gardener", 370.25, qty(203), size(267)),
    row("เสื้อ House Keeping - Cleaner", 348.05, qty(211), size(266)),
    row("เสื้อกันฝน Security", 325.97, qty(203)),
    row("อื่น ๆ / Other", 303.89, other),
  ] },
  { page: 1, title: "หน้า 2 · ทรัพย์สินของพนักงาน / Staff Asset", rows: [
    row("โทรศัพท์มือถือ/แท็บเล็ต", 226.01, qty(286)),
    row("วิทยุสื่อสาร / Walkie Talkie", 203.93, qty(190)),
    row("อื่น ๆ / Other", 181.82, other),
  ] },
];

export const signatureSlots: Slot[] = [
  { key: "received", x: 338, width: 70 },
  { key: "returned", x: 415, width: 60 },
  { key: "recipient", x: 482, width: 67 },
];
