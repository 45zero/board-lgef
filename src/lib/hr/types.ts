// Dossiers salariés (sql/2026-12-02_dossiers_salaries.sql) : types partagés entre les server actions
// (src/app/actions/hr.ts) et l'écran Effectif (src/components/board/hr/).

import type { InterviewData, InterviewKind, InterviewStatus } from "@/lib/hr/forms";

export type DocCategory = "permanent" | "paie" | "autre";

export const PERMANENT_KINDS: { key: string; label: string; emoji: string }[] = [
  { key: "cni", label: "Carte d'identité", emoji: "🪪" },
  { key: "passeport", label: "Passeport", emoji: "🛂" },
  { key: "permis", label: "Permis de conduire", emoji: "🚗" },
  { key: "contrat", label: "Contrat de travail", emoji: "📝" },
  { key: "avenant", label: "Avenant", emoji: "🖊️" },
  { key: "rib", label: "RIB", emoji: "🏦" },
  { key: "carte_vitale", label: "Carte Vitale", emoji: "💳" },
  { key: "diplome", label: "Diplôme", emoji: "🎓" },
  { key: "titre_sejour", label: "Titre de séjour", emoji: "📄" },
  { key: "autre", label: "Autre document", emoji: "📎" },
];
export const kindLabel = (k: string | null) => PERMANENT_KINDS.find((x) => x.key === k)?.label ?? "Document";
export const kindEmoji = (k: string | null) => PERMANENT_KINDS.find((x) => x.key === k)?.emoji ?? "📎";

export const MONTHS_LONG = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export const MONTHS_SHORT = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."];

export const CONTRACT_TYPES = ["CDI", "CDD", "Alternance", "Stage", "Contrat aidé", "Autre"];

export type HrProfile = {
  jobTitle: string;
  direction: string;
  category: string;
  jobSince: string;
  categorySince: string;
  contractType: string;
  hiredOn: string;
};

export type HrDocument = {
  id: string;
  category: DocCategory;
  kind: string | null;
  title: string;
  year: number;
  month: number | null;
  fileName: string;
  mimeType: string | null;
  size: number | null;
  uploadedByName: string | null;
  createdAt: string;
  canDelete: boolean;
};

export type InterviewSummary = {
  id: string;
  kind: InterviewKind;
  year: number;
  status: InterviewStatus;
  type: string | null;
  interviewDate: string | null;
  interviewerName: string | null;
  completedAt: string | null;
  updatedAt: string;
};

export type DossierRights = {
  isSelf: boolean;
  /** Fiches de paie : le salarié et les comptes Accès RH seulement. */
  seePay: boolean;
  uploadPermanent: boolean;
  uploadPay: boolean;
  uploadOther: boolean;
  editProfile: boolean;
  createInterview: boolean;
};

export type Dossier = {
  person: { id: string; name: string; email: string | null; avatarUrl: string | null; managerName: string | null; employee: boolean };
  profile: HrProfile;
  documents: HrDocument[];
  interviews: InterviewSummary[];
  rights: DossierRights;
};

/** Carte d'une personne dans « Mes N-1 » / « Tout l'effectif ». */
export type HrPersonCard = {
  id: string;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  jobTitle: string | null;
  direction: string | null;
  managerName: string | null;
  /** Salarié (tech-salarie) : concerné par les entretiens. */
  employee: boolean;
  lastAnnual: { year: number; status: InterviewStatus } | null;
  /** Dernier entretien professionnel signé (date ISO), et l'état de celui en cours s'il y en a un. */
  lastProDone: string | null;
  proInProgress: InterviewStatus | null;
  documents: number;
  /** Mois de l'année en cours qui ont une fiche de paie (null : pas le droit de le savoir). */
  payMonths: number[] | null;
};

export type HrHome = {
  me: { id: string; name: string; isRh: boolean; isAdmin: boolean; hasReports: boolean };
  /** Entretiens qui attendent ma signature (comme salarié ou comme N+1). */
  toSign: { id: string; kind: InterviewKind; year: number; personName: string; role: "employee" | "manager" }[];
};

export type Signature = { name: string; image: string; signedAt: string; hash: string };

export type InterviewFull = {
  id: string;
  userId: string;
  kind: InterviewKind;
  year: number;
  status: InterviewStatus;
  interviewDate: string | null;
  convocationDate: string | null;
  data: InterviewData;
  changeRequest: string | null;
  sentAt: string | null;
  employeeSignature: Signature | null;
  managerSignature: Signature | null;
  completedAt: string | null;
  personName: string;
  interviewerName: string | null;
  rights: {
    /** Le N+1 (ou un compte RH) modifie le brouillon. */
    edit: boolean;
    /** Le salarié remplit ses champs et signe. */
    employee: boolean;
    /** Le N+1 contresigne. */
    managerSign: boolean;
    delete: boolean;
  };
};

/** Un entretien professionnel tous les 2 ans (Code du travail, art. L6315-1). */
export const PRO_INTERVAL_MONTHS = 24;

export const proDue = (lastProDone: string | null, hiredOn?: string | null): Date | null => {
  const from = lastProDone ?? hiredOn ?? null;
  if (!from) return null;
  const d = new Date(from);
  d.setMonth(d.getMonth() + PRO_INTERVAL_MONTHS);
  return d;
};

export const fileSize = (n: number | null) =>
  n === null ? "" : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} Ko` : `${(n / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
