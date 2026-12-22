import ContractExport from "./ContractExport";

export default async function Contract119Page({ searchParams }: {
  searchParams: Promise<{ employeeId?: string }>;
}) {
  const { employeeId } = await searchParams;
  if (typeof employeeId !== "string" || !employeeId) return <p>กรุณาเลือกพนักงานจากหน้ารายการพนักงาน</p>;
  return <ContractExport key={employeeId} employeeId={employeeId} />;
}
