import type { Metadata } from "next";
import { PublicFrame, FiefButton } from "@/components/fief/ui";
import { verifyUnsubscribe } from "@/lib/fief/unsubscribe";

// Lien « Ne plus recevoir ces e-mails » des messages groupés FIEF (onglet Annuaire du board).
// La désinscription demande un clic de confirmation : les antivirus de messagerie qui ouvrent les
// liens d'un e-mail ne désinscrivent donc personne. Enregistrement : /api/fief/unsubscribe.

export const metadata: Metadata = { title: "Ne plus recevoir ces e-mails" };

export default async function FiefUnsubscribePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { e = "", t = "", m = "", done } = await searchParams;
  const email = done ? null : verifyUnsubscribe(e, t);

  return (
    <PublicFrame>
      {done ? (
        <div className="space-y-2 text-center">
          <h1 className="text-xl font-extrabold">C&apos;est noté</h1>
          <p className="text-[15px] text-f-muted">Vous ne recevrez plus les messages groupés de FIEF à cette adresse.</p>
        </div>
      ) : email ? (
        <form method="post" action="/api/fief/unsubscribe" className="space-y-4 text-center">
          <h1 className="text-xl font-extrabold">Ne plus recevoir ces e-mails</h1>
          <p className="text-[15px] text-f-muted">
            Les messages groupés de FIEF ne seront plus envoyés à <strong className="text-f-text">{email}</strong>.
          </p>
          <input type="hidden" name="e" value={e} />
          <input type="hidden" name="t" value={t} />
          <input type="hidden" name="m" value={m} />
          <FiefButton type="submit" className="w-full">
            Confirmer
          </FiefButton>
        </form>
      ) : (
        <div className="space-y-2 text-center">
          <h1 className="text-xl font-extrabold">Lien invalide</h1>
          <p className="text-[15px] text-f-muted">Ce lien est incomplet ou a été modifié. Utilisez le lien reçu dans l&apos;e-mail.</p>
        </div>
      )}
    </PublicFrame>
  );
}
