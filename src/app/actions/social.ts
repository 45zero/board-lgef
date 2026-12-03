"use server";

import { isPublisher } from "@/lib/board/publishers";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/serviceClient";
import {
  publishPublicationToSocial,
  refreshPublicationStats,
  listPublicationComments,
  deletePublicationComment,
  deletePublicationPosts,
  setNetworkCommentHidden,
  replyToPublicationComment,
  finishPendingInstagram,
  editPublicationCaption,
  replacePublicationMedia,
} from "@/lib/social/publisher";
import { getSocialAccountById } from "@/lib/social/accounts";
import { resolveFacebookPage } from "@/lib/social/graph";
import { rememberMentionedPages, searchMetaPages, searchPagesDirectory } from "@/lib/social/pagesDirectory";
import {
  FACEBOOK_REGIONS,
  publishedNetworks,
  type FacebookMention,
  type NetworkKey,
  type PublishInfo,
  type SocialComment,
  type SocialPublishResult,
  type SocialTargetKey,
  type StandaloneMedia,
} from "@/lib/social/targets";

// Server actions du centre de publication — fines enveloppes authentifiées autour du cœur
// src/lib/social/publisher.ts (partagé avec le cron des publications programmées).

type By = { first_name: string | null; last_name: string | null } | null;

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Non authentifié");
  return supabase;
}

/** Publier, modérer, supprimer : réservé aux personnes habilitées (voir lib/board/publishers.ts). */
async function requirePublisher() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Non authentifié");
  if (!(await isPublisher(supabase, user.id))) throw new Error("Vous n'êtes pas habilité à publier.");
  return supabase;
}

/**
 * Prévient des personnes que des médias attendent dans le centre de publication : notification
 * du board (cloche, e-mail selon leurs préférences) qui ouvre le centre.
 */
export async function notifyToPublish(userIds: string[], message: string): Promise<{ error: string | null; sent: number }> {
  try {
    const supabase = await requireUser();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const ids = [...new Set(userIds)].filter((id) => id !== user!.id).slice(0, 30);
    if (!ids.length) return { error: "Choisissez au moins une personne.", sent: 0 };
    const { data: me } = await supabase.from("profiles").select("first_name, last_name").eq("id", user!.id).single();
    const name = [me?.first_name, me?.last_name].filter(Boolean).join(" ") || "Un membre du board";
    const text = message.trim().slice(0, 500);
    const { error } = await createServiceClient()
      .from("notifications")
      .insert(
        ids.map((id) => ({
          user_id: id,
          type: "publication_to_publish" as const,
          title: `${name} : publications à publier`,
          message: text || "Des médias vous attendent dans le centre de publication.",
          actor_name: name,
          data: { app: "audiovisuel", from: user!.id },
          read: false,
        }))
      );
    if (error) throw new Error(error.message);
    return { error: null, sent: ids.length };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Envoi impossible.", sent: 0 };
  }
}

/** Publie sur les pages Facebook / le compte Instagram sélectionnés (un résultat par cible). */
export async function publishSocial(
  publicationId: string,
  targets: { key: SocialTargetKey; caption: string }[],
  by: By,
  options: { igUserTags?: string[]; fbMentions?: FacebookMention[] } = {}
): Promise<SocialPublishResult[]> {
  const supabase = await requirePublisher();
  if (targets.length === 0) return [];
  // Pages mentionnées : retenues dans l'annuaire (proposées en tête la prochaine fois).
  if (options.fbMentions?.length) await rememberMentionedPages(createServiceClient(), options.fbMentions).catch(() => {});
  return publishPublicationToSocial(supabase, publicationId, targets, by, options);
}

/** Retrouve une Page Facebook à mentionner (lien, @nom ou id) — lue avec le token d'une des pages LGEF. */
export async function resolveFacebookMention(ref: string): Promise<{ error: string | null; page: FacebookMention | null }> {
  try {
    await requireUser();
    const account = FACEBOOK_REGIONS.map((r) => getSocialAccountById(r.accountId)).find(Boolean);
    if (!account) throw new Error("Compte Facebook non configuré.");
    const page = await resolveFacebookPage(ref, account.accessToken);
    // Ajoutée une fois par son identifiant : elle reste dans l'annuaire.
    await rememberMentionedPages(createServiceClient(), [page], "manual").catch(() => {});
    return { error: null, page };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Page introuvable.", page: null };
  }
}

/**
 * Pages Facebook correspondant au texte tapé (« fc metz ») — suggestions de mention : d'abord celles de
 * l'annuaire (déjà mentionnées / qui identifient la LGEF), puis la recherche Meta par nom.
 */
export async function searchFacebookPages(query: string): Promise<FacebookMention[]> {
  try {
    await requireUser();
    const [known, meta] = await Promise.all([searchPagesDirectory(createServiceClient(), query), searchMetaPages(query)]);
    const ids = new Set(known.map((p) => p.id));
    return [...known, ...meta.filter((p) => !ids.has(p.id))].slice(0, 8);
  } catch {
    return [];
  }
}

export type ModerationRow = {
  id: string;
  publication_id: string;
  network: NetworkKey;
  comment_id: string;
  author: string | null;
  text: string | null;
  commented_at: string | null;
  verdict: "hateful" | "review" | "ok";
  severity: string | null;
  categories: string[];
  reason: string | null;
  action: string;
  action_error: string | null;
  created_at: string;
};

/** Commentaires signalés par la modération (haineux ou à vérifier) pour ces publications. */
export async function listFlaggedComments(publicationIds: string[]): Promise<ModerationRow[]> {
  const supabase = await requireUser();
  if (publicationIds.length === 0) return [];
  const { data } = await supabase
    .from("comment_moderation")
    .select("id, publication_id, network, comment_id, author, text, commented_at, verdict, severity, categories, reason, action, action_error, created_at")
    .in("publication_id", publicationIds)
    .neq("verdict", "ok")
    .order("created_at", { ascending: false });
  return (data as ModerationRow[] | null) ?? [];
}

export type PendingModerationRow = ModerationRow & { publicationTitle: string };

/**
 * Commentaires encore à trancher, toutes publications confondues (même filtre que le compteur
 * « Commentaires à vérifier » de l'accueil) — pour décider depuis le popup de l'action.
 */
export async function listPendingFlaggedComments(): Promise<PendingModerationRow[]> {
  const supabase = await requireUser();
  const { data } = await supabase
    .from("comment_moderation")
    .select(
      "id, publication_id, network, comment_id, author, text, commented_at, verdict, severity, categories, reason, action, action_error, created_at, media_publications(title, events(title))"
    )
    .neq("verdict", "ok")
    .or("action.in.(none,hide_failed),and(verdict.eq.review,action.eq.hidden)")
    .order("created_at", { ascending: false })
    .limit(100);
  type Joined = ModerationRow & { media_publications: { title: string | null; events: { title: string } | null } | null };
  return ((data ?? []) as unknown as Joined[]).map(({ media_publications: pub, ...row }) => ({
    ...row,
    publicationTitle: pub?.events?.title ?? pub?.title ?? "Publication",
  }));
}

/**
 * Décision humaine sur un commentaire signalé : masquer, rétablir (démasquer), supprimer sur le
 * réseau, ou marquer « non haineux » (le rétablit s'il avait été masqué automatiquement).
 */
export async function moderateComment(
  moderationId: string,
  decision: "hide" | "unhide" | "delete" | "not_hateful"
): Promise<{ error: string | null }> {
  try {
    const supabase = await requirePublisher();
    const { data: row } = await supabase.from("comment_moderation").select("network, comment_id, action").eq("id", moderationId).single();
    if (!row) throw new Error("Commentaire introuvable.");
    const key = row.network as NetworkKey;

    if (decision === "delete") {
      await deletePublicationComment(supabase, key, row.comment_id);
      await supabase.from("comment_moderation").update({ action: "deleted", action_error: null }).eq("id", moderationId);
    } else if (decision === "hide") {
      await setNetworkCommentHidden(supabase, key, row.comment_id, true);
      // Masqué par une personne : confirmé haineux (ne compte plus comme « à vérifier »).
      await supabase.from("comment_moderation").update({ action: "hidden", action_error: null, verdict: "hateful" }).eq("id", moderationId);
    } else {
      if (row.action === "hidden") await setNetworkCommentHidden(supabase, key, row.comment_id, false);
      await supabase
        .from("comment_moderation")
        .update({
          action: row.action === "hidden" ? "unhidden" : row.action,
          action_error: null,
          ...(decision === "not_hateful" ? { verdict: "ok" } : {}),
        })
        .eq("id", moderationId);
    }
    return { error: null };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erreur inattendue." };
  }
}

/** Relit les stats (Facebook, Instagram, YouTube) et les fige dans publish_info. */
export async function refreshSocialStats(publicationIds: string[]): Promise<{ updated: number; youtubeError?: string }> {
  const supabase = await requireUser();
  return refreshPublicationStats(supabase, publicationIds);
}

/** Commentaires lus en direct sur la plateforme (jamais stockés côté board). */
export async function getSocialComments(publicationId: string, key: NetworkKey): Promise<{ error: string | null; comments: SocialComment[] }> {
  try {
    const supabase = await requireUser();
    return { error: null, comments: await listPublicationComments(supabase, publicationId, key) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erreur inattendue.", comments: [] };
  }
}

/** Supprime un commentaire directement sur la plateforme — irréversible. */
export async function deleteSocialComment(key: NetworkKey, commentId: string): Promise<{ error: string | null }> {
  try {
    const supabase = await requirePublisher();
    await deletePublicationComment(supabase, key, commentId);
    return { error: null };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erreur inattendue." };
  }
}

/** Supprime la publication sur les réseaux demandés (irréversible). */
export async function deleteSocialPosts(publicationId: string, keys: NetworkKey[]): Promise<SocialPublishResult[]> {
  const supabase = await requirePublisher();
  return deletePublicationPosts(supabase, publicationId, keys);
}

export type FilePublicationsSummary = { publicationId: string; networks: NetworkKey[] }[];

/** Publications (déjà en ligne) qui contiennent ce fichier d'événement — pour proposer leur suppression des réseaux avant de supprimer le fichier. */
export async function getPublishedForFile(eventFileId: string): Promise<FilePublicationsSummary> {
  const supabase = await requireUser();
  const { data } = await supabase
    .from("media_publications")
    .select("id, publish_info, file_ids, event_file_id")
    .or(`event_file_id.eq.${eventFileId},file_ids.cs.{${eventFileId}}`);
  return (data ?? [])
    .map((p) => ({ publicationId: p.id, networks: publishedNetworks(p.publish_info as PublishInfo | null) }))
    .filter((p) => p.networks.length > 0);
}

/**
 * Avant la suppression d'un fichier d'événement : supprime (si demandé) ses publications des
 * réseaux, puis le retire des galeries qui le contiennent. La publication dont il est le fichier
 * principal disparaît ensuite d'elle-même (ON DELETE CASCADE sur event_file_id).
 */
export async function detachFileFromPublications(eventFileId: string, deleteFromNetworks: boolean): Promise<SocialPublishResult[]> {
  const supabase = await requireUser();
  const results: SocialPublishResult[] = [];

  if (deleteFromNetworks) {
    for (const { publicationId, networks } of await getPublishedForFile(eventFileId)) {
      results.push(...(await deletePublicationPosts(supabase, publicationId, networks)));
    }
  }

  const { data: pubs } = await supabase
    .from("media_publications")
    .select("id, file_ids, event_file_id")
    .or(`event_file_id.eq.${eventFileId},file_ids.cs.{${eventFileId}}`);
  for (const p of pubs ?? []) {
    const remaining = (p.file_ids ?? []).filter((id: string) => id !== eventFileId);
    // Dernier fichier de la publication : la cascade la supprimera avec le fichier.
    if (remaining.length === 0) continue;
    await supabase
      .from("media_publications")
      .update({
        file_ids: remaining,
        // Le fichier principal d'une galerie passe au suivant, sinon la cascade emporterait toute la galerie.
        event_file_id: p.event_file_id === eventFileId ? remaining[0] : p.event_file_id,
        // null = recalculé d'après le fichier restant (voir publicationKind côté client).
        kind: remaining.length === 1 ? null : "gallery",
      })
      .eq("id", p.id);
  }

  return results;
}

/** Répond à un commentaire au nom de la page / du compte Instagram. */
export async function replySocialComment(
  key: NetworkKey,
  comment: { id: string; parentId?: string },
  message: string
): Promise<{ error: string | null; id: string | null }> {
  try {
    await requirePublisher();
    const { id } = await replyToPublicationComment(key, comment, message);
    return { error: null, id };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erreur inattendue.", id: null };
  }
}

/** Termine les publications Instagram encore en traitement chez Meta (voir finishPendingInstagram). */
export async function finishInstagram(publicationIds: string[]) {
  const supabase = await requireUser();
  return finishPendingInstagram(supabase, publicationIds);
}

/** Modifie le texte d'une publication en ligne (pages Facebook) et dans le board. */
export async function editSocialCaption(publicationId: string, keys: NetworkKey[], caption: string): Promise<SocialPublishResult[]> {
  const supabase = await requirePublisher();
  return editPublicationCaption(supabase, publicationId, keys, caption);
}

/** Remplace la vidéo / les photos d'une publication en ligne : suppression sur les réseaux, puis nouveaux médias. */
export async function replaceSocialMedia(
  publicationId: string,
  media: StandaloneMedia[]
): Promise<{ error: string | null; results: SocialPublishResult[]; deleted: NetworkKey[] }> {
  try {
    const supabase = await requirePublisher();
    return { error: null, ...(await replacePublicationMedia(supabase, publicationId, media)) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Erreur inattendue.", results: [], deleted: [] };
  }
}
