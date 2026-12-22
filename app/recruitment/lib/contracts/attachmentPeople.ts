import { supabaseAdmin } from "@/lib/supabaseServer";
import type { authorizeContractAccess } from "./contractApi";

type Guard = Extract<Awaited<ReturnType<typeof authorizeContractAccess>>, { ok: true }>["guard"];

export async function attachmentPeople(guard: Guard, filter: { ids: string[] } | { search: string }) {
  if (!("applyEmployeeScope" in guard) || typeof guard.applyEmployeeScope !== "function") {
    throw new Error("Employee scope unavailable");
  }
  let query = supabaseAdmin.from("employees")
    .select("id,employee_code,first_name_th,middle_name_th,last_name_th,first_name_en,last_name_en")
    .eq("is_deleted", false);
  if ("ids" in filter) {
    query = query.in("id", filter.ids);
  } else {
    const fields = ["employee_code", "first_name_th", "middle_name_th", "last_name_th", "first_name_en", "last_name_en"];
    for (const term of filter.search.match(/[\p{L}\p{M}\p{N}-]+/gu) ?? []) {
      query = query.or(fields.map(field => `${field}.ilike.%${term}%`).join(","));
    }
    query = query.order("employee_code").limit(40);
  }
  const { data, error } = await guard.applyEmployeeScope(query);
  if (error) throw error;
  const people: { id: string; name: string; label: string }[] = [];
  for (const row of data ?? []) {
    const name = [row.first_name_th, row.middle_name_th, row.last_name_th].filter(Boolean).join(" ").trim()
      || [row.first_name_en, row.last_name_en].filter(Boolean).join(" ").trim();
    if (name) people.push({ id: String(row.id), name, label: [row.employee_code, name].filter(Boolean).join(" · ") });
  }
  return people;
}
