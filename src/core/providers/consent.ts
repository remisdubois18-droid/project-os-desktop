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
 * Tranches suivantes (ajouts seulement) : T15 (`project.long-text`, `project.people`, `project.amounts`), T18
 * (`project.module-*`), T11 (`method.draft-element`), T12 (`guide.sections`), CF-IA (genre de la création assistée de
 * connecteur).
 */
import { askTask } from './ask';

/** Genres de données de cette version, à clé stable (jamais réutilisée). */
export const DATA_KINDS = ['meeting.text', 'meeting.transcription', 'instructions.fixed', 'project.summary', 'project.items', 'methods.published'] as const;
export type DataKind = (typeof DATA_KINDS)[number];

/** Libellés lisibles des genres (retouchables sans nouvel accord : le sens reste celui de la clé). */
export const DATA_KIND_LABELS: Readonly<Record<DataKind, string>> = {
  'meeting.text': 'le texte du compte rendu que vous saisissez ou collez',
  'meeting.transcription': 'la transcription d’une réunion que vous choisissez',
  'instructions.fixed': 'des consignes fixes de Project OS, montrées avant l’envoi',
  'project.summary': 'le nom du projet et sa phase en cours',
  'project.items': 'les éléments des types choisis à l’envoi : référence, type, titre, état, phase et dates',
  'methods.published': 'les versions publiées des méthodes de l’espace (types, champs, états, phases)',
};

/**
 * Table **figée** des libellés des accords anciens (enregistrés par `providers.enable` avant cette tranche, champ
 * `dataSent`) vers les genres qu'ils nommaient. Ne jamais modifier une entrée : un accord donné reste lu comme il a été
 * donné. Libellé absent de la table : aucun genre.
 */
export const LEGACY_CONSENT_LABELS: Readonly<Record<string, readonly DataKind[]>> = Object.freeze({
  // Libellé d'avant le commit 15f716f6 (2026-09-28) : texte saisi ou collé seulement.
  'le texte du compte rendu que vous saisissez ou collez': Object.freeze(['meeting.text'] as const),
  // Libellé depuis 15f716f6 : texte saisi ou collé, ou transcription choisie.
  'le texte du compte rendu que vous saisissez ou collez, ou la transcription que vous choisissez': Object.freeze(['meeting.text', 'meeting.transcription'] as const),
  'des consignes fixes (ci-dessous), sans aucune autre donnée du projet': Object.freeze(['instructions.fixed'] as const),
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
