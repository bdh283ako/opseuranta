import { NextResponse } from "next/server";
import { z } from "zod";
import {
  extractTextFromPdfBuffer,
  importPeppiTranscript,
  previewPeppiTranscriptDiff,
} from "@/lib/connectors/peppi-export";
import { redactSecrets } from "@/lib/privacy-guard";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

const peppiPayloadSchema = z.object({
  content: z
    .string()
    .min(5, "Syöte on tyhjä.")
    .max(500_000, "Syöte on liian suuri."),
  mode: z.enum(["preview", "apply"]).optional().default("apply"),
  replaceExisting: z.boolean().optional().default(false),
});

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") ?? "";
    let rawContent = "";
    let mode: "preview" | "apply" = "apply";
    let replaceExisting = false;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const rawMode = formData.get("mode");
      if (rawMode === "preview" || rawMode === "apply") {
        mode = rawMode;
      }
      replaceExisting = formData.get("replaceExisting") === "true";

      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Tiedosto puuttuu." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
      if (file.size === 0 || file.size > MAX_FILE_BYTES) {
        return NextResponse.json(
          { error: "Tiedoston tulee olla 1 B – 5 Mt." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      const lowerName = file.name.toLowerCase();
      const isPdf =
        lowerName.endsWith(".pdf") || file.type === "application/pdf";
      const isText =
        lowerName.endsWith(".txt") ||
        lowerName.endsWith(".csv") ||
        lowerName.endsWith(".tsv");

      if (!isPdf && !isText) {
        return NextResponse.json(
          { error: "Tuettu tiedostomuoto on .pdf, .csv, .tsv tai .txt." },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }

      if (isPdf) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        rawContent = await extractTextFromPdfBuffer(bytes);
      } else {
        rawContent = await file.text();
      }
    } else {
      const body = await req.json();
      const parsed = peppiPayloadSchema.parse(body);
      rawContent = parsed.content;
      mode = parsed.mode;
      replaceExisting = parsed.replaceExisting;
    }

    if (!rawContent || rawContent.trim().length < 5) {
      return NextResponse.json(
        { error: "Tiedostosta ei löytynyt luettavaa suoritusotetekstiä." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (mode === "preview") {
      const preview = await previewPeppiTranscriptDiff(rawContent);
      return NextResponse.json(
        { ok: true, preview },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const result = await importPeppiTranscript(rawContent, { replaceExisting });

    return NextResponse.json(
      { ok: true, result },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    const status = err instanceof z.ZodError ? 400 : 500;
    return NextResponse.json(
      {
        error: redactSecrets(
          err instanceof Error
            ? err.message
            : "Peppi-suoritusotteen tuonti epäonnistui."
        ),
      },
      { status, headers: { "Cache-Control": "no-store" } }
    );
  }
}
