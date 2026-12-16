import { NextResponse } from "next/server";
import {
  syncAllConfiguredIcalFeeds,
  syncIcalFeed,
  type IcalFeedTarget,
} from "@/lib/connectors/ical-feed";
import { redactSecrets } from "@/lib/privacy-guard";

export async function POST(req: Request) {
  let target: "all" | IcalFeedTarget = "all";
  try {
    const body = await req.json();
    if (
      body?.target === "lukkarikone" ||
      body?.target === "moodle_ical" ||
      body?.target === "generic" ||
      body?.target === "all"
    ) {
      target = body.target;
    }
  } catch {
    // Empty body defaults to "all"
  }

  const hasAny =
    Boolean(process.env.LUKKARIKONE_ICAL_URL?.trim()) ||
    Boolean(process.env.MOODLE_ICAL_URL?.trim()) ||
    Boolean(process.env.ICAL_FEED_URL?.trim());

  if (!hasAny) {
    return NextResponse.json(
      {
        error:
          "Yhtään iCal-syötettä ei ole asetettu. Lisää LUKKARIKONE_ICAL_URL, MOODLE_ICAL_URL tai ICAL_FEED_URL .env.local-tiedostoon ja käynnistä palvelin uudelleen.",
      },
      { status: 400 }
    );
  }

  try {
    const result =
      target === "all"
        ? await syncAllConfiguredIcalFeeds()
        : await syncIcalFeed({ target });
    return NextResponse.json({ ok: true, result });
  } catch (err) {
    return NextResponse.json(
      {
        error: redactSecrets(
          err instanceof Error ? err.message : "iCal-synkronointi epäonnistui."
        ),
      },
      { status: 500 }
    );
  }
}
