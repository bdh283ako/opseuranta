export type StudyTrack = "software" | "digital" | "shared" | "other";

export interface TrackCourseInput {
  id: string;
  courseCode: string | null;
  name: string;
  credits: number;
  status: string;
  moduleName: string | null;
  externalSource: string | null;
  archivedByPeppi?: boolean;
  trackOverride?: StudyTrack | null;
  gradeNumeric?: number | null;
  gradeLabel?: string | null;
}

export interface ClassifiedCourse extends TrackCourseInput {
  track: StudyTrack;
  reason: string;
  isCompleted: boolean;
  isPlanned: boolean;
}

export interface TrackTotals {
  coreCompleted: number;
  corePlanned: number;
  sharedCompleted: number;
  sharedPlanned: number;
  totalCompleted: number;
  totalWithPlanned: number;
  missingFor30Now: number;
  missingFor30Planned: number;
  missingFor60Planned: number;
}

export interface TrackChallengeReport {
  software: TrackTotals;
  digital: TrackTotals;
  unclassifiedCredits: number;
  dominantNow: "software" | "digital" | "balanced";
  dominantPlanned: "software" | "digital" | "balanced";
  gapNow: number;
  gapPlanned: number;
  challenges: string[];
  differenceMatrix: Array<{
    dimension: string;
    software: string;
    digital: string;
  }>;
  courses: ClassifiedCourse[];
}

const SHARED_KEYWORDS = [
  "front end",
  "frontend",
  "react",
  "vue",
  "next.js",
  "typescript",
  "javascript",
  "web-ohjelmointi",
  "web-kehitys",
  "www",
  "ohjelmistoprojekti",
];

const SOFTWARE_KEYWORDS = [
  "backend",
  "palvelin",
  "tietokanta",
  "sql",
  "devops",
  "algoritm",
  "ohjelmistotuotanto",
  "ohjelmointi",
  "testaus",
  "java",
  "python",
  "c#",
  "mobiili",
  "arkkitehtuuri",
  "pilvi",
  "api",
  "linux",
  "docker",
  "tietoturva",
  "git",
  "full stack",
  "fullstack",
];

const DIGITAL_KEYWORDS = [
  "palvelumuotoilu",
  "service design",
  "ux",
  "ui",
  "käytettävyys",
  "käyttäjäkokemus",
  "digitaalinen palvelu",
  "digipalvelu",
  "konseptointi",
  "liiketoimintamalli",
  "analytiikka",
  "saavutettavuus",
  "asiakasymmärrys",
  "sisällöntuotanto",
  "markkinointi",
  "prototyyppi",
];

export function classifyCourseTrack(c: TrackCourseInput): {
  track: StudyTrack;
  reason: string;
} {
  if (c.trackOverride) {
    return { track: c.trackOverride, reason: "Käsin valittu" };
  }

  const code = (c.courseCode ?? "").toUpperCase().trim();
  const name = c.name.toLowerCase();

  if (SHARED_KEYWORDS.some((kw) => name.includes(kw))) {
    return { track: "shared", reason: "Yhteinen silta (Front End / Web)" };
  }

  if (code.startsWith("SOF")) {
    return { track: "software", reason: "SOF-kurssikoodi" };
  }
  if (SOFTWARE_KEYWORDS.some((kw) => name.includes(kw))) {
    return { track: "software", reason: "Ohjelmistokehitys-aihe" };
  }

  if (code.startsWith("DIG")) {
    return { track: "digital", reason: "DIG-kurssikoodi" };
  }
  if (DIGITAL_KEYWORDS.some((kw) => name.includes(kw))) {
    return { track: "digital", reason: "Digipalvelut-aihe" };
  }

  return { track: "other", reason: "Muu / yleisopinnot / luokittelematon" };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function computeTrackAlignment(
  input: TrackCourseInput[]
): TrackChallengeReport {
  const active = input.filter(
    (c) => c.status !== "dropped" && c.archivedByPeppi !== true
  );

  let swCoreDone = 0;
  let swCorePlan = 0;
  let digCoreDone = 0;
  let digCorePlan = 0;
  let sharedDone = 0;
  let sharedPlan = 0;
  let unclassifiedCredits = 0;

  const courses: ClassifiedCourse[] = active.map((c) => {
    const { track, reason } = classifyCourseTrack(c);
    const isCompleted =
      c.status === "completed" || c.status === "awaiting_grade";
    const isPlanned =
      c.status === "in_progress" ||
      c.status === "enrolled" ||
      c.status === "planned";
    const cr = Number(c.credits) || 0;

    if (isCompleted) {
      if (track === "software") swCoreDone += cr;
      else if (track === "digital") digCoreDone += cr;
      else if (track === "shared") sharedDone += cr;
      else unclassifiedCredits += cr;
    } else if (isPlanned) {
      if (track === "software") swCorePlan += cr;
      else if (track === "digital") digCorePlan += cr;
      else if (track === "shared") sharedPlan += cr;
      else unclassifiedCredits += cr;
    }

    return {
      ...c,
      credits: cr,
      track,
      reason,
      isCompleted,
      isPlanned,
    };
  });

  const buildTotals = (coreDone: number, corePlan: number): TrackTotals => {
    const totalCompleted = round1(coreDone + sharedDone);
    const totalWithPlanned = round1(
      coreDone + sharedDone + corePlan + sharedPlan
    );
    return {
      coreCompleted: round1(coreDone),
      corePlanned: round1(corePlan),
      sharedCompleted: round1(sharedDone),
      sharedPlanned: round1(sharedPlan),
      totalCompleted,
      totalWithPlanned,
      missingFor30Now: round1(Math.max(0, 30 - totalCompleted)),
      missingFor30Planned: round1(Math.max(0, 30 - totalWithPlanned)),
      missingFor60Planned: round1(Math.max(0, 60 - totalWithPlanned)),
    };
  };

  const software = buildTotals(swCoreDone, swCorePlan);
  const digital = buildTotals(digCoreDone, digCorePlan);

  const coreDiffNow = round1(swCoreDone - digCoreDone);
  const coreDiffPlan = round1(
    swCoreDone + swCorePlan - (digCoreDone + digCorePlan)
  );

  const dominantNow: TrackChallengeReport["dominantNow"] =
    Math.abs(coreDiffNow) < 0.1
      ? "balanced"
      : coreDiffNow > 0
        ? "software"
        : "digital";

  const dominantPlanned: TrackChallengeReport["dominantPlanned"] =
    Math.abs(coreDiffPlan) < 0.1
      ? "balanced"
      : coreDiffPlan > 0
        ? "software"
        : "digital";

  const gapNow = round1(Math.abs(coreDiffNow));
  const gapPlanned = round1(Math.abs(coreDiffPlan));

  const challenges: string[] = [];

  const totalShared = round1(sharedDone + sharedPlan);
  if (totalShared > 0) {
    challenges.push(
      `${totalShared} op pisteistäsi on yhteisiä siltakursseja (esim. Front End / Web) — ne eivät vielä erota Ohjelmistokehitystä ja Digipalveluita toisistaan.`
    );
  }

  if (dominantPlanned === "balanced") {
    challenges.push(
      "Ydinkurssisi ovat tasan. Jos et valitse selkeää painopistettä, profiilisi jää yleisluontoiseksi kummankin suuntautumisen väliin."
    );
  } else {
    const leader =
      dominantPlanned === "software"
        ? "Ohjelmistokehitys"
        : "Digitaaliset palvelut";
    const trailer =
      dominantPlanned === "software"
        ? "Digitaaliset palvelut"
        : "Ohjelmistokehitys";
    challenges.push(
      `Suunnitelmasi vetää kohti polkua ${leader} (${gapPlanned} op ydinkurssietumatka). Polun ${trailer} nostaminen ohi vaatii vähintään ${round1(gapPlanned + 5)} op sen omia ydinkursseja.`
    );
  }

  if (unclassifiedCredits > 0) {
    challenges.push(
      `${round1(unclassifiedCredits)} op kursseista on luokittelemattomia yleis- tai muita opintoja — tarkista alta, ettei mittari jätä olennaista suuntautumiskurssia huomaamatta.`
    );
  }

  challenges.push(
    "30 op riittää paperilla suuntautumiseen, mutta työmarkkinalla ja opinnäytetyössä ero näkyy vasta kun ydinkursseja on selvästi enemmän kuin siltakursseja (60 op syvä profiili)."
  );

  const differenceMatrix = [
    {
      dimension: "Ydinkysymys",
      software: "Miten järjestelmä rakennetaan luotettavasti, testatusti ja skaalautuvasti?",
      digital: "Mitä palvelua kannattaa rakentaa ja miten käyttäjä & liiketoiminta kohtaavat?",
    },
    {
      dimension: "Tyypillinen tuotos",
      software: "API:t, tietokannat, arkkitehtuuri, CI/CD, automatisoidut testit.",
      digital: "Palvelukonsepti, UX/UI-prototyyppi, käyttäjätutkimus, liiketoimintamalli.",
    },
    {
      dimension: "Riski jos sekoittaa",
      software: "Rakennetaan teknisesti hieno järjestelmä väärään tarpeeseen.",
      digital: "Suunnitellaan hieno konsepti, jota ei pystytä viemään tuotantoon.",
    },
    {
      dimension: "Haaga-Helian polut",
      software: "Full Stack, Back End, Front End, Data/Tietokanta, DevOps.",
      digital: "Digitaalisen palvelun kehittäjä, Palvelumuotoilija, UX/UI, Front End.",
    },
  ];

  return {
    software,
    digital,
    unclassifiedCredits: round1(unclassifiedCredits),
    dominantNow,
    dominantPlanned,
    gapNow,
    gapPlanned,
    challenges,
    differenceMatrix,
    courses,
  };
}
