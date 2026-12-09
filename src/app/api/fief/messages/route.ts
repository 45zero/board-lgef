import { z } from "zod";
import { createServiceClient } from "@/lib/supabase/serviceClient";
import { done, fail, getFiefActor } from "@/lib/fief/actor";
import { notifyFief } from "@/lib/fief/notify";

// Messagerie privée FIEF (conversations à deux, sql/2026-11-13_fief_social.sql) — écritures :
// envoyer (à une membre ou dans une conversation, en réponse à un message), marquer comme lu, supprimer un
// message (pour tout le monde : l'expéditrice seulement ; ou pour soi), pouce 👍, archiver une discussion ou
// la supprimer pour soi (sql/2026-12-09_fief_messages_documents.sql). Réservé aux membres actives.

const uuid = z.string().uuid();
const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("send"),
    conversationId: uuid.optional(),
    to: uuid.optional(),
    body: z.string().trim().min(1, "Message vide.").max(4000),
    replyTo: uuid.optional(),
  }),
  z.object({ action: z.literal("read"), conversationId: uuid }),
  z.object({ action: z.literal("delete"), messageId: uuid, scope: z.enum(["all", "me"]) }),
  z.object({ action: z.literal("react"), messageId: uuid, on: z.boolean() }),
  z.object({ action: z.literal("archive"), conversationId: uuid, archived: z.boolean() }),
  z.object({ action: z.literal("clear"), conversationId: uuid }),
]);

type Service = ReturnType<typeof createServiceClient>;

async function isParticipant(service: Service, conversationId: string, userId: string) {
  const { data } = await service.from("fief_conversation_members").select("user_id").eq("conversation_id", conversationId).eq("user_id", userId).maybeSingle();
  return !!data;
}

export async function POST(request: Request) {
  const actor = await getFiefActor();
  if (!actor?.member) return fail(403, "Réservé aux membres FIEF.");
  const member = actor.member;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400, parsed.error.issues[0]?.message ?? "Requête invalide.");
  const input = parsed.data;
  const service = createServiceClient();
  const now = new Date().toISOString();

  if (input.action === "read") {
    await service.from("fief_conversation_members").update({ last_read_at: now }).eq("conversation_id", input.conversationId).eq("user_id", actor.userId);
    return done();
  }

  if (input.action === "archive" || input.action === "clear") {
    if (!(await isParticipant(service, input.conversationId, actor.userId))) return fail(404, "Conversation introuvable.");
    const change =
      input.action === "clear" ? { cleared_at: now, archived_at: null, last_read_at: now } : input.archived ? { archived_at: now, last_read_at: now } : { archived_at: null };
    const { error } = await service.from("fief_conversation_members").update(change).eq("conversation_id", input.conversationId).eq("user_id", actor.userId);
    return error ? fail(500, "Action impossible.") : done();
  }

  if (input.action === "delete" || input.action === "react") {
    const { data: msg } = await service.from("fief_messages").select("id, conversation_id, sender_id, deleted_at").eq("id", input.messageId).maybeSingle();
    if (!msg || !(await isParticipant(service, msg.conversation_id, actor.userId))) return fail(404, "Message introuvable.");
    if (input.action === "react") {
      if (msg.deleted_at) return fail(409, "Ce message a été supprimé.");
      const { error } = input.on
        ? await service.from("fief_message_reactions").upsert({ message_id: msg.id, user_id: actor.userId }, { onConflict: "message_id,user_id", ignoreDuplicates: true })
        : await service.from("fief_message_reactions").delete().eq("message_id", msg.id).eq("user_id", actor.userId);
      return error ? fail(500, "Action impossible.") : done();
    }
    if (input.scope === "me") {
      const { error } = await service.from("fief_message_hidden").upsert({ message_id: msg.id, user_id: actor.userId }, { onConflict: "message_id,user_id", ignoreDuplicates: true });
      return error ? fail(500, "Suppression impossible.") : done();
    }
    if (msg.sender_id !== actor.userId) return fail(403, "Seule l'expéditrice peut supprimer un message pour tout le monde.");
    // Texte effacé (rien ne reste en base), pouces retirés ; « Message supprimé » s'affiche à la place.
    const { error } = await service.from("fief_messages").update({ body: "", deleted_at: now }).eq("id", msg.id);
    if (error) return fail(500, "Suppression impossible.");
    await service.from("fief_message_reactions").delete().eq("message_id", msg.id);
    return done();
  }

  let conversationId = input.conversationId;
  if (!conversationId) {
    if (!input.to || input.to === actor.userId) return fail(400, "Destinataire invalide.");
    const { data: other } = await service.from("fief_members").select("status").eq("user_id", input.to).maybeSingle();
    if (other?.status !== "active") return fail(404, "Cette membre n'est pas disponible.");
    const { data: conv, error } = await service.rpc("fief_open_conversation", { p_me: actor.userId, p_other: input.to });
    if (error || !conv) return fail(500, "Conversation impossible.");
    conversationId = conv as string;
  }

  const { data: participants } = await service.from("fief_conversation_members").select("user_id").eq("conversation_id", conversationId);
  const ids = (participants ?? []).map((p) => p.user_id);
  if (!ids.includes(actor.userId)) return fail(404, "Conversation introuvable.");
  const others = ids.filter((id) => id !== actor.userId);
  const { data: active } = await service.from("fief_members").select("user_id").in("user_id", others).eq("status", "active");
  if (!active?.length) return fail(409, "Cette membre n'est plus disponible.");

  if (input.replyTo) {
    const { data: quoted } = await service.from("fief_messages").select("conversation_id").eq("id", input.replyTo).maybeSingle();
    if (quoted?.conversation_id !== conversationId) return fail(400, "Le message cité n'est pas dans cette conversation.");
  }

  const { data: message, error } = await service
    .from("fief_messages")
    .insert({ conversation_id: conversationId, sender_id: actor.userId, body: input.body, reply_to: input.replyTo ?? null })
    .select("id, created_at")
    .single();
  if (error) return fail(500, "Message non envoyé.");
  await Promise.all([
    service.from("fief_conversations").update({ last_message_at: message.created_at }).eq("id", conversationId),
    // Un nouveau message sort la discussion des archives, pour les deux personnes.
    service.from("fief_conversation_members").update({ archived_at: null }).eq("conversation_id", conversationId).not("archived_at", "is", null),
    service.from("fief_conversation_members").update({ last_read_at: message.created_at }).eq("conversation_id", conversationId).eq("user_id", actor.userId),
  ]);
  await notifyFief(
    active.map((a) => a.user_id),
    {
      kind: "message",
      title: `${member.firstName} ${member.lastName}`,
      body: input.body.length > 120 ? `${input.body.slice(0, 119)}…` : input.body,
      route: `/messages?c=${conversationId}`,
      tag: `fief-conv-${conversationId}`,
      bell: false,
    }
  );
  return done({ conversationId, id: message.id, createdAt: message.created_at });
}
