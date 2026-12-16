import { NextResponse } from "next/server";
import { getTruthComparisonReport } from "@/lib/analytics/truth-comparison";
import { redactSecrets } from "@/lib/privacy-guard";

export async function GET() {
  try {
    const report = await getTruthComparisonReport();
    return NextResponse.json(report, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: redactSecrets(
          err instanceof Error
            ? err.message
            : "Vertailudatan haku epäonnistui."
        ),
      },
      { status: 503 }
    );
  }
}
