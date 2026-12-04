"use server";

import { createClient } from "@/lib/supabase/server";
import { isEventScriptConfigured, writeEventScript } from "@/lib/board/eventScript";

// Bouton « Rédiger le script » du champ Descriptif / Script (voir eventScript.ts). L'événement peut
// ne pas être encore enregistré : le navigateur envoie ce qui est saisi dans la fiche.

export type EventScriptInput = {
  brief: string;
  title: string;
  category: string;
  location: string;
  /** Date(s) déjà mises en forme côté navigateur. */
  when: string;
};

export async function proposeEventScript(input: EventScriptInput): Promise<{ text: string | null; error: string | null }> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return { text: null, error: "Session expirée : reconnectez-vous." };
  if (!isEventScriptConfigured()) return { text: null, error: "Rédaction automatique indisponible pour le moment." };

  const brief = (input.brief ?? "").trim().slice(0, 4000);
  if (brief.length < 10) return { text: null, error: "Écrivez d'abord deux lignes sur l'événement et les personnes à interviewer." };

  const clip = (s: string, n: number) => (s ?? "").trim().slice(0, n);
  const facts = [
    clip(input.title, 200) && `Titre : ${clip(input.title, 200)}`,
    clip(input.category, 80) && `Catégorie : ${clip(input.category, 80)}`,
    clip(input.when, 120) && `Date : ${clip(input.when, 120)}`,
    clip(input.location, 300) && `Lieu : ${clip(input.location, 300)}`,
  ].filter((f): f is string => !!f);

  try {
    const text = await writeEventScript(facts, brief);
    if (!text) return { text: null, error: "Pas de proposition cette fois : réessayez." };
    return { text, error: null };
  } catch (e) {
    console.error("[event-script]", e);
    return { text: null, error: "La rédaction automatique n'a pas répondu : réessayez dans un instant." };
  }
}
