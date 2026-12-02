import "server-only";
import { getValidGoogleAccessToken } from "@/lib/google/accounts";
import { createResumableUploadSession, createTaggedFolder, findFolderByAppProperty, findOrCreateFolder, getFileParents, moveFile, trashFile, uploadFile } from "@/lib/google/drive";
import { getBoardDriveAccount } from "@/lib/board/teamDrive";
import type { DocCategory } from "@/lib/hr/types";

// Fichiers des dossiers salariés : Drive du board (rien dans Supabase Storage), derrière cette
// interface — le passage à OneDrive / Microsoft 365 ne touchera que ce fichier. Jamais partagés :
// servis par /api/hr/file après contrôle des droits (src/lib/hr/access.ts).
//
// Arborescence :
//   Dossiers salariés / <NOM Prénom> / Documents permanents
//   Dossiers salariés / <NOM Prénom> / <année> / Fiches de paie | Documents | Entretiens
// Le dossier d'une personne est étiqueté (propriété d'application « hrPersonId ») : il est retrouvé et
// renommé même si la personne change de nom. Chaque fichier porte « hrDocId » (contrôle à la confirmation).

export const MAX_HR_FILE_BYTES = 25 * 1024 * 1024;

const ROOT = "Dossiers salariés";
const PERSON_KEY = "hrPersonId";
export const DOC_KEY = "hrDocId";

const clean = (s: string) => s.replace(/[/\\:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "Sans nom";

export type HrFolder = { personId: string; personName: string; year: number | null; sub: "Documents permanents" | "Fiches de paie" | "Documents" | "Entretiens" };

export const folderFor = (personId: string, personName: string, category: DocCategory, year: number): HrFolder =>
  category === "permanent"
    ? { personId, personName, year: null, sub: "Documents permanents" }
    : { personId, personName, year, sub: category === "paie" ? "Fiches de paie" : "Documents" };

export interface HrStorage {
  /** Session d'envoi Drive : le navigateur y pousse le fichier par morceaux (relais /api/publications/drive/chunk). */
  createUpload(folder: HrFolder, file: { name: string; mimeType: string }, docId: string): Promise<string>;
  /** Le fichier envoyé est-il bien celui de ce document (étiquette, pas à la corbeille) ? */
  verify(fileRef: string, docId: string): Promise<boolean>;
  /** Contenu du fichier (réponse Google, à relayer telle quelle). */
  fetch(fileRef: string): Promise<Response>;
  /** Dépôt direct d'un fichier produit par le serveur (PDF d'entretien signé). */
  put(folder: HrFolder, file: { name: string; mimeType: string; data: Buffer }): Promise<string>;
  /** À la corbeille du Drive (récupérable 30 jours). */
  remove(fileRef: string): Promise<void>;
}

export async function getHrStorage(): Promise<HrStorage> {
  const account = await getBoardDriveAccount();
  if (!account) throw new Error("Le Drive du board n'est pas connecté (Paramètres → Drive) : impossible de ranger le fichier.");

  const personFolder = async (personId: string, personName: string) => {
    const root = (await findOrCreateFolder(account, { name: ROOT })).id;
    const name = clean(personName);
    const existing = await findFolderByAppProperty(account, PERSON_KEY, personId);
    if (!existing) return (await createTaggedFolder(account, { name, parentId: root, appProperties: { [PERSON_KEY]: personId } })).id;
    if (existing.name !== name || !existing.parents.includes(root)) await moveFile(account, existing.id, { fromParents: existing.parents, toParent: root, name });
    return existing.id;
  };
  const folderId = async (f: HrFolder) => {
    let parent = await personFolder(f.personId, f.personName);
    if (f.year !== null) parent = (await findOrCreateFolder(account, { name: String(f.year), parentId: parent })).id;
    return (await findOrCreateFolder(account, { name: f.sub, parentId: parent })).id;
  };

  return {
    async createUpload(folder, file, docId) {
      const { uploadUrl } = await createResumableUploadSession(account, {
        name: clean(file.name),
        parentId: await folderId(folder),
        mimeType: file.mimeType || "application/octet-stream",
        appProperties: { [DOC_KEY]: docId },
      });
      return uploadUrl;
    },
    async verify(fileRef, docId) {
      try {
        const meta = await getFileParents(account, fileRef);
        return !meta.trashed && meta.appProperties[DOC_KEY] === docId;
      } catch {
        return false;
      }
    },
    async fetch(fileRef) {
      const token = await getValidGoogleAccessToken(account);
      return fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileRef)}?alt=media`, { headers: { Authorization: `Bearer ${token}` } });
    },
    async put(folder, file) {
      const created = await uploadFile(account, { name: clean(file.name), parentId: await folderId(folder), mimeType: file.mimeType, data: file.data });
      return created.id;
    },
    async remove(fileRef) {
      await trashFile(account, fileRef);
    },
  };
}
