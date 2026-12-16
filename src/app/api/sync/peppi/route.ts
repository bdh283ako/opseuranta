import { NextResponse } from "next/server";
import { z } from "zod";
import { importPeppiTranscript } from "@/lib/connectors/peppi-export";
import { redactSecrets } from "@/lib/privacy-guard";

const peppiPayloadSchema = z.object({
  content: z.string().min(5, "Syöte on tyhjä.").max(500_000, "Syöte on liian suuri."),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = peppiPayloadSchema.parse(body);
    const result = await importPeppiTranscript(parsed.content);

    return NextResponse.json(
      { ok: true, result },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const status = err instanceof z.ZodError ? 400 : 500;
    return NextResponse.json(
      {
        error: redactSecrets(
          err instanceof Error ? err.message : "Peppi-suoritusotteen tuonti epäonnistui."
        ),
      },
      { status, headers: { "Cache-Control": "no-store" } }
    );
  }
}
