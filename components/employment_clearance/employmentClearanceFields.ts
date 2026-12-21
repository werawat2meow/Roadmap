export function issueDetails(now = new Date()) {
  const date = now.toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });
  return { date, reference: "HR-" + date.slice(5, 7) + "/" + date.slice(0, 4) };
}

export function englishDate(date: string) {
  return new Date(date).toLocaleDateString("en-GB", {
    timeZone: "UTC", day: "2-digit", month: "long", year: "numeric",
  });
}

export function tenure(start: string, end: string) {
  const [y, m, d] = start.split("-").map(Number);
  const [ey, em, ed] = end.split("-").map(Number);
  const lastDay = new Date(Date.UTC(ey, em, 0)).getUTCDate();
  const months = (ey - y) * 12 + em - m - Number(ed < Math.min(d, lastDay));
  if (!months) return "Less than 1 month";
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return [
    years && years + (years === 1 ? " year" : " years"),
    rest && rest + (rest === 1 ? " month" : " months"),
  ].filter(Boolean).join(" ");
}

export type ClearanceFields = {
  company: string;
  companyTh?: string;
  address: string;
  contact: string;
  logo: string;
  fullName: string;
  position: string;
  department: string;
  start: string;
  end: string;
  good: boolean;
  signer: string;
  title: string;
  signature?: Buffer;
};
