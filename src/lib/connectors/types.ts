export type ConnectorAuthMethod =
  | "local_file"
  | "csv_export"
  | "oauth2_pkce"
  | "ical_token"
  | "ws_token"
  | "session_cookie"
  | "api_key";

export type ConnectorStatus = "active" | "planned" | "investigating";

export interface SchoolSystemConnector {
  id: string;
  name: string;
  institution: string;
  status: ConnectorStatus;
  authMethod: ConnectorAuthMethod;
  dataDomains: ("courses" | "grades" | "enrollments" | "deadlines" | "thesis" | "sessions")[];
  touchesWellbeingSchema: false; // Invariant: external school connectors NEVER touch wellbeing schema
  description: string;
  notes: string;
}

export interface ConnectorConfigFlags {
  icalConfigured: boolean;
  lukkarikoneIcalConfigured: boolean;
  moodleIcalConfigured: boolean;
  moodleConfigured: boolean;
}

export function getConnectorConfigFlags(): ConnectorConfigFlags {
  const lukkarikoneIcalConfigured = Boolean(process.env.LUKKARIKONE_ICAL_URL?.trim());
  const moodleIcalConfigured = Boolean(process.env.MOODLE_ICAL_URL?.trim());
  const genericIcalConfigured = Boolean(process.env.ICAL_FEED_URL?.trim());
  return {
    icalConfigured: lukkarikoneIcalConfigured || moodleIcalConfigured || genericIcalConfigured,
    lukkarikoneIcalConfigured,
    moodleIcalConfigured,
    moodleConfigured: Boolean(
      process.env.MOODLE_BASE_URL?.trim() && process.env.MOODLE_WS_TOKEN?.trim()
    ),
  };
}

export const CONNECTOR_REGISTRY: SchoolSystemConnector[] = [
  {
    id: "excel_import",
    name: "Excel-tuonti (RAW-prototyyppi)",
    institution: "Paikallinen tiedosto",
    status: "active",
    authMethod: "local_file",
    dataDomains: ["courses", "grades", "enrollments", "sessions"],
    touchesWellbeingSchema: false,
    description:
      "Idempotentti kertaluonteinen tai päivitettävä tuonti alkuperäisestä seurantataulukosta.",
    notes: "Käytössä prototyyppivaiheessa. Korvattavissa suorilla rajapinnoilla.",
  },
  {
    id: "ical_feed",
    name: "Yleinen iCal-kalenteriliitin",
    institution: "Peppi / Moodle / Lukujärjestys",
    status: "active",
    authMethod: "ical_token",
    dataDomains: ["deadlines"],
    touchesWellbeingSchema: false,
    description:
      "Hakee ja jäsentää iCal-syötteen (ICAL_FEED_URL) ja yhdistää tapahtumat kursseihin koodin perusteella.",
    notes: "Suodattaa pois osallistujat, sähköpostit ja palautetekstit ennen tallennusta.",
  },
  {
    id: "moodle",
    name: "Moodle REST -liitin",
    institution: "Haaga-Helia",
    status: "active",
    authMethod: "ws_token",
    dataDomains: ["courses", "deadlines"],
    touchesWellbeingSchema: false,
    description:
      "Hakee kurssit ja tehtävien määräajat Moodle REST API:sta (MOODLE_BASE_URL + MOODLE_WS_TOKEN).",
    notes: "Token lähetetään POST-rungossa; ei koskaan lokiteta tai välitetä selaimeen.",
  },
  {
    id: "peppi_transcript",
    name: "Peppi-suoritusote (CSV / Teksti)",
    institution: "Haaga-Helia",
    status: "active",
    authMethod: "csv_export",
    dataDomains: ["courses", "grades"],
    touchesWellbeingSchema: false,
    description:
      "Jäsentää Pepistä viedyn suoritusotteen (CSV/TSV/teksti), poistaa henkilötiedot ja tallentaa kurssisuoritukset idempotentisti.",
    notes: "Säilyttää RAW-aineiston erillisenä /comparethetruth-vertailua varten.",
  },
  {
    id: "opin_fi",
    name: "Opin.fi / Ripa (Ristiinopiskelu)",
    institution: "Kansallinen / Metropolia / OAMK / Savonia / KAMK",
    status: "planned",
    authMethod: "oauth2_pkce",
    dataDomains: ["courses", "enrollments"],
    touchesWellbeingSchema: false,
    description:
      "Ristiinopiskeluverkoston kurssitarjonta ja hyväksytyt ilmoittautumiset.",
    notes: "Peppi näyttää osan Ripa-suorituksista viiveellä; oma seuranta täydentää.",
  },
  {
    id: "wihi",
    name: "Wihi (Opinnäytetyö)",
    institution: "Haaga-Helia",
    status: "planned",
    authMethod: "session_cookie",
    dataDomains: ["thesis"],
    touchesWellbeingSchema: false,
    description:
      "Opinnäytetyön vaiheet (10 + 5 op tai 15 op), ohjausmerkinnät ja kypsyysnäyte.",
    notes: "Ajankohtainen keväällä/kesällä 2027.",
  },
];
