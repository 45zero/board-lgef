// Entretiens annuels et professionnels : rubriques reprises des fiches Excel « COMPTE RENDU D'ENTRETIEN
// ANNUEL » et « COMPTE RENDU D'ENTRETIEN PRO » (mêmes intitulés, mêmes listes de choix), décrites une
// seule fois ici pour l'écran de saisie (InterviewEditor), la signature et le PDF (src/lib/hr/pdf.ts).
// Ajouts assumés : un « ressenti » en smiley sur les thèmes abordés, le commentaire du collaborateur
// de l'entretien annuel (la fiche pro a déjà son « Avis du salarié »).

export type InterviewKind = "annuel" | "pro";
export type InterviewStatus = "draft" | "employee" | "manager" | "done";

export const KIND_LABELS: Record<InterviewKind, string> = { annuel: "Entretien annuel", pro: "Entretien professionnel" };
export const KIND_SHORT: Record<InterviewKind, string> = { annuel: "Annuel", pro: "Pro" };

export const STATUS_LABELS: Record<InterviewStatus, string> = {
  draft: "En préparation",
  employee: "À signer par le salarié",
  manager: "À signer par le N+1",
  done: "Signé",
};

/* ---------- Échelles (smileys) ---------- */

export type ScaleOption = { value: string; label: string; emoji: string; tone: "none" | "bad" | "mid" | "good" | "top" };
export type ScaleId = "objectif" | "attentes" | "ressenti";

export const SCALES: Record<ScaleId, ScaleOption[]> = {
  // Données!A18:A21
  objectif: [
    { value: "non évaluable", label: "Non évaluable", emoji: "🤷", tone: "none" },
    { value: "non atteint", label: "Non atteint", emoji: "😟", tone: "bad" },
    { value: "partiellement atteint", label: "Partiellement atteint", emoji: "😐", tone: "mid" },
    { value: "atteint", label: "Atteint", emoji: "😄", tone: "good" },
  ],
  // Données!A23:A26
  attentes: [
    { value: "non évaluable", label: "Non évaluable", emoji: "🤷", tone: "none" },
    { value: "inférieur aux attentes", label: "Inférieur aux attentes", emoji: "🙁", tone: "bad" },
    { value: "conforme aux attentes", label: "Conforme aux attentes", emoji: "🙂", tone: "good" },
    { value: "supérieur aux attentes", label: "Supérieur aux attentes", emoji: "🤩", tone: "top" },
  ],
  ressenti: [
    { value: "difficile", label: "Difficile", emoji: "😣", tone: "bad" },
    { value: "moyen", label: "Moyen", emoji: "😐", tone: "mid" },
    { value: "bien", label: "Bien", emoji: "🙂", tone: "good" },
    { value: "très bien", label: "Très bien", emoji: "😄", tone: "top" },
  ],
};

export const scaleOption = (scale: ScaleId, value: string | undefined) => SCALES[scale].find((o) => o.value === value);

/* ---------- Listes ---------- */

export const ANNUAL_TYPES = ["DEBUT SAISON", "MI-SAISON"];
export const PRO_NATURES = ["Périodique", "A l'initiative"];
export const CATEGORIES = ["A", "B", "C", "D", "E", "F", "G", "H"];
export const DIRECTIONS = [
  "Direction Générale",
  "Direction des activités sportives",
  "Comptabilité",
  "Equipe Technique Régionale",
  "Direction de l'arbitrage",
  "Direction du développement",
  "Direction Communication et Marketing",
];

/* ---------- Description des rubriques ---------- */

export type Column = {
  key: string;
  label: string;
  type: "text" | "longtext" | "choice" | "scale" | "date";
  options?: string[];
  scale?: ScaleId;
};

export type Field =
  | { kind: "text"; key: string; label: string; hint?: string; employee?: boolean }
  | { kind: "yesno"; key: string; label: string }
  | { kind: "table"; key: string; label?: string; columns: Column[]; rows: number; addLabel?: string }
  /** Lignes fixes (thèmes) : la première colonne est l'intitulé imposé. */
  | { kind: "themes"; key: string; label?: string; themeLabel: string; themes: { key: string; label: string }[]; columns: Column[] };

export type Section = { id: string; title: string; subtitle?: string; emoji: string; fields: Field[] };

const rated = (scale: ScaleId): Column[] => [
  { key: "title", label: "Intitulé", type: "text" },
  { key: "rating", label: "Appréciation", type: "scale", scale },
  { key: "comment", label: "Commentaire", type: "longtext" },
];

export const ANNUAL_SECTIONS: Section[] = [
  {
    id: "fiche",
    title: "La fiche de poste",
    emoji: "📋",
    fields: [
      { kind: "yesno", key: "jobSheetUpToDate", label: "Est-elle à jour ?" },
      { kind: "text", key: "jobSheetChanges", label: "Si non, quelles sont les évolutions doivent être apportées ?" },
    ],
  },
  {
    id: "objectifs",
    title: "Objectifs de l'année écoulée",
    subtitle: "Repris des objectifs fixés au dernier entretien annuel",
    emoji: "🎯",
    fields: [
      { kind: "table", key: "pastObjectives", columns: rated("objectif"), rows: 4, addLabel: "Ajouter un objectif" },
      { kind: "text", key: "globalAppraisal", label: "Appréciation globale de la réalisation des objectifs" },
    ],
  },
  {
    id: "missions",
    title: "Résultats professionnels — missions du poste",
    emoji: "📈",
    fields: [{ kind: "table", key: "results", columns: rated("attentes"), rows: 4, addLabel: "Ajouter une mission" }],
  },
  {
    id: "competences",
    title: "Compétences professionnelles et techniques",
    emoji: "🛠️",
    fields: [{ kind: "table", key: "skills", columns: rated("attentes"), rows: 4, addLabel: "Ajouter une compétence" }],
  },
  {
    id: "relationnel",
    title: "Qualités relationnelles",
    emoji: "🤝",
    fields: [{ kind: "table", key: "relational", columns: rated("attentes"), rows: 4, addLabel: "Ajouter une qualité" }],
  },
  {
    id: "formations",
    title: "Formations",
    emoji: "🎓",
    fields: [
      {
        kind: "table",
        key: "trainingsPast",
        label: "Formations année écoulée",
        rows: 2,
        addLabel: "Ajouter une formation suivie",
        columns: [
          { key: "title", label: "Formation", type: "text" },
          { key: "origin", label: "Origine de la demande", type: "choice", options: ["Collaborateur", "Employeur"] },
          { key: "state", label: "Etat", type: "choice", options: ["Suivie", "Non suivie"] },
          { key: "comment", label: "Commentaire", type: "longtext" },
        ],
      },
      {
        kind: "table",
        key: "trainingsNext",
        label: "Formations demandées pour l'année à venir",
        rows: 2,
        addLabel: "Ajouter une demande",
        columns: [
          { key: "title", label: "Formation", type: "text" },
          { key: "priority", label: "Priorité", type: "choice", options: ["Haute", "Moyenne", "Basse"] },
          { key: "nature", label: "Nature", type: "choice", options: ["Liée au poste", "Non Liée au poste"] },
          { key: "comment", label: "Commentaire", type: "longtext" },
        ],
      },
    ],
  },
  {
    id: "avenir",
    title: "Objectifs pour l'année à venir",
    subtitle: "Ils seront repris automatiquement au prochain entretien annuel",
    emoji: "🚀",
    fields: [
      {
        kind: "table",
        key: "nextObjectives",
        rows: 4,
        addLabel: "Ajouter un objectif",
        columns: [
          { key: "title", label: "Intitulé", type: "text" },
          { key: "associatedTo", label: "Associé à", type: "choice", options: ["Collaborateur", "Direction"] },
          { key: "deadline", label: "Délai", type: "text" },
          { key: "indicator", label: "Indicateur", type: "text" },
        ],
      },
    ],
  },
  {
    id: "themes",
    title: "Autres thèmes abordés lors de l'entretien",
    emoji: "💬",
    fields: [
      {
        kind: "themes",
        key: "themes",
        themeLabel: "Thème",
        themes: [
          { key: "organisation", label: "Organisation du travail" },
          { key: "charge", label: "Charge de travail" },
          { key: "amplitude", label: "Amplitude des journées d'activité" },
          { key: "articulation", label: "Articulation activité professionnelle et vie personnelle et familiale" },
          { key: "remuneration", label: "Rémunération" },
        ],
        columns: [
          { key: "mood", label: "Ressenti", type: "scale", scale: "ressenti" },
          { key: "observations", label: "Observations - constats", type: "longtext" },
          { key: "comment", label: "Commentaire", type: "longtext" },
        ],
      },
    ],
  },
  {
    id: "collaborateur",
    title: "Commentaire du collaborateur",
    subtitle: "Rempli par le salarié avant de signer",
    emoji: "✍️",
    fields: [{ kind: "text", key: "employeeComment", label: "Commentaire du collaborateur", employee: true }],
  },
];

export const PRO_SECTIONS: Section[] = [
  {
    id: "bilan",
    title: "Bilan de la période écoulée depuis le dernier entretien",
    emoji: "🔁",
    fields: [
      {
        kind: "themes",
        key: "review",
        themeLabel: "Thème",
        themes: [
          { key: "formations", label: "Formations" },
          { key: "certifications", label: "Certifications" },
          { key: "autres", label: "Autres actions menées" },
        ],
        columns: [
          { key: "observations", label: "Observations - constats - date", type: "longtext" },
          { key: "comment", label: "Commentaire", type: "longtext" },
        ],
      },
    ],
  },
  {
    id: "poste",
    title: "Poste de travail actuel",
    emoji: "💼",
    fields: [
      { kind: "text", key: "missions", label: "Missions ou activités du salarié" },
      { kind: "text", key: "strengths", label: "Points forts de l'activité, compétences mobilisées et à développer" },
      { kind: "text", key: "motivations", label: "Intérêts / motivations" },
    ],
  },
  {
    id: "perspectives",
    title: "Perspectives d'évolution professionnelle",
    emoji: "🧭",
    fields: [
      { kind: "text", key: "leagueNeeds", label: "Evolution des besoins en compétences de la Ligue" },
      { kind: "text", key: "jobEvolutions", label: "Evolutions possibles ou prévisibles de l'emploi du salarié" },
      { kind: "text", key: "employeeProjects", label: "Projets professionnels du salarié" },
      { kind: "text", key: "progression", label: "Après échange, perspectives de progression" },
    ],
  },
  {
    id: "actions",
    title: "Actions envisageables",
    emoji: "✅",
    fields: [
      {
        kind: "themes",
        key: "actions",
        themeLabel: "Thème",
        themes: [
          { key: "competences", label: "Acquisition de nouvelles compétences dans des activités déjà réalisées" },
          { key: "activites", label: "Nouvelles activités à réaliser" },
          { key: "fonction", label: "Changement de fonction ou de poste" },
          { key: "formation", label: "Actions de formation" },
          { key: "accompagnement", label: "Accompagnement interne" },
          { key: "organisation", label: "Modification de l'organisation du travail" },
          { key: "autre", label: "Autre" },
        ],
        columns: [
          { key: "date", label: "Date prévisionnelle", type: "date" },
          { key: "modalities", label: "Modalités", type: "longtext" },
        ],
      },
    ],
  },
  {
    id: "avis",
    title: "Avis",
    emoji: "🗣️",
    fields: [
      { kind: "text", key: "managerOpinion", label: "Avis de la personne chargée de l'entretien" },
      { kind: "text", key: "employeeOpinion", label: "Avis du salarié", hint: "Rempli par le salarié avant de signer", employee: true },
    ],
  },
];

export const sectionsOf = (kind: InterviewKind) => (kind === "annuel" ? ANNUAL_SECTIONS : PRO_SECTIONS);

/** Clés que le salarié remplit lui-même (à l'étape de sa signature). */
export const employeeKeys = (kind: InterviewKind) =>
  sectionsOf(kind)
    .flatMap((s) => s.fields)
    .filter((f) => f.kind === "text" && f.employee)
    .map((f) => f.key);

/* ---------- Données ---------- */

export type Row = Record<string, string>;
export type InterviewData = {
  /** Type (annuel : DEBUT SAISON / MI-SAISON) ou nature (pro : Périodique / A l'initiative). */
  type?: string;
  identity?: Identity;
  [key: string]: unknown;
};

/** Identité reprise en tête du compte rendu (figée à l'envoi au salarié). */
export type Identity = {
  lastName: string;
  firstName: string;
  direction: string;
  jobTitle: string;
  jobSince: string;
  category: string;
  categorySince: string;
  managerName: string;
  interviewerLastName: string;
  interviewerFirstName: string;
  interviewerJobTitle: string;
};

export const emptyIdentity = (): Identity => ({
  lastName: "",
  firstName: "",
  direction: "",
  jobTitle: "",
  jobSince: "",
  category: "",
  categorySince: "",
  managerName: "",
  interviewerLastName: "",
  interviewerFirstName: "",
  interviewerJobTitle: "",
});

export const rowsOf = (data: InterviewData, key: string): Row[] => (Array.isArray(data[key]) ? (data[key] as Row[]) : []);
export const textOf = (data: InterviewData, key: string): string => (typeof data[key] === "string" ? (data[key] as string) : "");
export const themesOf = (data: InterviewData, key: string): Record<string, Row> =>
  data[key] && typeof data[key] === "object" && !Array.isArray(data[key]) ? (data[key] as Record<string, Row>) : {};

const filled = (v: unknown): boolean =>
  typeof v === "string" ? v.trim().length > 0 : Array.isArray(v) ? v.some(filled) : v && typeof v === "object" ? Object.values(v).some(filled) : false;

/** Avancement d'une rubrique : nombre de champs renseignés sur le total (pour la barre de progression). */
export function sectionProgress(section: Section, data: InterviewData) {
  const fields = section.fields.filter((f) => !(f.kind === "text" && f.employee));
  if (!fields.length) return { done: 0, total: 0 };
  return { done: fields.filter((f) => filled(data[f.key])).length, total: fields.length };
}
