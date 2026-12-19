import { NextResponse } from "next/server";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
  requireAuth,
} from "@/lib/auth/guard";
import {
  getRawImportOverwriteSummary,
  importRawExcelFromBuffer,
} from "@/lib/importers/excel-raw-importer";

const MAX_EXCEL_BYTES = 15 * 1024 * 1024; // 15 MB

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const rl = checkRateLimit(
    `import-raw:${auth.session.email}:${getClientIp(req)}`,
    10,
    5 * 60 * 1000
  );
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

  try {
    const contentType = req.headers.get("content-type") ?? "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json(
        { error: "Valitse .xlsx-tiedosto RAW Excel -tuontia varten." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const formData = await req.formData();
    const rawMode = formData.get("mode");
    const mode = rawMode === "preview" ? "preview" : "apply";

    const file = formData.get("file");
    if (
      !(file instanceof File) ||
      !file.name.toLowerCase().endsWith(".xlsx") ||
      file.size === 0 ||
      file.size > MAX_EXCEL_BYTES
    ) {
      return NextResponse.json(
        { error: "Valitse .xlsx-tiedosto RAW Excel -tuontia varten (enintään 15 Mt)." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (mode === "preview") {
      const preview = await getRawImportOverwriteSummary();
      return NextResponse.json(
        { ok: true, preview },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await importRawExcelFromBuffer(bytes);
    return NextResponse.json(
      { ok: true, result },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Tuonti epäonnistui" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
