import { readFile } from "node:fs/promises";
import path from "node:path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const file = await readFile(
      path.join(process.cwd(), "app", "doc_template", "Employment Contract.pdf"),
    );

    return new Response(file, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": "inline; filename=\"Employment Contract.pdf\"",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Load employment contract template failed", error);
    return new Response("Employment contract template not found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}
