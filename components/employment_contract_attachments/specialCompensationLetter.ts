import type { EmploymentAttachmentInput, RenderedEmploymentAttachment } from "./types";

export async function renderSpecialCompensationLetter(
  _input: EmploymentAttachmentInput,
): Promise<RenderedEmploymentAttachment> {
  throw new Error("ยังไม่มี template สำหรับ Special Compensation Letter");
}

