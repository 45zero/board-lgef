// Districts du Grand Est, pour l'onglet Annuaire de FIEF : lus dans le « Centre de gestion » des
// extractions de licences (« DISTRICT MOSELLAN », plusieurs séparés par « · »), sinon déduits du
// code postal des fiches (annuaires de clubs, de présidents…).

export const FIEF_DISTRICTS = [
  { id: "alsace", label: "Alsace", depts: ["67", "68"], match: "DISTRICT D'ALSACE" },
  { id: "ardennes", label: "Ardennes", depts: ["08"], match: "DISTRICT DES ARDENNES" },
  { id: "aube", label: "Aube", depts: ["10"], match: "DISTRICT AUBE" },
  { id: "haute-marne", label: "Haute-Marne", depts: ["52"], match: "DISTRICT HAUTE MARNE" },
  { id: "marne", label: "Marne", depts: ["51"], match: "DISTRICT MARNE" },
  { id: "meurthe-et-moselle", label: "Meurthe-et-Moselle", depts: ["54"], match: "DISTRICT MEURTHE ET MOSELLE" },
  { id: "meuse", label: "Meuse", depts: ["55"], match: "DISTRICT MEUSE" },
  { id: "moselle", label: "Moselle", depts: ["57"], match: "DISTRICT MOSELLAN" },
  { id: "vosges", label: "Vosges", depts: ["88"], match: "DISTRICT VOSGES" },
] as const;

export type FiefDistrict = (typeof FIEF_DISTRICTS)[number]["id"];

export const districtLabel = (id: FiefDistrict) => FIEF_DISTRICTS.find((d) => d.id === id)?.label ?? id;

export function districtsOf(centre: string | null | undefined, postalCode: string | null | undefined): FiefDistrict[] {
  const out = new Set<FiefDistrict>();
  for (const part of (centre ?? "").split("·")) {
    const p = part.trim().toUpperCase().replace(/’/g, "'");
    const d = FIEF_DISTRICTS.find((x) => x.match === p);
    if (d) out.add(d.id);
  }
  if (out.size === 0) {
    const dept = (postalCode ?? "").trim().slice(0, 2);
    const d = FIEF_DISTRICTS.find((x) => (x.depts as readonly string[]).includes(dept));
    if (d) out.add(d.id);
  }
  return [...out];
}
