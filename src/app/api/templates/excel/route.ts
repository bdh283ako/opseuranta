import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import ExcelJS from "exceljs";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Opseuranta";

  const wsCourses = wb.addWorksheet("Kurssit");
  wsCourses.addRow([
    "Kurssikoodi",
    "Kurssin nimi",
    "Opintopisteet",
    "Tila (Suoritettu / Käynnissä / Suunniteltu)",
    "Arvosana (1-5 tai H)",
    "Periodi",
  ]);
  wsCourses.addRow([
    "ESIM001AS2A",
    "Esimerkkikurssi (korvaa omalla)",
    5,
    "Käynnissä",
    "",
    "Periodi 7",
  ]);

  const wsTime = wb.addWorksheet("Ajankäyttö");
  wsTime.addRow(["Päivämäärä (VVVV-KK-PP)", "Kesto (min)", "Aihe / Kurssi"]);
  wsTime.addRow(["2026-12-16", 90, "Esimerkki: Viikkotehtävä"]);

  const wsGoals = wb.addWorksheet("Tavoitteet");
  wsGoals.addRow(["Tavoite", "Arvo"]);
  wsGoals.addRow(["Tutkinnon laajuus (op)", 210]);
  wsGoals.addRow(["Tavoitevalmistuminen", "2027-09-30"]);
  wsGoals.addRow(["Viikkotuntitavoite", 15]);

  const buffer = await wb.xlsx.writeBuffer();

  return new NextResponse(Buffer.from(buffer), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="opseuranta-template.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
