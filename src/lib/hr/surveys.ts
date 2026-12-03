// Enquêtes de satisfaction RH (sql/2026-12-02_enquetes_rh.sql) : types, périodes, modèles et calculs
// statistiques partagés entre les server actions (src/app/actions/hr-surveys.ts) et l'écran
// (src/components/board/hr/SurveysTab.tsx, SurveyStats.tsx). Les statistiques sont calculées côté
// navigateur à partir des réponses brutes (quelques milliers au plus) : filtres instantanés.

export type QuestionType = "stars" | "smileys" | "choice" | "text";
export type Question = { id: string; type: QuestionType; label: string; options?: string[]; required?: boolean };
export type Recurrence = "once" | "daily" | "weekly" | "monthly";
export type Audience = "salaries" | "all";

export type Survey = {
  id: string;
  title: string;
  description: string;
  questions: Question[];
  audience: Audience;
  recurrence: Recurrence;
  startsOn: string;
  endsOn: string | null;
  active: boolean;
  /** Anonyme : la réponse n'est jamais liée à son auteur (seulement direction et N+1 direct, pour les groupes ≥ ANON_MIN). */
  anonymous: boolean;
  createdAt: string;
};

export type SurveyDraft = Omit<Survey, "id" | "createdAt">;

export type Answers = Record<string, string | number>;

/** userId null : réponse anonyme (direction et teamId = N+1 direct au moment de répondre). */
export type SurveyResponse = { id: string; surveyId: string; userId: string | null; direction: string | null; teamId: string | null; period: string; answers: Answers; score: number | null; createdAt: string };

/** En dessous de ce nombre de réponses anonymes, un groupe (jour, direction, équipe…) n'est pas affiché. */
export const ANON_MIN = 5;

export const QUESTION_TYPES: { type: QuestionType; label: string; emoji: string }[] = [
  { type: "smileys", label: "Smileys", emoji: "😄" },
  { type: "stars", label: "Étoiles", emoji: "⭐" },
  { type: "choice", label: "Choix", emoji: "🔘" },
  { type: "text", label: "Texte libre", emoji: "💬" },
];

export const RECURRENCE_LABELS: Record<Recurrence, string> = { once: "Une seule fois", daily: "Chaque jour", weekly: "Chaque semaine", monthly: "Chaque mois" };
export const AUDIENCE_LABELS: Record<Audience, string> = { salaries: "Les salariés", all: "Tous les utilisateurs" };

/** Les 5 niveaux d'une note (étoiles ou smileys) : 1 = très mal, 5 = très bien. */
export const LEVELS = [
  { value: 1, emoji: "😣", label: "Très mal" },
  { value: 2, emoji: "😕", label: "Pas terrible" },
  { value: 3, emoji: "😐", label: "Moyen" },
  { value: 4, emoji: "🙂", label: "Bien" },
  { value: 5, emoji: "😄", label: "Très bien" },
];
export const levelOf = (score: number) => LEVELS[Math.min(4, Math.max(0, Math.round(score) - 1))];

export const isRated = (q: Question) => q.type === "stars" || q.type === "smileys";

/** Note moyenne (1 à 5) des questions notées d'une réponse, null s'il n'y en a pas. */
export function scoreOf(questions: Question[], answers: Answers): number | null {
  const notes = questions
    .filter(isRated)
    .map((q) => Number(answers[q.id]))
    .filter((n) => n >= 1 && n <= 5);
  return notes.length ? Math.round((notes.reduce((a, b) => a + b, 0) / notes.length) * 100) / 100 : null;
}

/* ---------- Dates (jour civil de Paris) ---------- */

export const parisDay = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
export const shiftDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const mondayOf = (day: string) => shiftDays(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7));
export const monthOf = (day: string) => `${day.slice(0, 7)}-01`;

/** Période à laquelle on répond aujourd'hui. */
export function currentPeriod(s: Pick<Survey, "recurrence" | "startsOn">, today = parisDay()) {
  if (s.recurrence === "daily") return today;
  if (s.recurrence === "weekly") return mondayOf(today);
  if (s.recurrence === "monthly") return monthOf(today);
  return s.startsOn;
}

export const isOpen = (s: Pick<Survey, "active" | "startsOn" | "endsOn">, today = parisDay()) => s.active && s.startsOn <= today && (!s.endsOn || s.endsOn >= today);

export const periodLabel = (s: Pick<Survey, "recurrence">, period: string) => {
  const d = new Date(`${period}T12:00:00`);
  if (s.recurrence === "daily") return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  if (s.recurrence === "weekly") return `semaine du ${d.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`;
  if (s.recurrence === "monthly") return d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
};

/* ---------- Modèles ---------- */

const qid = () => Math.random().toString(36).slice(2, 9);

export const TEMPLATES: { key: string; emoji: string; title: string; text: string; build: () => Pick<Survey, "title" | "description" | "audience" | "recurrence" | "questions" | "anonymous"> }[] = [
  {
    key: "meteo",
    emoji: "🌤️",
    title: "Météo du jour",
    text: "Une question chaque jour : comment vous sentez-vous ? Le baromètre en continu.",
    build: () => ({
      title: "Météo du jour",
      description: "Comment vous sentez-vous aujourd'hui ? 10 secondes, un smiley.",
      audience: "salaries",
      recurrence: "daily",
      anonymous: false,
      questions: [
        { id: qid(), type: "smileys", label: "Comment vous sentez-vous aujourd'hui ?", required: true },
        { id: qid(), type: "text", label: "Un mot pour l'expliquer ? (facultatif)" },
      ],
    }),
  },
  {
    key: "hebdo",
    emoji: "📅",
    title: "Bilan de la semaine",
    text: "Charge, ambiance, reconnaissance : un point rapide chaque semaine.",
    build: () => ({
      title: "Bilan de la semaine",
      description: "Votre semaine en 4 questions.",
      audience: "salaries",
      recurrence: "weekly",
      anonymous: false,
      questions: [
        { id: qid(), type: "smileys", label: "Globalement, votre semaine ?", required: true },
        { id: qid(), type: "stars", label: "Votre charge de travail était-elle gérable ?", required: true },
        { id: qid(), type: "stars", label: "L'ambiance dans l'équipe", required: true },
        { id: qid(), type: "text", label: "Quelque chose à signaler ?" },
      ],
    }),
  },
  {
    key: "satisfaction",
    emoji: "🏆",
    title: "Satisfaction annuelle",
    text: "L'enquête complète : missions, management, conditions de travail, avenir.",
    build: () => ({
      title: "Enquête de satisfaction",
      description: "Votre avis compte : il nous aide à améliorer la vie à la Ligue.",
      audience: "salaries",
      recurrence: "once",
      anonymous: true,
      questions: [
        { id: qid(), type: "stars", label: "Intérêt de vos missions", required: true },
        { id: qid(), type: "stars", label: "Relation avec votre responsable", required: true },
        { id: qid(), type: "stars", label: "Conditions et outils de travail", required: true },
        { id: qid(), type: "stars", label: "Équilibre vie professionnelle / vie personnelle", required: true },
        { id: qid(), type: "stars", label: "Reconnaissance de votre travail", required: true },
        { id: qid(), type: "choice", label: "Vous voyez-vous encore à la Ligue dans 2 ans ?", options: ["Oui, sans hésiter", "Probablement", "Je ne sais pas", "Plutôt non"], required: true },
        { id: qid(), type: "text", label: "Qu'est-ce qui améliorerait votre quotidien ?" },
      ],
    }),
  },
];

export const newQuestion = (type: QuestionType): Question => ({ id: qid(), type, label: "", options: type === "choice" ? ["", ""] : undefined, required: type !== "text" });

/* ---------- Statistiques ---------- */

export type Granularity = "day" | "week" | "month";

export const bucketOf = (day: string, g: Granularity) => (g === "day" ? day : g === "week" ? mondayOf(day) : monthOf(day));

/** Toutes les cases de temps entre deux jours (axe continu, sans trous). */
export function buckets(from: string, to: string, g: Granularity): string[] {
  const out: string[] = [];
  let cur = bucketOf(from, g);
  while (cur <= to && out.length < 1000) {
    out.push(cur);
    if (g === "day") cur = shiftDays(cur, 1);
    else if (g === "week") cur = shiftDays(cur, 7);
    else {
      const d = new Date(`${cur}T12:00:00Z`);
      d.setUTCMonth(d.getUTCMonth() + 1);
      cur = d.toISOString().slice(0, 10);
    }
  }
  return out;
}

export const bucketLabel = (b: string, g: Granularity, long = false) => {
  const d = new Date(`${b}T12:00:00`);
  if (g === "month") return d.toLocaleDateString("fr-FR", { month: long ? "long" : "short", year: long ? "numeric" : "2-digit" });
  if (g === "week") return `${long ? "Semaine du " : ""}${d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`;
  return d.toLocaleDateString("fr-FR", long ? { weekday: "long", day: "numeric", month: "long" } : { day: "numeric", month: "short" });
};

export const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Répartition des notes arrondies 1..5. */
export function distribution(scores: number[]) {
  const d = [0, 0, 0, 0, 0];
  for (const s of scores) d[Math.min(4, Math.max(0, Math.round(s) - 1))]++;
  return d;
}

/** Indice de satisfaction (−100 à +100) : part des notes ≥ 4 moins part des notes ≤ 2 (à la manière d'un NPS). */
export function satisfactionIndex(scores: number[]) {
  if (!scores.length) return null;
  const good = scores.filter((s) => Math.round(s) >= 4).length;
  const bad = scores.filter((s) => Math.round(s) <= 2).length;
  return Math.round(((good - bad) / scores.length) * 100);
}
