import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
  requireAuth,
} from "@/lib/auth/guard";
import { redactSecrets, stripFinnishPii } from "@/lib/privacy-guard";

const researchSchema = z.object({
  topic: z.string().min(2).max(200),
  question: z.string().min(3).max(1500),
  context: z.string().max(4000).optional(),
});

const SYSTEM_PROMPT = `Olet Opseurannan tekninen ja rehellinen tutkimusavustaja AMK-opiskelijalle (UAS).
Vastaa suomeksi, tiiviisti ja käytännönläheisesti:
1. Keskity AMK-opiskelijaetuihin, AI-koodaustyökaluihin, uusintaehtoihin ja erityisesti EU-suvereniteettiin (EU-yhtiö vs. US-yhtiö EU-konesalissa vs. US-oletus, GDPR vs. CLOUD Act).
2. Muistuta rehellisesti, jos jonkin edun tai hinnoittelun ehdot kannattaa aina tarkistaa palveluntarjoajan viralliselta sivulta ennen käyttöä.
3. Älä koskaan keksi varmistamattomia alennuskoodeja tai väitä vanhentuneiden kampanjoiden olevan voimassa.
4. Älä käsittele tai pyydä henkilötunnuksia, opiskelijanumeroita tai arkaluontoista hyvinvointidataa.`;

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const rl = checkRateLimit(
    `ai-tooling:${auth.session.email}:${getClientIp(req)}`,
    15,
    5 * 60 * 1000
  );
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY puuttuu palvelimelta. Lisää se ympäristömuuttujiin aktivoidaksesi AI-tutkimushaun.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const body = await req.json();
    const parsed = researchSchema.parse(body);

    const safeTopic = stripFinnishPii(parsed.topic);
    const safeQuestion = stripFinnishPii(parsed.question);
    const safeContext = parsed.context ? stripFinnishPii(parsed.context) : "";

    const prompt = [
      `Aihe: ${safeTopic}`,
      safeContext ? `Konteksti:\n${safeContext}` : null,
      `Kysymys: ${safeQuestion}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { systemInstruction: SYSTEM_PROMPT },
    });

    return NextResponse.json(
      { ok: true, reply: response.text ?? "" },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: redactSecrets(
          err instanceof Error ? err.message : "AI-tutkimuskysely epäonnistui."
        ),
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
