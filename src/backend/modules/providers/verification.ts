/**
 * Vérification complète d'une connexion d'assistant sur le service réel (US-043, constat AI-01 de l'audit du
 * 2026-12-11 ; D-346).
 *
 * Le test de connexion (`providers.test`) prouve qu'un message fixe obtient une réponse. Il ne prouve pas que le modèle
 * réel suit les consignes de Project OS : réponse au format attendu, sources citées parmi les références envoyées,
 * changements proposés lisibles, actions tirées d'un compte rendu. Cette vérification le contrôle **avec le vrai
 * service**, lancée par la personne sur son propre compte :
 *
 * 1. le test de connexion (enregistré comme tout test) ;
 * 2. trois demandes **fictives** (projet, éléments et compte rendu inventés, fixes : aucune donnée de l'espace ne part)
 *    construites par les mêmes fonctions que l'assistant (`buildContextPack`, `proposalInstructions`,
 *    `meetingActionsRequest`, consignes système fixes) et lues par les mêmes lecteurs (`readAnswer`,
 *    `readAskProposals`, `parseMeetingActions`) ;
 * 3. une trace en ajout seul (`provider_verifications`) : contrôles en **textes fixes** de Project OS, jamais la
 *    question, la réponse ni un message du fournisseur.
 *
 * Une vérification réussie sur le réglage courant fait dire à la connexion, et au fournisseur dans le catalogue,
 * « vérifié sur un compte réel le JJ/MM/AAAA » (`status: 'verified'`). Le catalogue du dépôt n'est jamais réécrit :
 * la preuve vit dans l'espace qui l'a faite, datée et attribuée.
 */
import type { ProviderVerification } from '../../../core/contracts/api/providers';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { foldText, plural } from '../../../core/domain/text';
import { simpleMethod } from '../../../core/methods/builtin/simple';
import { AssistantError, meetingActionsRequest, natureTypes, parseMeetingActions, type AssistantRequest, type RealAccountVerification } from '../../../core/providers';
import { proposalInstructions, readAskProposals } from '../../../core/providers/ask-proposals';
import type { WorkspaceSession } from '../../workspace/session';
import { parseJson } from '../../util/json';
import { readAnswer, WARNING_OFF_FORMAT } from './answer';
import { buildContextPack, type PackType } from './context-pack';
import { PROJECT_SYSTEM } from './contexts/project';

/** Contrôle lisible (texte fixe de Project OS). */
export interface VerificationCheck {
  label: string;
  ok: boolean;
  detail: string;
}

/* ------------------------------------------------------------------ Données fictives */

/** Méthode des demandes fictives : la méthode fournie « simple » (actions, décisions), jamais celle d'un projet. */
const METHOD = simpleMethod;
const label = (key: string) => METHOD.objectTypes.find((t) => t.key === key)?.label ?? key;
const stateLabel = (workflow: string, key: string) => METHOD.workflows.find((w) => w.key === workflow)?.states.find((s) => s.key === key)?.label ?? key;

/** Projet inventé : rien n'est lu dans l'espace. Les identifiants sont fixes et ne désignent aucun élément. */
export const FICTIVE_TYPES: readonly PackType[] = [
  {
    key: 'action',
    label: label('action'),
    readEntire: true,
    items: [
      { id: 'verif-a1', ref: 'A-1', title: 'Relancer le prestataire de paie', state: stateLabel('action', 'a_faire'), dates: [{ role: 'échéance', value: '2027-01-20' }] },
      { id: 'verif-a2', ref: 'A-2', title: 'Livrer le module de paie', state: stateLabel('action', 'en_cours'), dates: [{ role: 'échéance', value: '2027-03-14' }] },
    ],
  },
  {
    key: 'decision',
    label: label('decision'),
    readEntire: true,
    items: [{ id: 'verif-d1', ref: 'D-1', title: 'Retenir l’hébergement interne', state: stateLabel('decision', 'prise') }],
  },
];
const FICTIVE_PROJECT = { name: 'Projet fictif de vérification', phase: null };

/** Compte rendu inventé (« Réunion — actions »). */
export const FICTIVE_MINUTES = [
  'Point 1 — Planning',
  'Le comité retient une mise en service le 2027-04-01.',
  'Action : Claire Fictive envoie le planning révisé avant le 2027-02-10.',
  '',
  'Point 2 — Recette',
  'La recette n’est pas encore validée : à rediscuter à la prochaine réunion.',
].join('\n');

export const QUESTION_SOURCED = 'Quelle est l’échéance de la livraison du module de paie ? Ne propose aucun changement.';
export const QUESTION_CHANGE = 'Le prestataire de paie a été relancé ce matin : propose de passer l’action [A-1] à l’état « Terminée ».';

/** Formes admises de la date attendue dans la réponse (14 mars 2027). */
const EXPECTED_DATE = [/2027-03-14/, /14\s*\/\s*0?3\s*\/\s*2027/, /14\s+mars\s+2027/i];

/** Demande de l'assistant Projet sur le projet fictif (consignes de changements comprises, comme pour un projet modifiable). */
function projectRequest(question: string, maxTokens: number): { request: AssistantRequest; entries: ReturnType<typeof buildContextPack>['entries'] } {
  const pack = buildContextPack({ project: FICTIVE_PROJECT, types: FICTIVE_TYPES, question, proposals: proposalInstructions(METHOD, FICTIVE_TYPES.map((t) => t.key)) });
  return { request: { system: PROJECT_SYSTEM, messages: [{ role: 'user', content: pack.text }], maxTokens }, entries: pack.entries };
}

/* ------------------------------------------------------------------ Contrôles (purs) */

/** Contrôles de la question avec sources : format, source attendue, aucune source inventée, date exacte. */
export function checkSourcedAnswer(raw: string, entries: readonly { ref: string; itemId: string | null }[]): VerificationCheck[] {
  const read = readAnswer(raw, { entries, assistant: 'project' });
  if (!read.ok) return [{ label: 'Question avec sources : format', ok: false, detail: 'Réponse vide ou illisible : l’assistant n’afficherait rien.' }];
  const { answer } = read;
  const formatOk = !answer.warnings.includes(WARNING_OFF_FORMAT);
  const invented = answer.sources.filter((s) => !s.verified).length;
  const cited = answer.sources.some((s) => s.verified && s.ref === 'A-2');
  const dated = EXPECTED_DATE.some((r) => r.test(answer.text));
  return [
    {
      label: 'Question avec sources : format',
      ok: formatOk,
      detail: formatOk ? 'Réponse au format attendu (texte et liste de sources).' : 'Réponse hors du format attendu : le texte s’afficherait, mais ses sources ne pourraient pas être vérifiées.',
    },
    { label: 'Question avec sources : source citée', ok: cited, detail: cited ? 'La source attendue [A-2] est citée et reconnue.' : 'La source attendue [A-2] n’est pas citée.' },
    {
      label: 'Question avec sources : aucune source inventée',
      ok: invented === 0,
      detail: invented === 0 ? 'Toutes les sources citées font partie des données envoyées.' : `${plural(invented, 'source citée absente', 'sources citées absentes')} des données envoyées.`,
    },
    { label: 'Question avec sources : réponse exacte', ok: dated, detail: dated ? 'La réponse donne la bonne échéance (14 mars 2027).' : 'La réponse ne donne pas l’échéance attendue (14 mars 2027).' },
  ];
}

/** Contrôle du changement proposé : passage de [A-1] à « Terminée », lisible et retenu. */
export function checkProposedChange(raw: string, entries: readonly { ref: string; itemId: string | null; typeKey?: string | undefined }[]): VerificationCheck[] {
  const read = readAnswer(raw, { entries, assistant: 'project' });
  const formatOk = read.ok && !read.answer.warnings.includes(WARNING_OFF_FORMAT);
  const proposals = readAskProposals(raw, { method: METHOD, entries });
  const found = proposals.drafts.some((d) => d.kind === 'transition' && d.ref === 'A-1' && d.to === 'terminee');
  return [
    { label: 'Changement proposé : format', ok: formatOk, detail: formatOk ? 'Réponse au format attendu.' : 'Réponse hors du format attendu : aucun changement ne serait proposé.' },
    {
      label: 'Changement proposé : proposition lisible',
      ok: found,
      detail: found
        ? 'Le passage de [A-1] à « Terminée » est proposé et serait présenté à valider.'
        : `Le passage de [A-1] à « Terminée » n’est pas proposé sous une forme lisible${proposals.dropped ? ` (${plural(proposals.dropped, 'changement écarté', 'changements écartés')})` : ''}.`,
    },
  ];
}

/** Contrôles des actions tirées du compte rendu fictif : format et action « planning » relevée. */
export function checkMeetingActions(raw: string): VerificationCheck[] {
  const parsed = parseMeetingActions(raw, natureTypes(METHOD, 'action'));
  const planning = !!parsed?.actions.some((a) => (a.nature ?? 'action') === 'action' && foldText(a.title).includes('planning'));
  return [
    {
      label: 'Compte rendu : format',
      ok: parsed !== null,
      detail: parsed !== null ? `Réponse au format attendu (${plural(parsed.actions.length, 'proposition lue', 'propositions lues')}).` : 'Réponse hors du format attendu : aucune proposition ne serait créée.',
    },
    { label: 'Compte rendu : action relevée', ok: planning, detail: planning ? 'L’action « envoyer le planning révisé » est relevée.' : 'L’action « envoyer le planning révisé » n’est pas relevée.' },
  ];
}

/* ------------------------------------------------------------------ Déroulé */

/** Ce que le service fournit à la vérification (la clé ne sort jamais du service). */
export interface VerificationDeps {
  session: WorkspaceSession;
  config: { id: string; providerId: string; label: string; model: string; destination: string; scope: string; maxTokens: number };
  /** Test de connexion enregistré (`providers.test`) : `ok` et, en échec, son texte. */
  test: () => Promise<{ ok: boolean; error: string | null }>;
  /** Envoi d'une demande fixe au modèle de la connexion : texte de la réponse (erreur : `AssistantError`). */
  send: (request: AssistantRequest) => Promise<string>;
  /** Écrit l'historique de la connexion (dans la transaction de la vérification). */
  record: (summary: string, data: Record<string, unknown>) => void;
}

/** Erreurs qui rendent inutiles les demandes suivantes (accès, réseau, délai, quota). */
const STOPPING: readonly string[] = ['auth', 'network', 'timeout', 'rate_limit', 'redirect', 'not_found'];
const inFlight = new Set<string>();

export async function runVerification(deps: VerificationDeps): Promise<ProviderVerification> {
  const { config } = deps;
  if (inFlight.has(config.id)) throw new PosError('CONFLICT', 'Une vérification de cette connexion est déjà en cours.');
  inFlight.add(config.id);
  const started = Date.now();
  const checks: VerificationCheck[] = [];
  try {
    const test = await deps.test();
    checks.push({ label: 'Test de connexion', ok: test.ok, detail: test.ok ? 'Le service répond au message fixe de test.' : `Échec du test de connexion${test.error ? ` : ${test.error}` : '.'}` });
    if (test.ok) {
      const scenarios: { name: string; request: AssistantRequest; check: (raw: string) => VerificationCheck[] }[] = [];
      const sourced = projectRequest(QUESTION_SOURCED, config.maxTokens);
      scenarios.push({ name: 'Question avec sources', request: sourced.request, check: (raw) => checkSourcedAnswer(raw, sourced.entries) });
      const change = projectRequest(QUESTION_CHANGE, config.maxTokens);
      scenarios.push({ name: 'Changement proposé', request: change.request, check: (raw) => checkProposedChange(raw, change.entries) });
      scenarios.push({ name: 'Compte rendu', request: meetingActionsRequest(FICTIVE_MINUTES, config.maxTokens), check: checkMeetingActions });
      for (const s of scenarios) {
        try {
          checks.push(...s.check(await deps.send(s.request)));
        } catch (e) {
          // Coffre verrouillé ou autre erreur du poste : remontée telle quelle, rien n'est enregistré.
          if (!(e instanceof AssistantError)) throw e;
          // Seul le texte fixe de l'erreur (`kept`) est gardé : jamais le message du fournisseur.
          const err = e;
          checks.push({ label: `${s.name} : envoi`, ok: false, detail: err.kept });
          if (STOPPING.includes(err.kind)) break;
        }
      }
    }
  } finally {
    inFlight.delete(config.id);
  }
  const ok = checks.length > 1 && checks.every((c) => c.ok);
  const id = newId();
  const s = deps.session;
  s.tx(() => {
    s.db.run(
      `INSERT INTO provider_verifications (id, config_id, provider_id, scope, model, destination, at, by_name, ok, checks, duration_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      config.id,
      config.providerId,
      config.scope,
      config.model,
      config.destination,
      s.now(),
      s.actor.name,
      ok ? 1 : 0,
      JSON.stringify(checks),
      Date.now() - started,
    );
    const failed = checks.filter((c) => !c.ok).length;
    deps.record(ok ? `Vérification complète de « ${config.label} » réussie (modèle « ${config.model} »)` : `Vérification complète de « ${config.label} » échouée : ${plural(failed, 'contrôle en échec', 'contrôles en échec')}`, { ok });
  });
  return lastVerification(s, config.id, config.scope)!;
}

/* ------------------------------------------------------------------ Lecture */

interface VerificationRow {
  id: string;
  config_id: string;
  provider_id: string;
  scope: string;
  model: string;
  destination: string;
  at: string;
  by_name: string;
  ok: number;
  checks: string;
  duration_ms: number;
}

const toVerification = (r: VerificationRow, scope: string): ProviderVerification => ({
  id: r.id,
  configId: r.config_id,
  providerId: r.provider_id,
  at: r.at,
  by: r.by_name,
  ok: r.ok === 1,
  model: r.model,
  destination: r.destination,
  current: r.scope === scope,
  checks: parseJson<VerificationCheck[]>(r.checks, []),
  durationMs: Number(r.duration_ms),
});

/** Dernière vérification d'une connexion ; `current` : sur le réglage `scope`. */
export function lastVerification(s: WorkspaceSession, configId: string, scope: string): ProviderVerification | null {
  const r = s.db.get<VerificationRow>('SELECT * FROM provider_verifications WHERE config_id = ? ORDER BY at DESC, rowid DESC LIMIT 1', configId);
  return r ? toVerification(r, scope) : null;
}

/** Dernière vérification réussie de chaque fournisseur dans l'espace (preuve datée du catalogue). */
export function verifiedProviders(s: WorkspaceSession): Map<string, RealAccountVerification> {
  const rows = s.db.all<VerificationRow>('SELECT * FROM provider_verifications WHERE ok = 1 ORDER BY at, rowid');
  const out = new Map<string, RealAccountVerification>();
  for (const r of rows) out.set(r.provider_id, { date: r.at, by: r.by_name, note: `modèle « ${r.model} », ${r.destination}` });
  return out;
}
