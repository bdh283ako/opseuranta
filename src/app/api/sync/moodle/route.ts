import { NextResponse } from "next/server";
import { syncMoodleRest } from "@/lib/connectors/moodle-rest";
import { redactSecrets } from "@/lib/privacy-guard";

export async function POST() {
  if (!process.env.MOODLE_BASE_URL?.trim() || !process.env.MOODLE_WS_TOKEN?.trim()) {
    return NextResponse.json(
      {
        error:
          "MOODLE_BASE_URL tai MOODLE_WS_TOKEN puuttuu. Lisää ne .env.local-tiedostoon ja käynnistä palvelin uudelleen.",
      },
      { status: 400 }
    );
  }

  try {
    const result = await syncMoodleRest();
    return NextResponse.json({ ok: true, result });
  } catch (err) {
    return NextResponse.json(
      {
        error: redactSecrets(
          err instanceof Error ? err.message : "Moodle-synkronointi epäonnistui."
        ),
      },
      { status: 500 }
    );
  }
}
