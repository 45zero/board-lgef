import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { fiefUrl } from "@/lib/fief/shared";

// Lien « Ne plus recevoir ces e-mails » des envois groupés FIEF (onglet Annuaire du board) :
// l'adresse et sa signature, pour qu'on ne puisse pas désinscrire quelqu'un d'autre en changeant l'adresse.

function secret() {
  const s = process.env.UNSUBSCRIBE_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!s) throw new Error("Secret de désinscription absent.");
  return s;
}

const sign = (email: string) => createHmac("sha256", secret()).update(`unsubscribe:${email}`).digest("base64url").slice(0, 32);

export function unsubscribeUrl(email: string, mailingId?: string | null) {
  const e = email.trim().toLowerCase();
  const params = new URLSearchParams({ e: Buffer.from(e).toString("base64url"), t: sign(e) });
  if (mailingId) params.set("m", mailingId);
  return fiefUrl(`/desabonnement?${params.toString()}`);
}

/** Adresse du lien si la signature est bonne, sinon null. */
export function verifyUnsubscribe(encodedEmail: string, token: string): string | null {
  let email: string;
  try {
    email = Buffer.from(encodedEmail, "base64url").toString("utf8").trim().toLowerCase();
  } catch {
    return null;
  }
  if (!email.includes("@")) return null;
  const expected = Buffer.from(sign(email));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given) ? email : null;
}
