// Fonctions des contacts d'annuaire, pour filtrer les envois groupés de FIEF (onglet Annuaire) :
// déduites du « Code catégorie » des extractions de licences (plusieurs licences séparées par « · »,
// ex. « DF · SEF » = dirigeante et joueuse senior) ; « Présidente » = fiche d'un annuaire de
// présidents de club (le fichier des licences ne le précise pas).

export const FIEF_ROLES = [
  { id: "presidente", label: "Présidente de club" },
  { id: "dirigeante", label: "Dirigeante" },
  { id: "educatrice", label: "Éducatrice / animatrice" },
  { id: "senior", label: "Joueuse senior" },
  { id: "jeune", label: "Jeune joueuse (U6 – U18)" },
  { id: "arbitre", label: "Arbitre" },
  { id: "loisir", label: "Foot loisir / santé" },
  { id: "instances", label: "Commissions, comités, technique" },
  { id: "volontaire", label: "Volontaire" },
] as const;

export type FiefRole = (typeof FIEF_ROLES)[number]["id"];

function roleOfCode(code: string): FiefRole | null {
  const c = code.trim().toUpperCase();
  if (!c) return null;
  if (c === "DF" || c === "DI") return "dirigeante";
  if (c === "EF" || c === "EA") return "educatrice";
  if (c === "AR") return "arbitre";
  if (c === "FL" || c === "FT") return "loisir";
  if (c === "VO") return "volontaire";
  if (c === "AD" || c === "MO" || c === "MI") return "instances";
  if (c.startsWith("SE")) return "senior"; // SEF, SESF, SE3F (U19 / U20 comprises)
  if (c === "U19") return "senior";
  if (c.startsWith("U") || c.startsWith("FA")) return "jeune"; // U13F, U15F, U18F, FAF, FASF…
  return null;
}

export function rolesOf(codes: string | null | undefined, listName: string): FiefRole[] {
  const roles = new Set<FiefRole>();
  for (const code of (codes ?? "").split("·")) {
    const r = roleOfCode(code);
    if (r) roles.add(r);
  }
  if (/pr[ée]sident/i.test(listName)) roles.add("presidente");
  return [...roles];
}
