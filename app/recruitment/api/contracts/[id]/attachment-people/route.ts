import { attachmentPeople } from "@/app/recruitment/lib/contracts/attachmentPeople";
import { authorizeContractAccess, contractDataErrorResponse, contractErrorResponse, isValidContractIdentifier } from "@/app/recruitment/lib/contracts/contractApi";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!isValidContractIdentifier(id)) return contractErrorResponse("INVALID_CONTRACT_ID", "รหัสสัญญาไม่ถูกต้อง", 400);
  try {
    const access = await authorizeContractAccess(id);
    if (!access.ok) return access.response;
    const search = new URL(request.url).searchParams.get("q")?.trim().slice(0, 80) ?? "";
    const people = await attachmentPeople(access.guard, { search });
    return Response.json(people.map(({ id, label }) => ({ value: id, label })), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return contractDataErrorResponse(error, "DATABASE_ERROR", "ค้นหารายชื่อพนักงานไม่สำเร็จ");
  }
}
