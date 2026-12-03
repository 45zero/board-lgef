"use client";

import { useState } from "react";
import { Mail, MessageCircle, Phone, Send, X } from "lucide-react";
import { unwrap } from "@/lib/board/actionResult";
import { sendFiefDirectEmail, type FiefContact } from "@/app/actions/fief-mailing";
import { FIEF_ROLES } from "@/lib/fief/roles";
import { districtLabel } from "@/lib/fief/districts";

// FIEF → Annuaire : la fiche d'une personne (clic sur sa ligne). Photo dès qu'elle a un compte FIEF,
// identité, club, licences, coordonnées, situation vis-à-vis de FIEF ; la contacter par WhatsApp,
// téléphone ou e-mail (signé de la personne connectée, réponses directement chez elle).

const digits = (phone: string) => phone.replace(/[^\d+]/g, "");

/** « +33782230736 » ou « 0782230736 » → « 07 82 23 07 36 » ; autres formats laissés tels quels. */
export function displayPhone(phone: string) {
  const d = digits(phone);
  const fr = d.startsWith("+33") ? `0${d.slice(3)}` : d.startsWith("0033") ? `0${d.slice(4)}` : d;
  return /^0\d{9}$/.test(fr) ? fr.replace(/(\d{2})(?=\d)/g, "$1 ") : phone;
}

/** Lien WhatsApp (wa.me attend le numéro international sans « + »). */
export function whatsappUrl(phone: string) {
  let d = digits(phone).replace(/^\+/, "");
  if (d.startsWith("00")) d = d.slice(2);
  else if (/^0\d{9}$/.test(d)) d = `33${d.slice(1)}`;
  return d.length >= 8 ? `https://wa.me/${d}` : null;
}

/** Logo FIEF devant le nom : compte créé (plein) ou demande en cours (pâle). */
export function FiefBadge({ contact, size = 16 }: { contact: FiefContact; size?: number }) {
  const status = contact.fief ? "member" : contact.status === "applied" ? "applied" : null;
  if (!status) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/fief/crest.png"
      alt={status === "member" ? "Compte FIEF" : "Demande FIEF en cours"}
      title={status === "member" ? "A un compte FIEF" : "Demande d'adhésion FIEF en cours"}
      width={size}
      height={size}
      className={`inline-block shrink-0 object-contain ${status === "applied" ? "opacity-40 grayscale" : ""}`}
      style={{ width: size, height: size }}
    />
  );
}

export const contactName = (c: FiefContact) => [c.firstName, c.lastName].filter(Boolean).join(" ");

const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-3 py-2 text-sm">
      <div className="pt-0.5 text-[10px] font-mono uppercase tracking-[0.08em] text-ink-4">{label}</div>
      <div className="min-w-0 break-words text-ink">{children}</div>
    </div>
  );
}

export function FiefContactDossier({
  contact: c,
  compose = false,
  senderEmail,
  onClose,
}: {
  contact: FiefContact;
  /** Ouvrir directement sur l'e-mail (bouton enveloppe de la liste). */
  compose?: boolean;
  senderEmail: string | null;
  onClose: () => void;
}) {
  const [composing, setComposing] = useState(compose);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const name = contactName(c) || c.email;
  const wa = c.phone ? whatsappUrl(c.phone) : null;
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase())
    .slice(0, 2)
    .join("");

  const send = async () => {
    setBusy(true);
    setResult(null);
    try {
      const to = unwrap(await sendFiefDirectEmail(c.id, subject, body));
      setResult({ ok: true, text: `E-mail envoyé à ${to}. Sa réponse arrivera à ${senderEmail ?? "votre adresse"}.` });
      setComposing(false);
      setSubject("");
      setBody("");
    } catch (e) {
      setResult({ ok: false, text: e instanceof Error ? e.message : "Envoi impossible." });
    } finally {
      setBusy(false);
    }
  };

  const input = "w-full rounded-btn border border-line bg-card px-2.5 py-2 text-sm outline-none focus:border-navy";
  const action = "flex items-center gap-1.5 rounded-btn border border-line px-3 py-2 text-xs font-semibold text-ink-2 hover:bg-hover";

  return (
    <div className="fixed inset-0 z-[60] flex justify-end bg-black/30" onClick={onClose}>
      <aside className="flex h-full w-full max-w-[460px] flex-col overflow-hidden border-l border-line bg-card shadow-modal" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-4 border-b border-line p-5">
          {c.fief ? (
            // Photo FIEF (ou ses initiales, servies par la même route si elle n'a pas mis de photo).
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/fief/avatar/${c.fief.userId}`} alt="" className="h-20 w-20 shrink-0 rounded-full bg-subtle object-cover" />
          ) : (
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-subtle text-2xl font-bold text-ink-3">{initials || "?"}</div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-lg font-bold leading-tight text-ink">
              <FiefBadge contact={c} size={20} />
              <span className="break-words">{name}</span>
            </div>
            <div className="mt-1 text-sm text-ink-3">{[c.categories.join(" · "), c.age != null ? `${c.age} ans` : null].filter(Boolean).join(" — ")}</div>
            <div className="mt-0.5 text-sm text-ink-3">{c.clubs.join(" · ")}</div>
          </div>
          <button onClick={onClose} className="text-ink-4 hover:text-ink" aria-label="Fermer">
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-line px-5 py-3">
          {wa && (
            <a href={wa} target="_blank" rel="noreferrer" className={`${action} text-[#128C7E]`}>
              <MessageCircle size={14} /> WhatsApp
            </a>
          )}
          {c.phone && (
            <a href={`tel:${digits(c.phone)}`} className={action}>
              <Phone size={14} /> Appeler
            </a>
          )}
          <button onClick={() => setComposing((v) => !v)} className={`${action} ${composing ? "border-navy text-navy" : ""}`}>
            <Mail size={14} /> Écrire un e-mail
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
          {composing && (
            <div className="mb-4 space-y-2 rounded-btn border border-line bg-subtle p-3">
              <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Objet" className={input} />
              <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={7} placeholder={`Votre message à ${c.firstName ?? name}…`} className={`${input} resize-y leading-relaxed`} />
              <p className="text-[11px] leading-relaxed text-ink-4">
                Commence par « Bonjour {c.firstName ?? "…"}, », signé de votre nom. Sa réponse arrive directement à {senderEmail ?? "votre adresse"}.
                {c.status === "unsubscribed" && " Elle s'est désinscrite des envois groupés : ce message personnel lui parviendra quand même."}
              </p>
              <div className="flex items-center gap-2">
                <a
                  href={`mailto:${c.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}
                  className="text-[11px] font-semibold text-link hover:underline"
                >
                  Ouvrir plutôt dans ma messagerie
                </a>
                <button
                  onClick={send}
                  disabled={busy || !subject.trim() || !body.trim()}
                  className="ml-auto flex items-center gap-1.5 rounded-btn bg-navy px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  <Send size={13} /> {busy ? "Envoi…" : "Envoyer"}
                </button>
              </div>
            </div>
          )}
          {result && <p className={`mb-3 rounded-btn px-3 py-2 text-xs ${result.ok ? "bg-good-bg text-good" : "bg-bad-bg text-bad"}`}>{result.text}</p>}

          <div className="divide-y divide-line">
            <Field label="Nom">{c.lastName ?? "—"}</Field>
            <Field label="Prénom">{c.firstName ?? "—"}</Field>
            <Field label="Naissance">
              {c.birthDate ?? "—"}
              {c.age != null && <span className="text-ink-3"> ({c.age} ans)</span>}
            </Field>
            <Field label={c.clubs.length > 1 ? "Clubs" : "Club"}>
              {c.clubs.length ? c.clubs.map((club) => <div key={club}>{club}</div>) : "—"}
              {c.clubTown && <div className="text-xs text-ink-3">{c.clubTown}</div>}
            </Field>
            <Field label="District">{c.districts.length ? c.districts.map(districtLabel).join(" · ") : "—"}</Field>
            <Field label="Catégorie">{c.categories.length ? c.categories.join(" · ") : "—"}</Field>
            <Field label="Fonction">{c.roles.map((r) => FIEF_ROLES.find((x) => x.id === r)?.label).join(" · ") || "—"}</Field>
            {c.licenceNumber && <Field label="N° licence">{c.licenceNumber}</Field>}
            <Field label="E-mail">
              <a href={`mailto:${c.email}`} className="text-link hover:underline">
                {c.email}
              </a>
              {c.originalEmail && <div className="text-xs text-ink-3">Adresse personnelle de son compte FIEF — sur sa licence : {c.originalEmail}</div>}
            </Field>
            <Field label="Téléphone">
              {c.phone ? displayPhone(c.phone) : "—"}
              {c.otherPhones.map((p) => (
                <div key={p} className="text-xs text-ink-3">
                  {displayPhone(p)}
                </div>
              ))}
            </Field>
            {(c.postalCode || c.city) && <Field label="Ville">{[c.postalCode, c.city].filter(Boolean).join(" ")}</Field>}
            <Field label="Compte FIEF">
              {c.fief ? (
                <span className="font-semibold text-good">Oui{c.fief.joinedAt ? ` — membre depuis le ${fmtDay(c.fief.joinedAt)}` : ""}</span>
              ) : c.status === "applied" ? (
                <span className="font-semibold text-warn">Demande d&apos;adhésion en cours</span>
              ) : (
                <span className="text-ink-3">Pas de compte</span>
              )}
              {c.status === "unsubscribed" && <div className="text-xs text-bad">Désinscrite des envois groupés</div>}
            </Field>
            {c.sharedWith.length > 0 && (
              <Field label="Même adresse e-mail">
                {c.sharedWith.map((s, i) => (
                  <div key={i}>
                    {s.name || "—"}
                    {s.age != null && <span className="text-ink-3"> ({s.age} ans)</span>}
                  </div>
                ))}
              </Field>
            )}
            <Field label="Annuaire">{c.listName}</Field>
          </div>
        </div>
      </aside>
    </div>
  );
}
