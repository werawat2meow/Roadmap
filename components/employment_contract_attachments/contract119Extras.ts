import type { EmploymentAttachmentKey } from "./types";

// Enabled only by the Employee Master 119-day export flow.
export const contract119Extras: readonly EmploymentAttachmentKey[] = [
  "internal_management_authority", "asset_uniform_receipt", "work_permit_deposit_letter", "income_certificate",
];
