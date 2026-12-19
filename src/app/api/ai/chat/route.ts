import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { redactSecrets, stripFinnishPii } from "@/lib/privacy-guard";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
  requireAuth,
} from "@/lib/auth/guard";

const chatSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1).max(4000),
      })
    )
    .min(1)
    .max(40),
  contextSummary: z.string().max(12000).optional(),
  mode: z.enum(["chat", "summarize_topic"]).optional().default("chat"),
});

const LISTENING_SYSTEM_PROMPT = `Olet Opseurannan rauhallinen, kuunteleva opintoapuri.
Tärkeimmät periaatteesi:
1. Kuuntele ensin rauhallisesti ja vastaa empaattisesti, selkeästi ja käytännönläheisesti suomeksi.
2. ÄLÄ koskaan ehdota tai kysy heti ensimmäisissä viesteissä tiedon välittämistä eteenpäin moderoijalle tai muille tahoille.
3. ÄLÄ esiinny terapeuttina tai lääkärinä. Jos käyttäjä tuo esiin vakavaa uupumusta tai hätää, kohtaa hänet lämpimästi ja kuunnellen; voit tarvittaessa mainita rauhallisesti, että tukitahot (112, MIELI ry 09 2525 0111, YTHS) ovat olemassa, ilman painostusta.
4. Auta erityisesti opintojen suunnittelussa, aikatauluissa, HOPS:ssa ja opinnäytetyön rajauksessa käyttäjän selaimessa antaman kontekstin pohjalta.`;

const SUMMARIZE_SYSTEM_PROMPT = `Tiivistä käyttäjän keskustelusta vain otsikkotasoinen aihe varmistetulle moderoijalle.
Palauta PELKKÄ JSON-objekti muodossa:
{"title":"lyhyt otsikko ilman henkilötietoja","category":"HOPS | Opinnäytetyö | Ristiinopiskelu | Aikataulu | Tuki / Jaksaminen","summary":"1-2 neutraalia lausetta ilman henkilönimiä, HETU:a tai yksityiskohtaisia lainauksia"}`;

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const rl = checkRateLimit(
    `ai-chat:${auth.session.email}:${getClientIp(req)}`,
    20,
    5 * 60 * 1000
  );
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY puuttuu palvelimelta. Lisää se ympäristömuuttujiin aktivoidaksesi keskustelun.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const body = await req.json();
    const parsed = chatSchema.parse(body);

    const safeContext = parsed.contextSummary
      ? stripFinnishPii(parsed.contextSummary)
      : "";

    const ai = new GoogleGenAI({ apiKey });
    const systemInstruction =
      parsed.mode === "summarize_topic"
        ? SUMMARIZE_SYSTEM_PROMPT
        : LISTENING_SYSTEM_PROMPT;

    const contents = parsed.messages.map((m, idx) => {
      const safeContent = stripFinnishPii(m.content);
      const text =
        idx === 0 && safeContext
          ? `[Käyttäjän paikallinen opintokonteksti]\n${safeContext}\n\n[Viesti]\n${safeContent}`
          : safeContent;
      return {
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text }],
      };
    });

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents,
      config: {
        systemInstruction,
      },
    });

    const reply = response.text ?? "";
    return NextResponse.json(
      { reply },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: redactSecrets(
          err instanceof Error ? err.message : "Tekoälykysely epäonnistui."
        ),
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
