import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { getTruthComparisonReport } from "@/lib/analytics/truth-comparison";
import { redactSecrets } from "@/lib/privacy-guard";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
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
