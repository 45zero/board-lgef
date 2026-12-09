import { createServiceClient } from "@/lib/supabase/serviceClient";
import { fail, getFiefActor } from "@/lib/fief/actor";
import { getFiefStorage } from "@/lib/fief/storage";

// Photo de couverture d'une membre FIEF, pour les membres et l'équipe. Sans couverture : 404 (la page
// garde alors son dégradé bleu marine). Cache court : une nouvelle couverture apparaît vite.

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail(400, "Profil inconnu.");
  const actor = await getFiefActor();
  if (!actor || (!actor.member && !actor.manager)) return fail(403, "Réservé aux membres FIEF.");

  const { data: m } = await createServiceClient().from("fief_members").select("cover_path").eq("user_id", id).maybeSingle();
  if (m?.cover_path) {
    const storage = await getFiefStorage();
    const upstream = storage ? await storage.fetch(m.cover_path).catch(() => null) : null;
    if (upstream?.ok && upstream.body)
      return new Response(upstream.body, { headers: { "Cache-Control": "private, max-age=300", "Content-Type": upstream.headers.get("content-type") ?? "image/jpeg" } });
  }
  return new Response(null, { status: 404, headers: { "Cache-Control": "private, max-age=60" } });
}
