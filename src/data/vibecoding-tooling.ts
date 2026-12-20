export type SovereigntyTier = "eu_sovereign" | "us_eu_region" | "us_default";
export type PerkCategory = "ai" | "cloud" | "ide" | "design";
export type PerkStatus = "active" | "limited" | "discontinued";

export interface StudentPerk {
  id: string;
  name: string;
  provider: string;
  category: PerkCategory;
  status: PerkStatus;
  benefitSummary: string;
  renewalCycleMonths: number | null;
  howToVerify: string;
  verifiedAt: string;
  euSovereigntyTier: SovereigntyTier;
  url: string;
  notes: string;
}

export interface SovereigntyRegion {
  id: string;
  name: string;
  provider: string;
  city: string;
  country: string;
  x: number;
  y: number;
  tier: SovereigntyTier;
  jurisdiction: string;
  cloudActExposure: string;
  aiTrainingPolicy: string;
  usedInOpseuranta: boolean;
  summary: string;
}

export interface StackItem {
  id: string;
  name: string;
  role: string;
  tier: SovereigntyTier;
  whyUsed: string;
}

export interface ToolingFeedItem {
  id: string;
  date: string;
  title: string;
  tags: string[];
  summary: string;
  takeaway: string;
  sourceUrl?: string;
}

export const SOVEREIGNTY_META: Record<
  SovereigntyTier,
  { label: string; shortLabel: string; badgeClass: string; dotColor: string }
> = {
  eu_sovereign: {
    label: "Aidosti EU-suvereeni",
    shortLabel: "EU-suvereeni",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
    dotColor: "#059669",
  },
  us_eu_region: {
    label: "US-yhtiö EU-konesalissa",
    shortLabel: "US · EU-sali",
    badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-800",
    dotColor: "#4f46e5",
  },
  us_default: {
    label: "US-oletus (tarkista sijainti)",
    shortLabel: "US-oletus",
    badgeClass: "border-amber-300 bg-amber-50 text-amber-900",
    dotColor: "#d97706",
  },
};

export const STUDENT_PERKS: StudentPerk[] = [
  {
    id: "github-education",
    name: "GitHub Student Developer Pack + Copilot",
    provider: "GitHub (Microsoft)",
    category: "ai",
    status: "active",
    benefitSummary:
      "GitHub Pro, GitHub Copilot Student maksutta, Actions-ajot ja kumppanietuja (domainit, pilvikrediitit).",
    renewalCycleMonths: 12,
    howToVerify: "AMK-sähköposti (@myy.haaga-helia.fi / koulun osoite) tai opiskelijatodistus GitHub Educationissa.",
    verifiedAt: "2026-12-20",
    euSovereigntyTier: "us_eu_region",
    url: "https://education.github.com/pack",
    notes: "Uusitaan yleensä 12–24 kk välein. Älä koskaan vie RAW- tai henkilödataa julkiseen repoon.",
  },
  {
    id: "jetbrains-edu",
    name: "JetBrains All Products Pack",
    provider: "JetBrains (EU / Tšekki)",
    category: "ide",
    status: "active",
    benefitSummary:
      "IntelliJ IDEA, WebStorm, PyCharm, DataGrip ja muut IDE:t täysillä ominaisuuksilla maksutta.",
    renewalCycleMonths: 12,
    howToVerify: "AMK-sähköposti, ISIC-kortti tai kytketty GitHub Student Developer Pack.",
    verifiedAt: "2026-12-20",
    euSovereigntyTier: "eu_sovereign",
    url: "https://www.jetbrains.com/community/education/",
    notes: "EU-yhtiö ja paikallisesti ajettava työkalu. Uusitaan vuosittain opintojen ajan.",
  },
  {
    id: "azure-students",
    name: "Microsoft Azure for Students",
    provider: "Microsoft",
    category: "cloud",
    status: "active",
    benefitSummary:
      "100 USD pilvikrediittiä ja yli 25 maksutonta palvelua ilman luottokorttia (18+).",
    renewalCycleMonths: 12,
    howToVerify: "Korkeakoulun sähköposti Azure Education -portaalissa.",
    verifiedAt: "2026-12-20",
    euSovereigntyTier: "us_eu_region",
    url: "https://azure.microsoft.com/en-us/free/students",
    notes: "Valitse aina EU-alue (esim. swedencentral Gävle tai northeurope Dublin).",
  },
  {
    id: "figma-edu",
    name: "Figma for Education",
    provider: "Figma",
    category: "design",
    status: "active",
    benefitSummary:
      "Professional-tason tiimitilat, kirjastot, prototyypit ja kuukausittaiset AI-krediitit maksutta.",
    renewalCycleMonths: 12,
    howToVerify: "Hakemus figma.com/education -palvelussa opiskelijatodistuksella.",
    verifiedAt: "2026-12-20",
    euSovereigntyTier: "us_eu_region",
    url: "https://www.figma.com/education/",
    notes: "Kätevä palvelumuotoilun, UX/UI:n ja käyttöliittymäluonnosten tekemiseen.",
  },
  {
    id: "cursor-status",
    name: "Cursor AI Code Editor",
    provider: "Anysphere",
    category: "ai",
    status: "limited",
    benefitSummary:
      "Ilmainen Hobby-taso saatavilla; aiempi 1 vuoden ilmainen Pro-opiskelijaohjelma on lopetettu.",
    renewalCycleMonths: null,
    howToVerify: "Kampanja- tai tutkimuskrediittejä voi kysyä erikseen virallisista opiskelijatapahtumista.",
    verifiedAt: "2026-12-20",
    euSovereigntyTier: "us_default",
    url: "https://www.cursor.com/",
    notes: "Varo vanhentuneita oppaita, jotka lupaavat vielä automaattisen 12 kk ilmaisen Pro-edun.",
  },
  {
    id: "google-antigravity-gemini",
    name: "Google Antigravity & Gemini API / AI Studio",
    provider: "Google",
    category: "ai",
    status: "active",
    benefitSummary:
      "Antigravity Free / Google AI Pro -tuki sekä Gemini API -ilmaiskiintiö omille prototyypeille.",
    renewalCycleMonths: null,
    howToVerify: "Henkilökohtainen Google-tili (AI Pro -tilauksessa laajemmat mallit).",
    verifiedAt: "2026-12-20",
    euSovereigntyTier: "us_eu_region",
    url: "https://ai.google.dev/",
    notes: "Tarkista AI Studio Free vs. maksullinen Vertex AI EU (europe-north1 Hamina) -tietosuojaehdot.",
  },
  {
    id: "cloudflare-free",
    name: "Cloudflare Free (DNS, Proxy & Turnstile)",
    provider: "Cloudflare",
    category: "cloud",
    status: "active",
    benefitSummary:
      "DNS, SSL, Proxy/WAF-suojaus ja rajaton Cloudflare Turnstile (enint. 20 widgettiä) ilmaiseksi.",
    renewalCycleMonths: null,
    howToVerify: "Ei vaadi opiskelijavarmennusta.",
    verifiedAt: "2026-12-20",
    euSovereigntyTier: "us_eu_region",
    url: "https://www.cloudflare.com/plans/free/",
    notes: "Käytössä Opseurannan reunasuojauksessa ja bottiestossa (0 €).",
  },
];

export const SOVEREIGNTY_REGIONS: SovereigntyRegion[] = [
  {
    id: "scalingo-osc-fr1",
    name: "Scalingo osc-fr1",
    provider: "Scalingo (Outscale / Dassault)",
    city: "Pariisi",
    country: "Ranska",
    x: 478,
    y: 282,
    tier: "eu_sovereign",
    jurisdiction: "Ranska / EU (SecNumCloud-pohjainen)",
    cloudActExposure: "Ei US CLOUD Act -omistajuutta (EU-yhtiö)",
    aiTrainingPolicy: "Ei käytä asiakasdataa mallien koulutukseen",
    usedInOpseuranta: true,
    summary:
      "Opseurannan tuotanto-PaaS ja PostgreSQL 17 -tietokanta sijaitsevat täällä. Vahva EU-lainsäädännön suoja.",
  },
  {
    id: "hetzner-hel1",
    name: "Hetzner hel1 / fsn1",
    provider: "Hetzner Online",
    city: "Helsinki / Falkenstein",
    country: "Suomi / Saksa",
    x: 695,
    y: 138,
    tier: "eu_sovereign",
    jurisdiction: "Saksa / Suomi (ISO 27001)",
    cloudActExposure: "Ei US CLOUD Act -omistajuutta (saksalainen perheyhtiö)",
    aiTrainingPolicy: "Perusinfra, ei mallikoulutusta",
    usedInOpseuranta: false,
    summary:
      "Edullinen eurooppalainen pilvi-infra esimerkiksi omille VPS- tai Docker-palvelimille.",
  },
  {
    id: "upcloud-fi-hel",
    name: "UpCloud fi-hel",
    provider: "UpCloud",
    city: "Helsinki",
    country: "Suomi",
    x: 660,
    y: 156,
    tier: "eu_sovereign",
    jurisdiction: "Suomi / EU",
    cloudActExposure: "Ei US CLOUD Act -omistajuutta (suomalainen yhtiö)",
    aiTrainingPolicy: "Perusinfra, ei mallikoulutusta",
    usedInOpseuranta: false,
    summary:
      "Suomalainen vaihtoehto matalan viiveen EU-sovelluksille ja hallituille PostgreSQL-kannoille.",
  },
  {
    id: "ovh-eu",
    name: "OVHcloud EU",
    provider: "OVHcloud",
    city: "Roubaix / Frankfurt",
    country: "Ranska / Saksa",
    x: 525,
    y: 248,
    tier: "eu_sovereign",
    jurisdiction: "Ranska / EU",
    cloudActExposure: "Ei US CLOUD Act -omistajuutta",
    aiTrainingPolicy: "Oma eurooppalainen pilvi- ja AI-ekosysteemi",
    usedInOpseuranta: false,
    summary:
      "Euroopan suurin pilvitoimittaja, vahva erityisesti julkishallinnon ja EU-datavaatimusten kanssa.",
  },
  {
    id: "gcp-hamina",
    name: "Google Cloud europe-north1",
    provider: "Google (Vertex AI)",
    city: "Hamina",
    country: "Suomi",
    x: 730,
    y: 146,
    tier: "us_eu_region",
    jurisdiction: "Suomi / EU-konesali (GDPR + DPF)",
    cloudActExposure: "US-emoyhtiö (CLOUD Act -ulottuvuus sopimuksista huolimatta)",
    aiTrainingPolicy: "Vertex AI: dataa ei käytetä koulutukseen; AI Studio Free poikkeaa",
    usedInOpseuranta: false,
    summary:
      "Erinomainen sijainti Suomessa ja täysi GDPR-alue, mutta huomioi ero Vertex AI:n ja ilmaisen AI Studion välillä.",
  },
  {
    id: "azure-sweden",
    name: "Azure swedencentral",
    provider: "Microsoft",
    city: "Gävle",
    country: "Ruotsi",
    x: 590,
    y: 162,
    tier: "us_eu_region",
    jurisdiction: "Ruotsi / EU Data Boundary",
    cloudActExposure: "US-emoyhtiö (EU Data Boundary + DPF)",
    aiTrainingPolicy: "Enterprise / Azure OpenAI ei kouluta asiakasdatalla",
    usedInOpseuranta: false,
    summary:
      "Hyvä opiskelijakohde Azure for Students -krediiteille pohjoismaisessa konesalissa.",
  },
  {
    id: "azure-dublin",
    name: "Azure northeurope",
    provider: "Microsoft",
    city: "Dublin",
    country: "Irlanti",
    x: 365,
    y: 222,
    tier: "us_eu_region",
    jurisdiction: "Irlanti / EU Data Boundary",
    cloudActExposure: "US-emoyhtiö (EU Data Boundary + DPF)",
    aiTrainingPolicy: "Enterprise-ehdot suojaavat koulutuskäytöltä",
    usedInOpseuranta: false,
    summary:
      "Yleinen EU-oletusalue monissa opiskelijaprojekteissa ja koulutusmateriaaleissa.",
  },
  {
    id: "cloudflare-edge",
    name: "Cloudflare EU Edge",
    provider: "Cloudflare",
    city: "Helsinki / Tukholma / EU",
    country: "EU Edge",
    x: 618,
    y: 196,
    tier: "us_eu_region",
    jurisdiction: "Globaali reunaverkko (Data Localization Suite maksullinen)",
    cloudActExposure: "US-emoyhtiö",
    aiTrainingPolicy: "Ei kouluta proxyn läpi kulkevalla liikenteellä",
    usedInOpseuranta: true,
    summary:
      "Käytössä Opseurannan DNS-, SSL-, Proxy- ja Turnstile-suojauksessa (0 €).",
  },
  {
    id: "us-ai-endpoints",
    name: "US AI API -päätepisteet",
    provider: "OpenAI / Anthropic / Cursor / AI Studio Free",
    city: "US-East / US-West",
    country: "Yhdysvallat",
    x: 155,
    y: 270,
    tier: "us_default",
    jurisdiction: "Yhdysvallat (DPF / DPA tarkistettava)",
    cloudActExposure: "Suora US-jurisdiktio",
    aiTrainingPolicy: "Vaihtelee: ilmais- ja kuluttajatasoissa tarkista opt-out aina!",
    usedInOpseuranta: false,
    summary:
      "Älä lähetä henkilötunnuksia, arkaluontoista hyvinvointidataa tai salaisuuksia ennen ehtojen tarkistusta.",
  },
];

export const OPSEURANTA_STACK: StackItem[] = [
  {
    id: "antigravity",
    name: "Google Antigravity + .agents/rules/",
    role: "Agenttinen kehitysalusta",
    tier: "us_eu_region",
    whyUsed: "Yhdistää koodauksen, CLI-työkalut, verkkohaun ja pysyvät tietosuoja- ja UI-säännöt.",
  },
  {
    id: "nextjs",
    name: "Next.js 15 + TypeScript + Tailwind",
    role: "Full-stack web-sovellus",
    tier: "eu_sovereign",
    whyUsed: "Avoimen lähdekoodin runko, ei toimittajalukkoa ja helppo ajaa Dockerissa tai PaaS:ssa.",
  },
  {
    id: "postgres",
    name: "PostgreSQL 17 + Drizzle (pg)",
    role: "Tietokanta & migraatiot",
    tier: "eu_sovereign",
    whyUsed: "Standardi SQL-ajuri ja eristetty wellbeing-skeema (GDPR 9 art.).",
  },
  {
    id: "scalingo",
    name: "Scalingo (osc-fr1, Pariisi)",
    role: "EU-tuotanto-PaaS",
    tier: "eu_sovereign",
    whyUsed: "Eurooppalainen toimija (Outscale) + automaattinen deploy GitHubista.",
  },
  {
    id: "cloudflare",
    name: "Cloudflare Proxy + Turnstile",
    role: "Reunasuojaus & bottiesto",
    tier: "us_eu_region",
    whyUsed: "Ilmainen ja rajaton Turnstile, Full (strict) SSL ja DDoS-suoja.",
  },
  {
    id: "gh-actions",
    name: "GitHub Actions + Dependabot + Lighthouse CI",
    role: "Automaattinen laadunvarmistus",
    tier: "us_eu_region",
    whyUsed: "CI & Privacy Gate, viikoittainen Lighthouse-auditointi ja riippuvuuspäivitykset (0 €).",
  },
  {
    id: "gemini",
    name: "Gemini 2.5 Flash (/apuri)",
    role: "Tilaton opintoapuri",
    tier: "us_eu_region",
    whyUsed: "PII-suodatus ennen jokaista kutsua; keskustelu pysyy vain selaimen sessionStorage-muistissa.",
  },
];

export const TOOLING_FEED: ToolingFeedItem[] = [
  {
    id: "modern-web-v1",
    date: "2026-12-20",
    title: "Modern Web Guidance v1 & Baseline-first agenttikehityksessä",
    tags: ["CSS", "Responsiivisuus", "Saavutettavuus"],
    summary:
      "Kielimallit ehdottavat helposti vanhoja JS-kiertoteitä. Modern Web Guidance v1 ohjaa käyttämään suoraan Baseline-standardeja: dvh, text-wrap, tabular-nums, prefers-reduced-motion ja Array.toSorted().",
    takeaway: "Kytke legacy-scan suoraan CI-putkeen ja kirjaa UI-standardit .agents/rules/-sääntöön.",
    sourceUrl: "https://developer.chrome.com/blog/modern-web-guidance-v1",
  },
  {
    id: "eu-sovereignty-truth",
    date: "2026-12-20",
    title: "EU-konesali ei ole sama asia kuin EU-suvereeni",
    tags: ["EU-suvereniteetti", "GDPR", "Pilvi"],
    summary:
      "Vaikka palvelin sijaitsee Suomessa tai Ruotsissa, yhdysvaltalaisen emoyhtiön hallinnoima palvelu kuuluu eri lainsäädännölliseen riskiluokkaan kuin aidosti eurooppalainen toimija (esim. Scalingo/Outscale, Hetzner, UpCloud).",
    takeaway: "Erottele data: arkaluontoinen tieto EU-suvereeniin kantaan, julkinen reunasuojaus globaaliin CDN:ään.",
  },
  {
    id: "cursor-edu-ended",
    date: "2026-12-20",
    title: "Cursorin 1 vuoden ilmainen opiskelijaetu loppui — seuraa tarkistuspäivää",
    tags: ["Opiskelijaedut", "AI-työkalut"],
    summary:
      "Opiskelijoiden AI-edut muuttuvat nopeasti väärinkäytösten vuoksi. Vanhat blogit ja videot lupaavat edelleen etuja, jotka eivät enää ole auki uusille käyttäjille.",
    takeaway: "Pidä jokaisella edulla verifiedAt-päivä ja oma uusintamuistutus.",
  },
  {
    id: "public-repo-defense",
    date: "2026-12-20",
    title: "4-kerroksinen suojaus julkisessa GitHub-repossa",
    tags: ["Tietoturva", "GitHub Actions", "Cloudflare"],
    summary:
      "Pelkkä käyttöliittymäelementtien piilottaminen ei suojaa mitään. Jokainen API-reitti vaatii oman requireAuth()-tarkistuksen, Origin/CSRF-suojan, rate limitin ja Privacy Gaten CI:ssä.",
    takeaway: "Testaa myös tuotanto ilman evästettä (curl) ja varmista, ettei CI:hin rakenneta takaportteja.",
  },
];
