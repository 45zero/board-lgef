// Ouvrir un autre module du board depuis un écran (ex. Inscriptions → « Gérer les annuaires » ouvre
// Cartographie → Annuaires). BoardShell écoute l'événement ; la section attend que l'écran la lise
// (il peut ne pas être encore monté au moment du clic).

export const OPEN_APP_EVENT = "board:open-app";

export type OpenAppDetail = { app: string; section?: string };

const pendingSections = new Map<string, string>();

export function openBoardApp(app: string, section?: string) {
  if (section) pendingSections.set(app, section);
  window.dispatchEvent(new CustomEvent<OpenAppDetail>(OPEN_APP_EVENT, { detail: { app, section } }));
}

/** Section demandée pour ce module, sans l'effacer (lecture pure, utilisable dans un useState). */
export function peekPendingSection(app: string) {
  return pendingSections.get(app) ?? null;
}

export function clearPendingSection(app: string) {
  pendingSections.delete(app);
}
