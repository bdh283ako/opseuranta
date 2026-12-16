import { NextResponse } from "next/server";
import { importRawExcel } from "@/lib/importers/excel-raw-importer";

export async function POST() {
  try {
    const result = await importRawExcel();
    return NextResponse.json({ ok: true, result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Tuonti epäonnistui" },
      { status: 500 }
    );
  }
}
