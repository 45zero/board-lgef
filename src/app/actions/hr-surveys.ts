"use server";

import { toResult } from "@/lib/board/actionResult";
import { managerMap } from "@/lib/board/hierarchy";
import { hrDb, hrViewer, relationTo, SALARIE_SLUG, type HrViewer } from "@/lib/hr/access";
import {
  currentPeriod,
  isOpen,
  isRated,
  parisDay,
  periodLabel,
  scoreOf,
  type Answers,
  type Question,
  type Survey,
  type SurveyDraft,
  type SurveyResponse,
} from "@/lib/hr/surveys";

// Enquêtes de satisfaction RH (sql/2026-12-02_enquetes_rh.sql). Tables sans règle RLS : droits ici.
//
// - Tout le monde : répond aux enquêtes ouvertes qui le visent (salariés = spécialité tech-salarie,
//   ou tous les utilisateurs), une fois par période ; revoit ses réponses.
// - Hiérarchie (N+1, N+2…) : réponses de ses N-1 (dossier du salarié, statistiques « Mon équipe »).
// - Comptes Accès RH : créent, modifient, ferment les enquêtes ; statistiques de tout l'effectif.
// Enquête nominative : réponse à son nom (dossier, hiérarchie, RH). Enquête anonyme : réponse sans auteur
// (direction et N+1 direct seulement), participation à part ; groupes de moins de ANON_MIN réponses
// masqués dans les statistiques. Le mode est affiché au moment de répondre.

type Service = HrViewer["service"];

type SurveyRow = {
  id: string;
  title: string;
  description: string | null;
  questions: Question[];
  audience: Survey["audience"];
  recurrence: Survey["recurrence"];
  starts_on: string;
  ends_on: string | null;
  active: boolean;
  anonymous: boolean;
  created_at: string;
};
type ResponseRow = { id: string; survey_id: string; user_id: string | null; direction: string | null; team_id: string | null; period: string; answers: Answers; score: number | string | null; created_at: string };

const SURVEY_COLS = "id, title, description, questions, audience, recurrence, starts_on, ends_on, active, anonymous, created_at";
const RESPONSE_COLS = "id, survey_id, user_id, direction, team_id, period, answers, score, created_at";

const toSurvey = (r: SurveyRow): Survey => ({
  id: r.id,
  title: r.title,
  description: r.description ?? "",
  questions: Array.isArray(r.questions) ? r.questions : [],
  audience: r.audience,
  recurrence: r.recurrence,
  startsOn: r.starts_on,
  endsOn: r.ends_on,
  active: r.active,
  anonymous: !!r.anonymous,
  createdAt: r.created_at,
});
const toResponse = (r: ResponseRow): SurveyResponse => ({
  id: r.id,
  surveyId: r.survey_id,
  userId: r.user_id,
  direction: r.direction,
  teamId: r.team_id,
  period: r.period,
  answers: r.answers ?? {},
  score: r.score === null ? null : Number(r.score),
  createdAt: r.created_at,
});

const isUuid = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s);
const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const nameOf = (p: { first_name: string | null; last_name: string | null; email: string | null } | null | undefined) =>
  p ? [p.first_name, p.last_name].filter(Boolean).join(" ").trim() || p.email || "Sans nom" : "—";

async function salariedIds(service: Service) {
  const { data } = await service.from("profile_specialties").select("user_id, specialties!inner(slug)").eq("specialties.slug", SALARIE_SLUG);
  return new Set((data ?? []).map((r) => r.user_id));
}

async function allSurveys(service: Service) {
  const { data, error } = await hrDb(service).from("hr_surveys").select(SURVEY_COLS).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as SurveyRow[]).map(toSurvey);
}

function requireRh(v: HrViewer) {
  if (!v.isRh) throw new Error("Les enquêtes se gèrent depuis un compte Accès RH.");
}

/* ---------- Répondre ---------- */

export type PendingSurvey = { survey: Survey; period: string; periodLabel: string };
export type MyAnswer = SurveyResponse & { surveyTitle: string; questions: Question[]; periodLabel: string };
export type AnonymousDone = { surveyId: string; period: string; surveyTitle: string; periodLabel: string };
export type SurveyInbox = { pending: PendingSurvey[]; history: MyAnswer[]; anonymousDone: AnonymousDone[]; isRh: boolean; hasReports: boolean };

async function pendingFor(v: HrViewer, surveys?: Survey[]): Promise<PendingSurvey[]> {
  const today = parisDay();
  const open = (surveys ?? (await allSurveys(v.service))).filter((s) => isOpen(s, today) && s.questions.length > 0);
  if (!open.length) return [];
  const salaried = open.some((s) => s.audience === "salaries") ? await salariedIds(v.service) : new Set<string>();
  const mine = open.filter((s) => s.audience === "all" || salaried.has(v.userId));
  if (!mine.length) return [];
  const ids = mine.map((s) => s.id);
  // Déjà répondu : réponse à mon nom (enquête nominative) ou participation (enquête anonyme).
  const [{ data }, { data: part }] = await Promise.all([
    hrDb(v.service).from("hr_survey_responses").select("survey_id, period").eq("user_id", v.userId).in("survey_id", ids),
    hrDb(v.service).from("hr_survey_participation").select("survey_id, period").eq("user_id", v.userId).in("survey_id", ids),
  ]);
  const done = new Set([...((data ?? []) as { survey_id: string; period: string }[]), ...((part ?? []) as { survey_id: string; period: string }[])].map((r) => `${r.survey_id}|${r.period}`));
  return mine
    .map((survey) => ({ survey, period: currentPeriod(survey, today) }))
    .filter((p) => !done.has(`${p.survey.id}|${p.period}`))
    .map((p) => ({ ...p, periodLabel: periodLabel(p.survey, p.period) }));
}

/** Enquêtes à remplir maintenant (fenêtre d'invitation au lancement du board). */
export const getPendingSurveys = async () => toResult(async () => pendingFor(await hrViewer()));

/** Onglet « Enquêtes » : à remplir, mes réponses passées. */
export const getSurveyInbox = async () =>
  toResult(async (): Promise<SurveyInbox> => {
    const v = await hrViewer();
    const surveys = await allSurveys(v.service);
    const [pending, { data }, { data: part }] = await Promise.all([
      pendingFor(v, surveys),
      hrDb(v.service).from("hr_survey_responses").select(RESPONSE_COLS).eq("user_id", v.userId).order("period", { ascending: false }).limit(200),
      hrDb(v.service).from("hr_survey_participation").select("survey_id, period").eq("user_id", v.userId).order("period", { ascending: false }).limit(200),
    ]);
    const byId = new Map(surveys.map((s) => [s.id, s]));
    const history = ((data ?? []) as ResponseRow[])
      .map(toResponse)
      .filter((r) => byId.has(r.surveyId))
      .map((r) => {
        const s = byId.get(r.surveyId)!;
        return { ...r, surveyTitle: s.title, questions: s.questions, periodLabel: periodLabel(s, r.period) };
      });
    // Enquêtes anonymes : seulement « vous avez répondu », la réponse n'est pas à mon nom.
    const anonymousDone = ((part ?? []) as { survey_id: string; period: string }[])
      .filter((p) => byId.has(p.survey_id))
      .map((p) => ({ surveyId: p.survey_id, period: p.period, surveyTitle: byId.get(p.survey_id)!.title, periodLabel: periodLabel(byId.get(p.survey_id)!, p.period) }));
    return { pending, history, anonymousDone, isRh: v.isRh, hasReports: v.reportIds.length > 0 };
  });

export const submitSurveyResponse = async (surveyId: string, answers: Answers) =>
  toResult(async (): Promise<{ score: number | null }> => {
    if (!isUuid(surveyId)) throw new Error("Enquête inconnue.");
    const v = await hrViewer();
    const pending = (await pendingFor(v)).find((p) => p.survey.id === surveyId);
    if (!pending) throw new Error("Cette enquête est fermée ou vous y avez déjà répondu.");
    const clean: Answers = {};
    for (const q of pending.survey.questions) {
      const a = answers?.[q.id];
      if (isRated(q)) {
        const n = Number(a);
        if (Number.isInteger(n) && n >= 1 && n <= 5) clean[q.id] = n;
      } else if (q.type === "choice") {
        if (typeof a === "string" && (q.options ?? []).includes(a)) clean[q.id] = a;
      } else if (typeof a === "string" && a.trim()) clean[q.id] = a.trim().slice(0, 2000);
      if (q.required && clean[q.id] === undefined) throw new Error(`Réponse manquante : « ${q.label} ».`);
    }
    const score = scoreOf(pending.survey.questions, clean);
    const db = hrDb(v.service);
    if (!pending.survey.anonymous) {
      const { error } = await db.from("hr_survey_responses").insert({ survey_id: surveyId, user_id: v.userId, period: pending.period, answers: clean, score });
      if (error) throw new Error(error.code === "23505" ? "Vous avez déjà répondu pour cette période." : error.message);
      return { score };
    }
    // Anonyme : la participation (qui a répondu) et la réponse (quoi) sont enregistrées séparément, sans
    // lien. Seuls la direction et le N+1 direct du moment accompagnent la réponse ; heure fixée à midi.
    const { error: pe } = await db.from("hr_survey_participation").insert({ survey_id: surveyId, user_id: v.userId, period: pending.period });
    if (pe) throw new Error(pe.code === "23505" ? "Vous avez déjà répondu pour cette période." : pe.message);
    const [{ data: hr }, managers] = await Promise.all([db.from("hr_profiles").select("direction").eq("user_id", v.userId).maybeSingle(), managerMap(v.service, [v.userId])]);
    const { error } = await db.from("hr_survey_responses").insert({
      survey_id: surveyId,
      user_id: null,
      direction: (hr as { direction: string | null } | null)?.direction || null,
      team_id: managers.get(v.userId) ?? null,
      period: pending.period,
      answers: clean,
      score,
      created_at: `${parisDay()}T11:00:00Z`,
    });
    if (error) {
      await db.from("hr_survey_participation").delete().eq("survey_id", surveyId).eq("user_id", v.userId).eq("period", pending.period);
      throw new Error(error.message);
    }
    return { score };
  });

/* ---------- Gérer (Accès RH) ---------- */

export type SurveyListItem = Survey & { responses: number; lastResponseAt: string | null };

export const listSurveys = async () =>
  toResult(async (): Promise<SurveyListItem[]> => {
    const v = await hrViewer();
    requireRh(v);
    const [surveys, { data }] = await Promise.all([allSurveys(v.service), hrDb(v.service).from("hr_survey_responses").select("survey_id, created_at").limit(20000)]);
    const rows = (data ?? []) as { survey_id: string; created_at: string }[];
    return surveys.map((s) => {
      const mine = rows.filter((r) => r.survey_id === s.id);
      return { ...s, responses: mine.length, lastResponseAt: mine.reduce<string | null>((m, r) => (!m || r.created_at > m ? r.created_at : m), null) };
    });
  });

function cleanDraft(d: SurveyDraft) {
  const title = (d.title ?? "").trim().slice(0, 140);
  if (!title) throw new Error("Donnez un titre à l'enquête.");
  if (!["salaries", "all"].includes(d.audience)) throw new Error("Public inconnu.");
  if (!["once", "daily", "weekly", "monthly"].includes(d.recurrence)) throw new Error("Récurrence inconnue.");
  if (!isDay(d.startsOn)) throw new Error("Date d'ouverture invalide.");
  if (d.endsOn && (!isDay(d.endsOn) || d.endsOn < d.startsOn)) throw new Error("La clôture doit suivre l'ouverture.");
  const questions: Question[] = (d.questions ?? [])
    .map((q) => ({
      id: String(q.id || "").slice(0, 20) || Math.random().toString(36).slice(2, 9),
      type: q.type,
      label: (q.label ?? "").trim().slice(0, 300),
      options: q.type === "choice" ? (q.options ?? []).map((o) => o.trim().slice(0, 120)).filter(Boolean) : undefined,
      required: !!q.required,
    }))
    .filter((q) => q.label && ["stars", "smileys", "choice", "text"].includes(q.type));
  if (!questions.length) throw new Error("Ajoutez au moins une question.");
  if (questions.some((q) => q.type === "choice" && (q.options?.length ?? 0) < 2)) throw new Error("Une question à choix demande au moins deux réponses.");
  if (new Set(questions.map((q) => q.id)).size !== questions.length) throw new Error("Questions en double.");
  return {
    title,
    description: (d.description ?? "").trim().slice(0, 600) || null,
    questions,
    audience: d.audience,
    recurrence: d.recurrence,
    starts_on: d.startsOn,
    ends_on: d.endsOn || null,
    active: !!d.active,
    anonymous: !!d.anonymous,
  };
}

/** Crée (id null) ou modifie une enquête. À la création d'une enquête ouverte, son public est notifié. */
export const saveSurvey = async (id: string | null, draft: SurveyDraft) =>
  toResult(async (): Promise<{ id: string; notified: number }> => {
    const v = await hrViewer();
    requireRh(v);
    const row = cleanDraft(draft);
    const db = hrDb(v.service);
    if (id) {
      if (!isUuid(id)) throw new Error("Enquête inconnue.");
      const { data: before } = await db.from("hr_surveys").select("questions, anonymous, active").eq("id", id).maybeSingle();
      if (!before) throw new Error("Enquête introuvable.");
      // Questions déjà répondues : identifiant gardé, type figé (sinon les statistiques mélangeraient).
      const old = new Map(((before as { questions: Question[] }).questions ?? []).map((q) => [q.id, q]));
      const { count } = await db.from("hr_survey_responses").select("id", { count: "exact", head: true }).eq("survey_id", id);
      // Anonymat figé dès la première réponse : promis au moment de répondre, il ne peut plus changer.
      if ((count ?? 0) > 0 && !!(before as { anonymous: boolean }).anonymous !== row.anonymous) {
        throw new Error(row.anonymous ? "Des réponses nominatives existent déjà : créez une nouvelle enquête anonyme." : "Des réponses ont été données sous anonymat : l'enquête ne peut plus devenir nominative.");
      }
      if ((count ?? 0) > 0 && row.questions.some((q) => old.has(q.id) && old.get(q.id)!.type !== q.type)) {
        throw new Error("Des réponses existent déjà : supprimez la question et créez-en une nouvelle plutôt que d'en changer le type.");
      }
      const { error } = await db.from("hr_surveys").update({ ...row, updated_at: new Date().toISOString() }).eq("id", id);
      if (error) throw new Error(error.message);
      // Ouverte pour la première fois (créée fermée, par ex. « Tester sur moi ») : le public est prévenu.
      const firstOpening = !(before as { active: boolean }).active && row.active && (count ?? 0) === 0 && row.starts_on <= parisDay();
      const notified = firstOpening ? await notifyAudience(v, { id, title: row.title, audience: row.audience, recurrence: row.recurrence }) : 0;
      return { id, notified };
    }
    const { data, error } = await db.from("hr_surveys").insert({ ...row, created_by: v.userId }).select("id").single();
    if (error) throw new Error(error.message);
    const newId = (data as { id: string }).id;
    let notified = 0;
    if (row.active && row.starts_on <= parisDay()) notified = await notifyAudience(v, { id: newId, title: row.title, audience: row.audience, recurrence: row.recurrence });
    return { id: newId, notified };
  });

const RECURRENCE_ADJ = { daily: "quotidienne", weekly: "hebdomadaire", monthly: "mensuelle" } as const;

async function notifyAudience(v: HrViewer, s: { id: string; title: string; audience: Survey["audience"]; recurrence: Survey["recurrence"] }) {
  let ids: string[];
  if (s.audience === "salaries") ids = [...(await salariedIds(v.service))];
  else {
    const { data } = await v.service.from("profiles").select("id");
    ids = (data ?? []).map((r) => r.id);
  }
  ids = ids.filter((id) => id !== v.userId);
  const message = s.recurrence === "once" ? "Une minute pour donner votre avis." : `Enquête ${RECURRENCE_ADJ[s.recurrence]} : quelques secondes à chaque fois.`;
  for (let i = 0; i < ids.length; i += 20) {
    await Promise.all(
      ids.slice(i, i + 20).map(async (to) => {
        const { error } = await v.service.rpc("create_notification", {
          p_user_id: to,
          p_type: "hr_survey" as never,
          p_title: `📊 ${s.title}`,
          p_message: message,
          p_actor_name: v.name,
          p_data: { survey: s.id },
        });
        if (error) console.warn("[hr-surveys.notify]", error.message);
      }),
    );
  }
  return ids.length;
}

export const deleteSurvey = async (id: string) =>
  toResult(async () => {
    if (!isUuid(id)) throw new Error("Enquête inconnue.");
    const v = await hrViewer();
    requireRh(v);
    const { error } = await hrDb(v.service).from("hr_surveys").delete().eq("id", id);
    if (error) throw new Error(error.message);
  });

/* ---------- Statistiques ---------- */

export type StatPerson = { id: string; name: string; avatarUrl: string | null; direction: string; managerId: string | null; managerName: string; employee: boolean };
/** participation : qui a répondu aux enquêtes anonymes (jamais quoi), pour le taux de participation. teamNames : N+1 cités par les réponses anonymes. */
export type SurveyStatsData = { scope: "all" | "team"; surveys: Survey[]; responses: SurveyResponse[]; people: StatPerson[]; participation: { surveyId: string; userId: string; period: string }[]; teamNames: Record<string, string> };

/** Réponses brutes pour le tableau de bord : tout l'effectif (Accès RH) ou mes N-1 (hiérarchie). */
export const getSurveyStats = async (scope: "all" | "team") =>
  toResult(async (): Promise<SurveyStatsData> => {
    const v = await hrViewer();
    if (scope === "all") requireRh(v);
    else if (!v.reportIds.length) throw new Error("Vous n'avez pas de N-1.");
    const db = hrDb(v.service);

    let ids: string[];
    if (scope === "team") ids = v.reportIds;
    else {
      const { data } = await v.service.from("profiles").select("id");
      ids = (data ?? []).map((r) => r.id);
    }

    let q = db.from("hr_survey_responses").select(RESPONSE_COLS).order("period", { ascending: true }).limit(20000);
    // Équipe : réponses nominatives de mes N-1, et réponses anonymes dont le N+1 direct est moi ou l'un d'eux.
    if (scope === "team") q = q.or(`user_id.in.(${ids.join(",")}),and(user_id.is.null,team_id.in.(${[v.userId, ...ids].join(",")}))`);
    let pq = db.from("hr_survey_participation").select("survey_id, user_id, period").limit(20000);
    if (scope === "team") pq = pq.in("user_id", ids);
    const [surveys, salaried, { data: rows, error }, { data: part }] = await Promise.all([allSurveys(v.service), salariedIds(v.service), q, pq]);
    if (error) throw new Error(error.message);
    const responses = ((rows ?? []) as ResponseRow[]).map(toResponse);

    const [{ data: profiles }, { data: hr }, managers] = await Promise.all([
      v.service.from("profiles").select("id, first_name, last_name, email, avatar_url").in("id", ids),
      db.from("hr_profiles").select("user_id, direction").in("user_id", ids),
      managerMap(v.service, ids),
    ]);
    const mgrIds = [...new Set([...managers.values(), ...responses.map((r) => r.teamId)].filter((x): x is string => !!x))];
    const { data: mgrProfiles } = mgrIds.length ? await v.service.from("profiles").select("id, first_name, last_name, email").in("id", mgrIds) : { data: [] };
    const mgrName = new Map((mgrProfiles ?? []).map((p) => [p.id, nameOf(p)]));
    const dir = new Map(((hr ?? []) as { user_id: string; direction: string | null }[]).map((r) => [r.user_id, r.direction ?? ""]));

    const people: StatPerson[] = (profiles ?? []).map((p) => {
      const m = managers.get(p.id) ?? null;
      return { id: p.id, name: nameOf(p), avatarUrl: p.avatar_url, direction: dir.get(p.id) || "", managerId: m, managerName: m ? (mgrName.get(m) ?? "—") : "", employee: salaried.has(p.id) };
    });
    const participation = ((part ?? []) as { survey_id: string; user_id: string; period: string }[]).map((p) => ({ surveyId: p.survey_id, userId: p.user_id, period: p.period }));
    return { scope, surveys, responses, people, participation, teamNames: Object.fromEntries(mgrName) };
  });

/* ---------- Dossier du salarié ---------- */

/** Réponses d'une personne (onglet « Enquêtes » de son dossier) : elle-même, sa hiérarchie, les RH. */
export const getPersonSurveys = async (personId: string) =>
  toResult(async (): Promise<MyAnswer[]> => {
    if (!isUuid(personId)) throw new Error("Personne inconnue.");
    const v = await hrViewer();
    const r = await relationTo(v, personId);
    if (!r.self && !r.chain && !r.rh) throw new Error("Ces réponses ne sont visibles que par la personne, sa hiérarchie et les RH.");
    const [{ data }, surveys] = await Promise.all([
      hrDb(v.service).from("hr_survey_responses").select(RESPONSE_COLS).eq("user_id", personId).order("period", { ascending: false }).limit(500),
      allSurveys(v.service),
    ]);
    const byId = new Map(surveys.map((s) => [s.id, s]));
    return ((data ?? []) as ResponseRow[])
      .map(toResponse)
      .filter((x) => byId.has(x.surveyId))
      .map((x) => {
        const s = byId.get(x.surveyId)!;
        return { ...x, surveyTitle: s.title, questions: s.questions, periodLabel: periodLabel(s, x.period) };
      });
  });

/* ---------- Notifier une personne (tests, relance) ---------- */

export type SurveyTarget = { id: string; name: string; avatarUrl: string | null; inAudience: boolean; answered: boolean };

/** Personnes à qui envoyer l'enquête : dans le public ou non, a déjà répondu pour la période en cours. */
export const listSurveyTargets = async (surveyId: string) =>
  toResult(async (): Promise<SurveyTarget[]> => {
    if (!isUuid(surveyId)) throw new Error("Enquête inconnue.");
    const v = await hrViewer();
    requireRh(v);
    const survey = (await allSurveys(v.service)).find((s) => s.id === surveyId);
    if (!survey) throw new Error("Enquête introuvable.");
    const period = currentPeriod(survey);
    const db = hrDb(v.service);
    const [{ data: profiles }, salaried, { data: resp }, { data: part }] = await Promise.all([
      v.service.from("profiles").select("id, first_name, last_name, email, avatar_url"),
      salariedIds(v.service),
      db.from("hr_survey_responses").select("user_id").eq("survey_id", surveyId).eq("period", period).not("user_id", "is", null),
      db.from("hr_survey_participation").select("user_id").eq("survey_id", surveyId).eq("period", period),
    ]);
    const answered = new Set([...((resp ?? []) as { user_id: string }[]), ...((part ?? []) as { user_id: string }[])].map((r) => r.user_id));
    return (profiles ?? [])
      .map((p) => ({ id: p.id, name: nameOf(p), avatarUrl: p.avatar_url, inAudience: survey.audience === "all" || salaried.has(p.id), answered: answered.has(p.id) }))
      .sort((a, b) => a.name.localeCompare(b.name, "fr"));
  });

/** Envoie l'invitation (notification, push, e-mail selon ses réglages) à une seule personne du public. */
export const notifySurveyUser = async (surveyId: string, userId: string) =>
  toResult(async () => {
    if (!isUuid(surveyId) || !isUuid(userId)) throw new Error("Paramètres invalides.");
    const v = await hrViewer();
    requireRh(v);
    const survey = (await allSurveys(v.service)).find((s) => s.id === surveyId);
    if (!survey) throw new Error("Enquête introuvable.");
    if (!isOpen(survey)) throw new Error("L'enquête n'est pas ouverte aujourd'hui (fermée, programmée ou terminée).");
    if (survey.audience === "salaries" && !(await salariedIds(v.service)).has(userId)) {
      throw new Error("Cette personne n'est pas salariée : elle ne verrait pas l'enquête. Passez le public à « Tous les utilisateurs » ou cochez Salarié dans sa fiche.");
    }
    const { error } = await v.service.rpc("create_notification", {
      p_user_id: userId,
      p_type: "hr_survey" as never,
      p_title: `📊 ${survey.title}`,
      p_message: "Les RH vous invitent à répondre : une minute suffit.",
      p_actor_name: v.name,
      p_data: { survey: survey.id },
    });
    if (error) throw new Error(error.message);
  });
