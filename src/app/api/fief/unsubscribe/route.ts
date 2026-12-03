import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/serviceClient";
import { verifyUnsubscribe } from "@/lib/fief/unsubscribe";

// Confirmation de « Ne plus recevoir ces e-mails » (page /fief/desabonnement) : lien signé vérifié,
// adresse ajoutée à email_unsubscribes (écartée des envois groupés de l'onglet Annuaire de FIEF).

const UUID = /^[0-9a-f-]{36}$/i;

export async function POST(request: NextRequest) {
  const form = await request.formData();
  const email = verifyUnsubscribe(String(form.get("e") ?? ""), String(form.get("t") ?? ""));
  if (!email) return new NextResponse("Lien invalide.", { status: 400 });
  const mailingId = String(form.get("m") ?? "");

  const { error } = await (createServiceClient() as unknown as SupabaseClient)
    .from("email_unsubscribes")
    .upsert({ email, scope: "fief", mailing_id: UUID.test(mailingId) ? mailingId : null }, { onConflict: "email", ignoreDuplicates: true });
  if (error) {
    console.error("[fief/unsubscribe]", error.message);
    return new NextResponse("Désinscription momentanément impossible, réessayez plus tard.", { status: 500 });
  }
  return NextResponse.redirect(new URL("/fief/desabonnement?done=1", request.url), 303);
}
