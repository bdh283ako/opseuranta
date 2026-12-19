import { NextResponse } from "next/server";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
  requireAuth,
} from "@/lib/auth/guard";
import {
  previewIcalFeedDiff,
  syncAllConfiguredIcalFeeds,
  syncIcalFeed,
  type IcalFeedTarget,
} from "@/lib/connectors/ical-feed";
import { redactSecrets } from "@/lib/privacy-guard";

const PRIVATE_IP_RE =
  /^(127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|172\.(1[6-9]|2\d|3[01])\.)/;

function assertSafeHttpsFeedUrl(raw: string): string {
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    throw new Error("Virheellinen URL-muoto.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Vain suojattu https://-osoite on sallittu.");
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host === "[::1]" ||
    host === "::1" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    PRIVATE_IP_RE.test(host)
  ) {
    throw new Error("Sisäverkon tai paikalliset osoitteet eivät ole sallittuja.");
  }

  return parsed.toString();
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const rl = checkRateLimit(
    `sync-ical:${auth.session.email}:${getClientIp(req)}`,
    15,
    5 * 60 * 1000
  );
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

  let target: "all" | IcalFeedTarget = "all";
  let feedUrl: string | undefined;
  let mode: "preview" | "apply" = "apply";
  let replaceExisting = false;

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
    if (body?.mode === "preview" || body?.mode === "apply") {
      mode = body.mode;
    }
    if (body?.replaceExisting === true) {
      replaceExisting = true;
    }
    if (typeof body?.feedUrl === "string" && body.feedUrl.trim().length > 0) {
      feedUrl = assertSafeHttpsFeedUrl(body.feedUrl);
    }
  } catch (err) {
    if (err instanceof Error && !err.message.includes("JSON")) {
      return NextResponse.json(
        { error: err.message },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    // Empty body defaults to env-based "all"
  }

  if (feedUrl) {
    try {
      const effectiveTarget: IcalFeedTarget = target === "all" ? "generic" : target;
      if (mode === "preview") {
        const preview = await previewIcalFeedDiff({
          target: effectiveTarget,
          feedUrl,
        });
        return NextResponse.json(
          { ok: true, preview },
          { headers: { "Cache-Control": "no-store" } }
        );
      }
      const result = await syncIcalFeed({
        target: effectiveTarget,
        feedUrl,
        replaceExisting,
      });
      return NextResponse.json(
        { ok: true, result },
        { headers: { "Cache-Control": "no-store" } }
      );
    } catch (err) {
      return NextResponse.json(
        {
          error: redactSecrets(
            err instanceof Error ? err.message : "iCal-synkronointi epäonnistui."
          ),
        },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      );
    }
  }

  const hasAny =
    Boolean(process.env.LUKKARIKONE_ICAL_URL?.trim()) ||
    Boolean(process.env.MOODLE_ICAL_URL?.trim()) ||
    Boolean(process.env.ICAL_FEED_URL?.trim());

  if (!hasAny) {
    return NextResponse.json(
      {
        error:
          "Yhtään iCal-syötettä ei ole asetettu. Syötä HTTPS-kalenterilinkki lomakkeella tai lisää LUKKARIKONE_ICAL_URL / MOODLE_ICAL_URL ympäristömuuttujiin.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const result =
      target === "all"
        ? await syncAllConfiguredIcalFeeds()
        : await syncIcalFeed({ target });
    return NextResponse.json(
      { ok: true, result },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: redactSecrets(
          err instanceof Error ? err.message : "iCal-synkronointi epäonnistui."
        ),
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
