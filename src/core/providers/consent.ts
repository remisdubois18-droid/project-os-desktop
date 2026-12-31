/**
 * Accord par connexion, par assistant et par genre de données (UC-41 ; décision D6 = A du propriétaire, 18 octobre
 * 2026 : « une case d'accord par assistant, aucune cochée d'avance ; un assistant ou une donnée ajoutés demandent un
 * nouvel accord »). Fiche `assistants-projet-admin` v8, §2.4, tranche T0. Fonctions pures, sans base ni réseau.
 *
 * - Chaque **genre de données** a une **clé stable** : un libellé peut être retouché sans nouvel accord ; un changement
 *   de sens exige une clé nouvelle. **Une clé n'est jamais réutilisée** (retirée, elle reste réservée ici).
 * - Un accord **ancien** (enregistré avant cette tranche) ne porte que des libellés (`dataSent`) : ils sont traduits par
 *   une **table figée** (`LEGACY_CONSENT_LABELS`) ; un libellé inconnu ne donne aucun genre. Un accord sans
 *   `assistants` ne nomme que « Réunion — actions » (`meeting-actions`).
 * - `consentCovers` dit si un accord couvre **une demande** : assistant nommé, et chaque genre exigé par la tâche (et sa
 *   source, s'il y en a) présent dans l'accord. Il ne vise que les connexions de capacité `assistant` : une connexion
 *   de transcription garde son accord d'aujourd'hui (§2.4, choix de coordination).
 *
 * Tranche T3 (fiche v14.1, §2.4) : `assistantConsentKinds` (genres écrits par `providers.enable` pour un assistant
 * nommé), `checkConsent` (envoi et relecture après la réponse : refus `VALIDATION` si `consentCovers` est faux) et
 * `checkPreviewConsent` (aperçu : refus sans l'assistant ou sans un genre fixe de la tâche ; genres de source non
 * couverts rendus dans `gaps`). Fonctions pures : elles ne lisent ni le coffre ni la base, et n'envoient rien.
 *
 * Tranches suivantes (ajouts seulement) : T15 (`project.long-text`, `project.people`, `project.amounts`), T18
 * (`project.module-*`), T11 (`method.draft-element`), T12 (`guide.sections`), CF-IA (genre de la création assistée de
 * connecteur).
 */
import { PosError } from '../contracts/errors';
import { askTask, ASK_TASKS } from './ask';

/** Genres de données de cette version, à clé stable (jamais réutilisée). */
export const DATA_KINDS = ['meeting.text', 'meeting.transcription', 'instructions.fixed', 'project.summary', 'project.items', 'methods.published', 'portfolio.projects', 'portfolio.found', 'meeting.date'] as const;
export type DataKind = (typeof DATA_KINDS)[number];

/** Libellés lisibles des genres (retouchables sans nouvel accord : le sens reste celui de la clé). */
export const DATA_KIND_LABELS: Readonly<Record<DataKind, string>> = {
  'meeting.text': 'le texte que vous saisissez, collez ou reprenez d’un fichier (compte rendu, courriel, document)',
  'meeting.transcription': 'la transcription d’une réunion que vous choisissez',
  'instructions.fixed': 'des consignes fixes de Project OS, montrées avant l’envoi',
  'project.summary': 'le nom du projet et son étape en cours',
  'project.items': 'les éléments des types choisis à l’envoi : référence, type, titre, état, étape et dates',
  'methods.published': 'les versions publiées des méthodes de l’Espace de travail (types, champs, états, étapes)',
  'portfolio.projects':
    'pour chaque projet en cours : nom, code, programme, direction, étape, avancement, prochain jalon, nombre de dépendances en conflit et de risques ouverts, éléments en retard, bloqués, décisions à prendre et risques les plus élevés (nombre, référence, titre et date prévue ou limite), dépassement de budget (sans montant)',
  'portfolio.found':
    'les éléments de vos projets trouvés pour votre question : projet, référence, type, titre, état et dates (pour un commentaire, une case, un document ou une pièce jointe : l’élément qui le porte, ou le titre du document et le nom du fichier)',
  'meeting.date': 'la date de la réunion choisie',
};

/**
 * Table **figée** des libellés des accords anciens (enregistrés par `providers.enable` avant cette tranche, champ
 * `dataSent`) vers les genres qu'ils nommaient. Ne jamais modifier une entrée : un accord donné reste lu comme il a été
 * donné. Libellé absent de la table : aucun genre.
 */
export const LEGACY_CONSENT_LABELS: Readonly<Record<string, readonly DataKind[]>> = Object.freeze({
  // Libellé d'avant le commit 11fc8be1 (2026-09-28) : texte saisi ou collé seulement.
  'le texte du compte rendu que vous saisissez ou collez': Object.freeze(['meeting.text'] as const),
  // Libellé depuis 11fc8be1 : texte saisi ou collé, ou transcription choisie.
  'le texte du compte rendu que vous saisissez ou collez, ou la transcription que vous choisissez': Object.freeze(['meeting.text', 'meeting.transcription'] as const),
  // Libellé depuis D-1570 : le texte peut venir d'un fichier, repris dans la même case et relu avant l'envoi.
  'le texte que vous saisissez, collez ou reprenez d’un fichier (compte rendu, courriel, document), ou la transcription que vous choisissez': Object.freeze(['meeting.text', 'meeting.transcription'] as const),
  'des consignes fixes (ci-dessous), sans aucune autre donnée du projet': Object.freeze(['instructions.fixed'] as const),
  // Date jointe au compte rendu (ajoutée le 2026-12-24) : un accord qui ne porte pas ce libellé ne la couvre pas.
  'la date de la réunion choisie, sinon la date du jour': Object.freeze(['meeting.date'] as const),
});

/** Assistant nommé par un accord ancien qui ne porte pas de liste d'assistants. */
export const LEGACY_CONSENT_ASSISTANT = 'meeting-actions';

/** Accord tel qu'il est enregistré sur une connexion (`provider_configs.consent`, JSON). */
export interface StoredConsent {
  by: string;
  at: string;
  destination: string;
  dataSent: string[];
  /** Assistants nommés par l'accord (T3) ; absent dans un accord ancien. */
  assistants?: string[] | undefined;
  /** Genres de données acceptés, par clé stable (T3) ; absent dans un accord ancien. */
  kinds?: string[] | undefined;
}

const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

/** Assistants nommés par un accord : sa liste, sinon (accord ancien) « Réunion — actions » seulement. */
export function consentAssistants(consent: Pick<StoredConsent, 'assistants'> | null | undefined): string[] {
  if (!consent) return [];
  return isStringArray(consent.assistants) ? [...consent.assistants] : [LEGACY_CONSENT_ASSISTANT];
}

/** Genres acceptés par un accord : sa liste, sinon (accord ancien) la traduction de ses libellés par la table figée. */
export function consentKinds(consent: Pick<StoredConsent, 'kinds' | 'dataSent'> | null | undefined): string[] {
  if (!consent) return [];
  if (isStringArray(consent.kinds)) return [...new Set(consent.kinds)];
  const labels = isStringArray(consent.dataSent) ? consent.dataSent : [];
  const out = new Set<string>();
  for (const label of labels) {
    if (!Object.prototype.hasOwnProperty.call(LEGACY_CONSENT_LABELS, label)) continue;
    for (const k of LEGACY_CONSENT_LABELS[label]!) out.add(k);
  }
  return [...out];
}

/**
 * Genres exigés par une demande : ceux de la tâche, plus ceux de la source choisie. `null` si la tâche est inconnue, si
 * elle n'appartient pas à cet assistant, si la source est inconnue de la tâche, ou si la tâche déclare des sources et
 * qu'aucune n'est donnée (prudence : on ne devine jamais la source).
 */
export function requiredKinds(assistant: string, task: string, source?: string): string[] | null {
  const t = askTask(task);
  if (!t || t.assistant !== assistant) return null;
  const sources = t.sources ?? null;
  if (source !== undefined) {
    if (!sources || !Object.prototype.hasOwnProperty.call(sources, source)) return null;
    return [...new Set([...t.kinds, ...sources[source]!])];
  }
  if (sources && Object.keys(sources).length) return null;
  return [...t.kinds];
}

/**
 * Vrai si l'accord couvre **cette** demande : l'assistant est nommé par l'accord, et chaque genre exigé par la tâche
 * (et par sa source) y figure. Faux sans accord, pour un assistant non nommé, une tâche ou une source inconnue, ou s'il
 * manque un seul genre. Fonction pure : le contrôle est fait avant tout réseau, puis relu après la réponse (T1, T3).
 */
export function consentCovers(consent: StoredConsent | null | undefined, assistant: string, task: string, source?: string): boolean {
  if (!consent) return false;
  if (!consentAssistants(consent).includes(assistant)) return false;
  const required = requiredKinds(assistant, task, source);
  if (!required) return false;
  const accepted = new Set(consentKinds(consent));
  return required.every((k) => accepted.has(k));
}

/* ------------------------------------------------------------------ Contrôles de l'accord (tranche T3) */

/** Assistants qu'un accord peut nommer : ceux des tâches de cette version (`meeting-actions`, `project`, `administration`). */
export const CONSENT_ASSISTANTS: readonly string[] = Object.freeze([...new Set(ASK_TASKS.map((t) => t.assistant))]);

/**
 * Genres qu'un accord donné pour cet assistant accepte (`providers.enable`, T3) : genres de toutes ses tâches (facultatifs
 * compris) et de toutes leurs sources, dans l'ordre de `DATA_KINDS`. `null` pour un assistant inconnu de cette version.
 */
export function assistantConsentKinds(assistant: string): DataKind[] | null {
  const tasks = ASK_TASKS.filter((t) => t.assistant === assistant);
  if (!tasks.length) return null;
  const kinds = new Set<string>(tasks.flatMap((t) => [...t.kinds, ...(t.optional ?? []), ...Object.values(t.sources ?? {}).flat()]));
  return DATA_KINDS.filter((k) => kinds.has(k));
}

/** Début fixe du refus d'un envoi que l'accord ne couvre pas (les écrans et les essais s'y fient). */
export const CONSENT_NOT_COVERED = 'L’accord donné pour cette connexion ne couvre pas cette demande : rien n’a été envoyé.';
/** Fin fixe : ce que la personne peut faire. */
export const CONSENT_RENEW = 'Renouvelez l’accord de la connexion dans « Services d’IA ».';

/** Demande à contrôler : assistant, tâche et, pour une tâche à sources, la source choisie. */
export interface ConsentRequest {
  assistant: string;
  task: string;
  source?: string | undefined;
}

const labelsOf = (kinds: readonly string[]) => kinds.map((k) => (Object.prototype.hasOwnProperty.call(DATA_KIND_LABELS, k) ? DATA_KIND_LABELS[k as DataKind] : k));

function refuse(why: string, details: { assistant: string; task: string; missing: string[] }): never {
  throw new PosError('VALIDATION', `${CONSENT_NOT_COVERED} ${why} ${CONSENT_RENEW}`, { reason: 'consent', ...details });
}

/**
 * Contrôle de l'accord à l'envoi et à la relecture après la réponse (T3, §2.4) : lève `VALIDATION` si `consentCovers`
 * est faux (pas d'accord, assistant non nommé, tâche ou source inconnue, genre manquant). Fonction pure : elle ne lit
 * ni le coffre ni la base et n'envoie rien ; l'appelant la place avant la lecture de la clé.
 */
export function checkConsent(consent: StoredConsent | null | undefined, req: ConsentRequest): void {
  if (consentCovers(consent, req.assistant, req.task, req.source)) return;
  const details = { assistant: req.assistant, task: req.task, missing: [] as string[] };
  if (!consent) refuse('Aucun accord n’est enregistré.', details);
  if (!consentAssistants(consent).includes(req.assistant)) refuse('L’assistant n’est pas nommé par l’accord.', details);
  const required = requiredKinds(req.assistant, req.task, req.source);
  if (!required) refuse('Demande inconnue de cette version (tâche ou source).', details);
  const accepted = new Set(consentKinds(consent));
  const missing = required.filter((k) => !accepted.has(k));
  refuse(`Données non couvertes : ${labelsOf(missing).join(' ; ')}.`, { ...details, missing });
}

/**
 * Contrôle de l'accord à l'aperçu (T3, §2.4), quand la source n'est pas encore connue : refuse (`VALIDATION`) l'accord
 * absent, qui ne nomme pas l'assistant, ou à qui manque un genre **fixe** de la tâche ; rend dans `gaps` les genres de
 * source non couverts (dans l'ordre de `DATA_KINDS`), que l'écran de la réunion peut afficher. Fonction pure.
 */
export function checkPreviewConsent(consent: StoredConsent | null | undefined, req: Omit<ConsentRequest, 'source'>): { gaps: DataKind[] } {
  const details = { assistant: req.assistant, task: req.task, missing: [] as string[] };
  const t = askTask(req.task);
  if (!t || t.assistant !== req.assistant) refuse('Demande inconnue de cette version (tâche).', details);
  if (!consent) refuse('Aucun accord n’est enregistré.', details);
  if (!consentAssistants(consent).includes(req.assistant)) refuse('L’assistant n’est pas nommé par l’accord.', details);
  const accepted = new Set(consentKinds(consent));
  const missing = t.kinds.filter((k) => !accepted.has(k));
  if (missing.length) refuse(`Données non couvertes : ${labelsOf(missing).join(' ; ')}.`, { ...details, missing: [...missing] });
  const sourceKinds = new Set<string>(Object.values(t.sources ?? {}).flat());
  return { gaps: DATA_KINDS.filter((k) => sourceKinds.has(k) && !accepted.has(k)) };
}
