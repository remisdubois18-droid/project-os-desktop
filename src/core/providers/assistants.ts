/**
 * Assistants facultatifs (UC-41 ; D-07, D-08) : un assistant prépare une requête explicite, lit la réponse du modèle
 * et en tire des **propositions** (jamais une écriture de l'état officiel) ; un humain les valide ou les rejette par
 * le mécanisme du noyau (`proposals.accept`, `proposals.reject`). Le produit reste complet sans assistant.
 *
 * Premier assistant : « Réunion — actions » : propositions d'actions à partir d'un texte **saisi, collé ou repris d'un fichier** par
 * l'utilisateur (compte rendu, courriel, document ; D-1570). Les données envoyées sont exactement ce texte, une date (celle de la réunion choisie, sinon celle du jour) et les
 * consignes ci-dessous, montrés avant l'envoi.
 */
import { isIsoDate } from '../domain/dates';
import { passagesBetween } from '../domain/linear-text';
import { dueKey as dueKeyOf } from '../domain/work-due';
import type { FieldValues, Proposal } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { resolveQualityConfig } from '../quality/config';
import type { AssistantRequest } from './protocols';

export const ASSISTANT_KINDS = ['meeting-actions'] as const;
export type AssistantKind = (typeof ASSISTANT_KINDS)[number];

export interface AssistantDefinition {
  kind: AssistantKind;
  label: string;
  description: string;
  /** Genres de données envoyées au fournisseur (affichés avant activation et avant chaque envoi). */
  dataSent: string[];
  /** Trait des types d'objet proposés comme cible. */
  targetTrait: 'action';
}

/** Date jointe au compte rendu, telle que l'accord l'annonce ; l'aperçu nomme à sa place celle qui part (`meetingReference`). */
export const MEETING_DATE_SENT = 'la date de la réunion choisie, sinon la date du jour';

export const ASSISTANTS: readonly AssistantDefinition[] = [
  {
    kind: 'meeting-actions',
    label: 'Réunion — actions',
    description:
      'Propose, point par point, des actions, décisions, réserves et questions à partir d’un compte rendu, d’un courriel ou de tout autre texte : chacune est une proposition à valider, corriger ou écarter ; ce qui n’a pas été décidé arrive « à confirmer » ; rien n’est créé sans vous.',
    dataSent: [
      'le texte que vous saisissez, collez ou reprenez d’un fichier (compte rendu, courriel, document), ou la transcription que vous choisissez',
      MEETING_DATE_SENT,
      'des consignes fixes (ci-dessous), sans aucune autre donnée du projet',
    ],
    targetTrait: 'action',
  },
];

/** Taille maximale du texte envoyé en une requête (caractères) ; au-delà, découpage (`splitForAssistant`). */
export const ASSISTANT_MAX_INPUT = 20_000;

/**
 * Découpage d'un texte long en parties d'au plus `max` caractères (mission 2, D2-7) : aux paragraphes, sinon aux
 * phrases, sinon à la limite ; aucune partie vide ; l'ordre est conservé ; aucun caractère n'est perdu hors des
 * espaces de coupure.
 */
export function splitForAssistant(text: string, max = ASSISTANT_MAX_INPUT): string[] {
  const t = text.trim();
  if (t.length <= max) return [t];
  const pieces: string[] = [];
  const pushPiece = (p: string) => {
    let rest = p;
    while (rest.length > max) {
      const head = rest.slice(0, max);
      const cut = Math.max(head.lastIndexOf('. '), head.lastIndexOf('\n'), head.lastIndexOf(' '));
      const at = cut > max / 2 ? cut + 1 : max;
      pieces.push(rest.slice(0, at).trim());
      rest = rest.slice(at).trim();
    }
    if (rest) pieces.push(rest);
  };
  for (const para of t.split(/\n\s*\n/)) pushPiece(para.trim());
  // Regroupe les paragraphes courts tant que la partie reste sous la limite.
  const chunks: string[] = [];
  for (const p of pieces) {
    if (!p) continue;
    const last = chunks[chunks.length - 1];
    if (last !== undefined && last.length + 2 + p.length <= max) chunks[chunks.length - 1] = `${last}\n\n${p}`;
    else chunks.push(p);
  }
  return chunks;
}

/**
 * Fusion des actions de plusieurs parties : doublons (même titre, casse et espaces ignorés) retirés, premier gardé.
 * Les formes codées (`coded`) suivent les avertissements une à une ; un avertissement d'une partie sans forme codée
 * reçoit le code générique (AP-FIN-C, C2).
 */
export function mergeActions(parts: ParsedActions[]): ParsedActions {
  const seen = new Set<string>();
  const actions: ProposedAction[] = [];
  const warnings: string[] = [];
  const coded: CodedWarning[] = [];
  let dropped = 0;
  for (const [index, p] of parts.entries()) {
    warnings.push(...p.warnings);
    coded.push(...p.warnings.map((_, j) => p.coded?.[j] ?? GENERIC_WARNING));
    for (const a of p.actions) {
      const key = `${a.nature ?? 'action'}|${normalize(a.point ?? '')}|${normalize(a.title)}`;
      if (seen.has(key)) {
        dropped++;
        continue;
      }
      seen.add(key);
      if (actions.length >= ASSISTANT_MAX_PROPOSALS) {
        warnings.push(`« ${a.title} » ignorée : ${ASSISTANT_MAX_PROPOSALS} propositions au plus par envoi.`);
        coded.push({ code: 'plafond-propositions', part: index + 1 });
        continue;
      }
      actions.push(a);
    }
  }
  if (dropped) {
    warnings.push(`${dropped > 1 ? `${dropped} actions en double entre les parties du texte : non reprises` : '1 action en double entre les parties du texte : non reprise'}.`);
    coded.push({ code: 'doublons', count: dropped });
  }
  return { actions, warnings, coded };
}

/* ------------------------------------------------------------------ Formes codées des avertissements (AP-FIN-C) */

/**
 * Codes des avertissements de « Réunion — actions » (AP-FIN-C ; décision Q1 (a) de la coordination, D-255 « on
 * anonymise au maximum »). La trace d'un envoi (`provider_runs.warnings`, rendue par `providers.runs` à d'autres
 * comptes) ne garde que ces formes : un code, des rangs et des nombres, jamais un texte écrit par le modèle (titre,
 * échéance, responsable, citation, étiquette). Le texte complet reste dans la réponse de l'appel, au seul appelant.
 * `generique` : tout avertissement sans forme codée (C2).
 */
export const ASSISTANT_WARNING_CODES = [
  'citation-retiree',
  'citation-absente',
  'echeance-non-reprise',
  'responsable-non-repris',
  'element-sans-titre',
  'plafond-propositions',
  'doublons',
  'parties',
  'etiquette-inconnue',
  'valeurs-non-reprises',
  'refus',
  'nature-sans-type',
  'date-retenue',
  'generique',
] as const;
export type AssistantWarningCode = (typeof ASSISTANT_WARNING_CODES)[number];

/**
 * Avertissement sous forme codée. Aucun champ ne reçoit un texte de la réponse : `part` et `item` sont des rangs
 * (partie envoyée, élément de la liste rendue pour cette partie), `count` un nombre, `reason` un motif fixe, `error` un
 * code d'erreur de Project OS ; `rank`/`of` situent une action retenue.
 */
export interface CodedWarning {
  code: AssistantWarningCode;
  part?: number;
  item?: number;
  count?: number;
  reason?: 'sans-champ' | 'format';
  rank?: number;
  of?: number;
  error?: string;
}

/** Forme codée d'un avertissement qui n'en a pas (C2). */
export const GENERIC_WARNING: CodedWarning = { code: 'generique' };

const whole = (v: number | undefined): number => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : 0);
/** Un code d'erreur de Project OS (`FORBIDDEN`, `VALIDATION`…) ; toute autre valeur est remplacée, jamais recopiée. */
const errorCode = (v: string | undefined): string => (typeof v === 'string' && /^[A-Z][A-Z_]{0,39}$/.test(v) ? v : 'ERREUR');
const NOT_KEPT_TITLE = 'titre montré à l’envoi seulement, non conservé.';

/**
 * Texte d'un avertissement codé, gardé dans la trace : phrase fixe choisie par le code, rangs et nombres seulement.
 * `parts` : nombre de parties envoyées (la partie n'est citée qu'au-delà d'une).
 */
export function codedWarningText(w: CodedWarning, parts = 1): string {
  const of = whole(parts) > 1 && whole(w.part) > 0 ? ` de la partie ${whole(w.part)}` : '';
  const element = `Élément ${whole(w.item)}${of}`;
  switch (w.code) {
    case 'citation-retiree':
      return `${element} : citation non retrouvée mot pour mot dans la partie envoyée, retirée ; vérifiez la justification avant de valider ; titre et citation montrés à l’envoi seulement, non conservés.`;
    case 'citation-absente':
      return `${element} : citation absente ; vérifiez la justification avant de valider ; ${NOT_KEPT_TITLE}`;
    case 'echeance-non-reprise':
      return `${element} : échéance non reprise (${w.reason === 'sans-champ' ? 'le type ne déclare pas de champ d’échéance' : 'date AAAA-MM-JJ attendue'}) ; titre et valeur montrés à l’envoi seulement, non conservés.`;
    case 'responsable-non-repris':
      return `${element} : responsable non repris (le type ne déclare pas de champ de responsable) ; titre et valeur montrés à l’envoi seulement, non conservés.`;
    case 'element-sans-titre':
      return `${element} ignoré : aucun titre.`;
    case 'date-retenue':
      return `${element} : date remplacée dans le texte, échéance proposée par l’assistant à vérifier ; titre et dates montrés à l’envoi seulement, non conservés.`;
    case 'nature-sans-type':
      return `${element} non repris : la méthode du projet ne déclare pas de type pour sa nature ; titre montré à l’envoi seulement, non conservé.`;
    case 'plafond-propositions':
      return w.item ? `${element} ignoré : ${ASSISTANT_MAX_PROPOSALS} propositions au plus par envoi.` : `Une action${of} ignorée : ${ASSISTANT_MAX_PROPOSALS} propositions au plus par envoi ; ${NOT_KEPT_TITLE}`;
    case 'doublons':
      return whole(w.count) > 1 ? `${whole(w.count)} actions en double entre les parties du texte : non reprises.` : '1 action en double entre les parties du texte : non reprise.';
    case 'parties':
      return `Texte envoyé en ${whole(w.count)} parties (20 000 caractères au plus chacune).`;
    case 'etiquette-inconnue':
      return `Une proposition${of} n’a pas été créée : la réponse y cite une étiquette que ce poste n’a pas posée ; titre et étiquette montrés à l’envoi seulement, non conservés.`;
    case 'valeurs-non-reprises':
    case 'refus': {
      const rank = `Action ${whole(w.rank)} sur ${whole(w.of)} ${whole(w.of) > 1 ? 'retenues' : 'retenue'} de la réponse`;
      const what = w.code === 'refus' ? 'proposition refusée' : 'valeurs non reprises';
      return `${rank} : ${what} (${errorCode(w.error)}) ; titre et détail montrés à l’envoi seulement, non conservés.`;
    }
    default:
      return 'Avertissement de lecture de la réponse : détail montré à l’envoi seulement, non conservé.';
  }
}

/**
 * Avertissements gardés dans la trace : un par avertissement de la lecture, dans le même ordre, tirés des seules formes
 * codées (jamais du texte : un avertissement sans forme codée reçoit le code générique, C2).
 */
export function keptWarningTexts(parsed: Pick<ParsedActions, 'warnings' | 'coded'>, parts = 1): string[] {
  return parsed.warnings.map((_, i) => codedWarningText(parsed.coded?.[i] ?? GENERIC_WARNING, parts));
}

/**
 * Formes codées complétées jusqu'au nombre d'avertissements par `fallback` : avertissements ajoutés en fin de liste
 * par un traitement qui ne connaît pas les codes (étiquettes inconnues d'IA-ANON, `withoutUnknownLabels`).
 */
export function padWarningCodes<P extends Pick<ParsedActions, 'warnings' | 'coded'>>(parsed: P | null, fallback: CodedWarning): P | null {
  if (!parsed) return parsed;
  const coded = parsed.coded ?? [];
  return { ...parsed, coded: parsed.warnings.map((_, i) => coded[i] ?? fallback) };
}
/** Nombre maximal de propositions tirées d'une réponse. */
export const ASSISTANT_MAX_PROPOSALS = 50;

/* ------------------------------------------- Propositions typées point par point (mandat D-288, r4-propositions) */

/**
 * Natures des propositions rendues par l'assistant (RD-3b) : action, décision, réserve, question. Chacune devient une
 * proposition d'un type de la méthode (`natureTypes`) ; rien n'est créé au registre sans le geste d'une personne.
 */
export const ASSISTANT_NATURES = ['action', 'decision', 'reserve', 'question'] as const;
export type AssistantNature = (typeof ASSISTANT_NATURES)[number];
export const ASSISTANT_NATURE_LABELS: Record<AssistantNature, string> = { action: 'Action', decision: 'Décision', reserve: 'Réserve', question: 'Question' };
const NATURE_WORDS: Record<AssistantNature, string> = { action: 'action', decision: 'décision', reserve: 'réserve', question: 'question' };

/**
 * Raison d'une proposition « à confirmer » (RD-3d) : négation, hypothèse ou date remplacée relevées **localement** dans le
 * texte ; question restée ouverte ; ou signalée par l'assistant lui-même (il peut ajouter de la prudence, jamais en retirer).
 */
export const CONFIRM_REASONS = ['negation', 'non-tranche', 'hypothese', 'date-remplacee', 'question', 'citation', 'assistant'] as const;
export type ConfirmReason = (typeof CONFIRM_REASONS)[number];
export const CONFIRM_REASON_LABELS: Record<ConfirmReason, string> = {
  negation: 'négation',
  'non-tranche': 'non tranché',
  hypothese: 'hypothèse',
  'date-remplacee': 'date remplacée',
  question: 'question ouverte',
  citation: 'citation non vérifiée',
  assistant: 'signalé par l’assistant',
};

/** Minuscules, espaces réduits, apostrophes unifiées. */
const normalize = (t: string): string => t.toLowerCase().replace(/[’']/g, '’').replace(/\s+/g, ' ').trim();

const L = '(?<!\\p{L})';
const R = '(?!\\p{L})';
const DECIDED = '(?:(?:validé|décidé|retenu|arrêté|confirmé|acté|accepté|tranché|approuvé|arbitré)e?s?|prise?s?)';
const NEGATION = [
  new RegExp(`${L}(?:non|pas|jamais|plus)\\s+(?:encore\\s+|du\\s+tout\\s+)?(?:été\\s+)?${DECIDED}${R}`, 'iu'),
  new RegExp(`${L}rien\\s+n[’'](?:est|a\\s+été)\\s+(?:encore\\s+)?${DECIDED}${R}`, 'iu'),
  new RegExp(`${L}(?:aucune|pas\\s+de)\\s+décision${R}`, 'iu'),
];
const HYPOTHESIS = new RegExp(
  `${L}(?:si|s[’']ils?|sous\\s+réserve|à\\s+condition|au\\s+cas\\s+où|en\\s+cas\\s+d[e’']|éventuellement|peut-être|selon\\s+que|à\\s+supposer|sauf)${R}`,
  'iu',
);
const DAY = '(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)';
const MONTH = '(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)';
const DATE_TOKEN = new RegExp(`${L}(?:${DAY}(?:\\s+\\d{1,2}(?:\\s+${MONTH})?)?|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?|\\d{1,2}(?:er)?\\s+${MONTH})${R}`, 'giu');
const PENDING = new RegExp(`${L}(?:en\\s+suspens|à\\s+(?:valider|confirmer|trancher|décider|arbitrer|revoir)|reste\\s+à\\s+(?:valider|confirmer|trancher|décider|arbitrer))${R}`, 'iu');
const POSTPONED = new RegExp(`${L}(?:reportée?s?|décalée?s?|repoussée?s?|ajournée?s?)\\s+(?:au|à|à\\s+la|jusqu[’']au)${R}`, 'iu');
const REPLACED = new RegExp(`${L}(?:finalement|plutôt|au\\s+lieu\\s+d[eu’']|remplacée?s?|reportée?s?|décalée?s?|repoussée?s?|avancée?s?|en\\s+fait|non\\s+plus)${R}`, 'iu');

/** Dates citées dans le texte, dans l'ordre. */
const dateMentions = (text: string): string[] => [...text.matchAll(DATE_TOKEN)].map((m) => m[0]);

const NON = new RegExp(`${L}non${R}`, 'iu');
/** « Mardi ? Non, jeudi » : un « non » entre deux dates citées remplace la première. */
function refusedBetweenDates(text: string): boolean {
  const at = [...text.matchAll(DATE_TOKEN)].map((m) => ({ start: m.index, end: m.index + m[0].length }));
  return at.slice(1).some((d, i) => NON.test(text.slice(at[i]!.end, d.start)));
}

/**
 * Ce qui n'a pas été décidé (RD-3d, règle locale, pure) : `negation` (« lundi non validé »), `non-tranche` (« en suspens »,
 * « reste à valider », « à revoir »), `hypothese` (« si le budget suit », « sauf avis contraire »), `date-remplacee` (deux dates
 * au moins et un mot de remplacement ou un « non » entre elles : « mardi, finalement jeudi », « Mardi ? Non, jeudi » ; ou un
 * report vers une date : « reporté à jeudi »), sinon `null`. Négation : aussi « pas prise », « pas encore arbitré ».
 * Règle prudente : un faux « à confirmer » se corrige d'un geste ; une décision ferme à tort ne doit pas passer. Qualité réelle
 * sur des comptes rendus français à qualifier (Q12).
 */
export function undecidedReason(text: string): 'negation' | 'non-tranche' | 'hypothese' | 'date-remplacee' | null {
  if (NEGATION.some((re) => re.test(text))) return 'negation';
  if (PENDING.test(text)) return 'non-tranche';
  if (HYPOTHESIS.test(text)) return 'hypothese';
  const dates = dateMentions(text).length;
  if ((dates >= 2 && (REPLACED.test(text) || refusedBetweenDates(text))) || (dates >= 1 && POSTPONED.test(text))) return 'date-remplacee';
  return null;
}

/** Date remplacée : la dernière date citée (« mardi, finalement jeudi » → « jeudi »), `null` sans remplacement. */
export function replacedDateKept(text: string): string | null {
  if (undecidedReason(text) !== 'date-remplacee') return null;
  return dateMentions(text).at(-1) ?? null;
}

/** Type de la méthode pour chaque nature (`null` : aucune, la proposition n'est pas créée). */
export type NatureTypes = Record<AssistantNature, ObjectTypeDef | null> & {
  /** Méthode de ces types : elle dit où chacun range son échéance (une carte de Tableau libre n'a pas de rôle « échéance »). */
  method: MethodDefinition;
};

/**
 * Types de la méthode par nature : action et question → type choisi pour les actions (`actionTypeKey`) ; décision → premier
 * type au trait `decision` ; réserve → type déclaré dans le rôle « Réserves » de « Recette et qualité » (aucun nom codé ici).
 * Une question devient une action « à confirmer » (y répondre) : choix de la session, réversible.
 */
export function natureTypes(def: MethodDefinition, actionTypeKey: string): NatureTypes {
  const action = def.objectTypes.find((t) => t.key === actionTypeKey) ?? null;
  const reserveKey = resolveQualityConfig(def).config?.reserves?.typeKey;
  return {
    method: def,
    action,
    decision: def.objectTypes.find((t) => t.traits.includes('decision')) ?? null,
    reserve: (reserveKey ? def.objectTypes.find((t) => t.key === reserveKey && !t.traits.includes('meeting')) : undefined) ?? null,
    question: action,
  };
}

export const MEETING_ACTIONS_SYSTEM = [
  'Tu aides à préparer le suivi d’une réunion. À partir du compte rendu fourni, relève, point d’ordre du jour par point, les propositions de quatre natures :',
  'action (tâche à mener), decision (choix arrêté), reserve (réserve ou point bloquant émis), question (question restée ouverte).',
  'Réponds uniquement par un objet JSON de la forme :',
  '{"points":[{"point":"intitulé du point tel qu’il figure dans le texte, ou null","propositions":[{"nature":"action|decision|reserve|question","title":"…","assignee":"… ou null","due":"AAAA-MM-JJ ou null","excerpt":"passage exact du texte qui la justifie","a_confirmer":false}]}]}',
  'Mets "a_confirmer": true pour tout ce qui n’a pas été arrêté : une négation (« non validé »), une hypothèse (« si le budget suit »), une date remplacée (« mardi, finalement jeudi » : retiens la dernière date).',
  'Une date relative (« vendredi », « dans quinze jours ») se compte à partir de la date donnée avant le compte rendu.',
  'N’invente ni responsable ni échéance absents du texte : mets null. Si rien n’apparaît, réponds {"points":[]}.',
].join('\n');

/** `reference` : ligne de date placée avant le texte (`meetingReference`) ; hors du texte, elle ne déplace aucune citation. */
export function meetingActionsRequest(text: string, maxTokens: number, reference?: string): AssistantRequest {
  return { system: MEETING_ACTIONS_SYSTEM, messages: [{ role: 'user', content: `${reference ? `${reference}\n\n` : ''}Compte rendu :\n\n${text}` }], maxTokens };
}

/**
 * Date qui accompagne le compte rendu, pour que « vendredi » devienne une date juste : celle de la réunion choisie si l'accord de la
 * connexion la nomme (`covered`), sinon celle du jour. `sent` : ce que l'aperçu en dit.
 */
export function meetingReference(o: { today: string; meetingDate: string | null; covered: boolean }): { line: string; sent: string[] } {
  if (o.meetingDate && o.covered) return { line: `Date de la réunion : ${o.meetingDate}`, sent: [`la date de la réunion choisie : ${o.meetingDate}`] };
  return {
    line: `Date du jour : ${o.today}`,
    sent: [
      `la date du jour : ${o.today}`,
      ...(o.meetingDate ? ['La date de la réunion ne part pas : l’accord de cette connexion ne la nomme pas. Renouvelez-le dans « Services d’IA » pour la joindre.'] : []),
    ],
  };
}

export interface ProposedAction {
  title: string;
  fields: FieldValues;
  excerpt: string | null;
  /** Position UTF-16 dans la partie réellement envoyée, calculée localement, jamais crue sur parole. */
  citation?: { part: number; start: number; end: number };
  /**
   * Champs de r4-propositions, toujours remplis par `parseMeetingActions` ; facultatifs pour les lectures construites ailleurs
   * (absents : action ferme, sans point, du type de l'extraction).
   * Nature rendue par l'assistant (ancien format `actions` : `action`).
   */
  nature?: AssistantNature;
  /** Type de la méthode visé par la proposition. */
  typeKey?: string;
  /** Intitulé du point tel que rendu par l'assistant (à ranger localement, `pointOf`), `null` s'il n'en donne pas. */
  point?: string | null;
  /** « À confirmer » et sa raison, `null` si ferme. */
  confirm?: ConfirmReason | null;
  /** Date remplacée : la date retenue, relevée localement dans le texte (« jeudi »), jamais crue de l'assistant. */
  keptDate?: string | null;
}

export interface ParsedActions {
  actions: ProposedAction[];
  /** Éléments de la réponse ignorés ou valeurs non retenues, avec la raison (texte rendu au seul appelant). */
  warnings: string[];
  /**
   * Forme codée de chaque avertissement, au même rang que `warnings` (AP-FIN-C) : seule forme gardée dans la trace.
   * Absente ou plus courte : le reste reçoit le code générique (`keptWarningTexts`).
   */
  coded?: CodedWarning[];
}

/** Premier objet JSON de la réponse (bloc ```json toléré), `null` s'il n'y en a pas. */
export function extractJsonObject(text: string): unknown {
  const fenced = passagesBetween(text, '```', '```')[0]?.slice(3, -3);
  const candidates = [fenced, text];
  for (const c of candidates) {
    if (!c) continue;
    const start = c.indexOf('{');
    const end = c.lastIndexOf('}');
    if (start < 0 || end <= start) continue;
    try {
      return JSON.parse(c.slice(start, end + 1)) as unknown;
    } catch {
      /* suivant */
    }
  }
  return null;
}

const str = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isNullableString = (v: unknown) => v === undefined || v === null || typeof v === 'string';
const POINT_KEYS = new Set(['point', 'propositions']);
const PROPOSAL_KEYS = new Set(['nature', 'title', 'assignee', 'due', 'excerpt', 'a_confirmer']);

interface RawProposal {
  entry: Record<string, unknown>;
  nature: AssistantNature;
  point: string | null;
  flagged: boolean;
}

/**
 * Lecture stricte du format par points : toute entorse (clé inconnue, nature hors liste, point non textuel, `a_confirmer` non
 * booléen, élément qui n'est pas un objet) rend `null` — la réponse entière est refusée, rien n'est lu (relecture : une
 * réponse hors format ne s'interprète pas à moitié).
 */
function rawFromPoints(points: unknown): RawProposal[] | null {
  if (!Array.isArray(points)) return null;
  const out: RawProposal[] = [];
  for (const p of points) {
    if (!isRecord(p) || Object.keys(p).some((k) => !POINT_KEYS.has(k)) || !Array.isArray(p.propositions) || !isNullableString(p.point)) return null;
    const point = str(p.point, 500)?.replace(/\s+/g, ' ') ?? null;
    for (const e of p.propositions) {
      if (!isRecord(e) || Object.keys(e).some((k) => !PROPOSAL_KEYS.has(k))) return null;
      if (!(ASSISTANT_NATURES as readonly unknown[]).includes(e.nature)) return null;
      if (e.a_confirmer !== undefined && typeof e.a_confirmer !== 'boolean') return null;
      if (!isNullableString(e.title) || !isNullableString(e.assignee) || !isNullableString(e.due) || !isNullableString(e.excerpt)) return null;
      out.push({ entry: e, nature: e.nature as AssistantNature, point, flagged: e.a_confirmer === true });
    }
  }
  return out;
}

/**
 * Propositions tirées de la réponse : format par points (`{"points":[…]}`, RD-3b), ou ancien format `{"actions":[…]}` (toutes
 * des actions, sans point). Pour chaque élément : type de la méthode selon sa nature (`types`, ou un seul type pour toutes les
 * natures) ; échéance (champ date que désigne `work-due.ts`) et responsable (rôle `assignee`, champ texte ou personne) seulement si ce type
 * les déclare et si la valeur est valide ; « à confirmer » par les règles locales (`undecidedReason`, sur la citation et le
 * titre), par la nature question ou par l'assistant. `null` si la réponse n'est pas exploitable (rien n'est lu).
 */
export function parseMeetingActions(text: string, types: ObjectTypeDef | NatureTypes, source?: { text: string; part: number }): ParsedActions | null {
  const json = extractJsonObject(text);
  if (!isRecord(json)) return null;
  let raw: RawProposal[] | null;
  const pointsFormat = 'points' in json;
  if (pointsFormat) {
    if (Object.keys(json).length !== 1) return null;
    raw = rawFromPoints(json.points);
  } else if (Array.isArray(json.actions)) {
    raw = json.actions.map((e) => ({ entry: isRecord(e) ? e : {}, nature: 'action' as const, point: null, flagged: false }));
  } else raw = null;
  if (!raw) return null;
  const typeFor = (n: AssistantNature): ObjectTypeDef | null => ('fields' in types ? (types as ObjectTypeDef) : (types as NatureTypes)[n]);
  const warnings: string[] = [];
  const coded: CodedWarning[] = [];
  /** Texte (réponse de l'appel) et forme codée (trace), toujours ensemble. */
  const warn = (text: string, form: CodedWarning) => {
    warnings.push(text);
    coded.push(form);
  };
  const part = source?.part;
  const actions: ProposedAction[] = [];
  raw.forEach(({ entry: e, nature, point, flagged }, i) => {
    const title = str(e.title, 500);
    if (!title) {
      warn(`Élément ${i + 1} ignoré : aucun titre.`, { code: 'element-sans-titre', part, item: i + 1 });
      return;
    }
    const type = typeFor(nature);
    if (!type) {
      warn(`« ${title} » : ${NATURE_WORDS[nature]} non reprise : la méthode du projet ne déclare pas de type de ${NATURE_WORDS[nature]}.`, { code: 'nature-sans-type', part, item: i + 1 });
      return;
    }
    if (actions.length >= ASSISTANT_MAX_PROPOSALS) {
      warn(`Élément ${i + 1} ignoré : ${ASSISTANT_MAX_PROPOSALS} propositions au plus par envoi.`, { code: 'plafond-propositions', part, item: i + 1 });
      return;
    }
    const dueKey = 'fields' in types ? type.roles?.due : dueKeyOf(types.method, type.key);
    const dueField = dueKey ? type.fields.find((f) => f.key === dueKey && f.type === 'date') : undefined;
    const assigneeField = type.roles?.assignee ? type.fields.find((f) => f.key === type.roles!.assignee && (f.type === 'text' || f.type === 'person')) : undefined;
    const fields: FieldValues = {};
    const due = str(e.due, 10);
    if (due) {
      if (!dueField) warn(`« ${title} » : échéance « ${due} » non reprise (le type ne déclare pas de champ d’échéance).`, { code: 'echeance-non-reprise', part, item: i + 1, reason: 'sans-champ' });
      else if (!isIsoDate(due)) warn(`« ${title} » : échéance « ${due} » non reprise (date AAAA-MM-JJ attendue).`, { code: 'echeance-non-reprise', part, item: i + 1, reason: 'format' });
      else fields[dueField.key] = due;
    }
    const assignee = str(e.assignee, 200);
    if (assignee && assignee.toLowerCase() !== 'null') {
      if (!assigneeField) warn(`« ${title} » : responsable « ${assignee} » non repris (le type ne déclare pas de champ de responsable).`, { code: 'responsable-non-repris', part, item: i + 1, reason: 'sans-champ' });
      else fields[assigneeField.key] = assignee;
    }
    let excerpt = str(e.excerpt, 2000);
    const claimed = excerpt;
    let citation: ProposedAction['citation'];
    if (source) {
      const found = excerpt ? findQuote(source.text, excerpt) : null;
      if (!found) {
        warn(`« ${title} » : citation ${excerpt ? 'non retrouvée mot pour mot dans la partie envoyée, retirée' : 'absente'} ; vérifiez la justification avant de valider.`, { code: excerpt ? 'citation-retiree' : 'citation-absente', part, item: i + 1 });
        excerpt = null;
      } else {
        excerpt = found.quote;
        citation = { part: source.part, start: found.start, end: found.start + found.quote.length };
      }
    }
    // Règles locales sur les lignes entières du texte envoyé qui portent la citation (une citation tronquée par l'assistant ne
    // masque pas « non validée » plus loin sur la ligne), sur la citation annoncée et sur le titre ; l'assistant ne retire jamais
    // un « à confirmer ». Format par points : une décision ou une réserve sans citation vérifiée est « à confirmer ».
    const lines = citation && source ? linesAround(source.text, citation.start, citation.end) : '';
    const local = undecidedReason(`${lines}\n${claimed ?? ''}\n${title}`);
    const unverified = pointsFormat && !!source && !citation && (nature === 'decision' || nature === 'reserve');
    const confirm: ConfirmReason | null = local ?? (nature === 'question' ? 'question' : unverified ? 'citation' : flagged ? 'assistant' : null);
    // Date remplacée : la date retenue est relevée dans le texte (ligne de la citation, sinon citation annoncée, sinon titre) ;
    // une échéance rendue par l'assistant n'est pas vérifiable contre elle : elle est signalée, à revoir avant d'accepter.
    const keptDate = confirm === 'date-remplacee' ? (replacedDateKept(lines) ?? replacedDateKept(claimed ?? '') ?? replacedDateKept(title)) : null;
    if (keptDate && due && Object.values(fields).includes(due) && due !== keptDate) {
      warn(`« ${title} » : date remplacée dans le texte, date retenue « ${keptDate} » ; échéance « ${due} » proposée par l’assistant, à vérifier avant d’accepter.`, { code: 'date-retenue', part, item: i + 1 });
    }
    // Ancien format : aucune nature, aucun point, type de l'extraction (champs absents, lus par défaut) ; « à confirmer » s'il y a lieu.
    const extra = keptDate ? { keptDate } : {};
    const typed = pointsFormat ? { nature, typeKey: type.key, point, confirm, ...extra } : confirm ? { confirm, ...extra } : {};
    actions.push({ title, fields, excerpt, ...(citation ? { citation } : {}), ...typed });
  });
  return { actions, warnings, coded };
}

/**
 * Passage cité, tel qu'il est écrit dans le texte. Seuls les blancs peuvent différer (D-1572) : un texte repris d'un PDF ou d'un courriel
 * coupe ses lignes au milieu d'une phrase, que l'assistant recopie d'un trait.
 */
function findQuote(text: string, quote: string): { start: number; quote: string } | null {
  const exact = text.indexOf(quote);
  if (exact >= 0) return { start: exact, quote };
  const words = quote.split(/\s+/u).filter(Boolean);
  if (words.length < 2) return null;
  const m = new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'u').exec(text);
  return m ? { start: m.index, quote: m[0] } : null;
}

/** Lignes entières du texte qui contiennent `start..end`. */
function linesAround(text: string, start: number, end: number): string {
  const from = text.lastIndexOf('\n', start - 1) + 1;
  const to = text.indexOf('\n', end);
  return text.slice(from, to < 0 ? text.length : to);
}

/** Intitulé sans numérotation ni préfixe « Point n » (« 2. Budget », « Point 3 : Formation » → « budget », « formation »). */
const bareTitle = (t: string): string => normalize(t.replace(/^\s*(?:point\s+)?\d+\s*[.):\-–—]?\s*/iu, '').replace(/^[«"“\s]+|[»"”\s]+$/gu, ''));

/**
 * Point d'origine d'une proposition (règle locale, pure ; aucun intitulé de l'ordre du jour n'est envoyé à l'assistant) :
 * l'intitulé rendu par l'assistant s'il désigne un point de la réunion (numérotation et casse ignorées) ; sinon le dernier point
 * dont l'intitulé ouvre une ligne du texte envoyé avant la citation ; sinon `null` (hors ordre du jour).
 */
export function pointOf(label: string | null, agenda: readonly string[], sourceText: string, citationStart: number): string | null {
  if (label) {
    const wanted = bareTitle(label);
    const hit = agenda.find((t) => bareTitle(t) === wanted);
    if (hit) return hit;
  }
  if (citationStart < 0) return null;
  let best: { title: string; at: number } | null = null;
  const before = sourceText.slice(0, citationStart);
  let offset = 0;
  for (const line of before.split('\n')) {
    const wanted = bareTitle(line);
    const hit = wanted ? agenda.find((t) => bareTitle(t) === wanted) : undefined;
    if (hit && (!best || offset >= best.at)) best = { title: hit, at: offset };
    offset += line.length + 1;
  }
  return best?.title ?? null;
}

/**
 * Ligne de provenance gardée en tête de l'extrait source de la proposition, écrite par Project OS seul (jamais par
 * l'assistant) : « Point « Budget » · Décision · à confirmer (négation) », « Hors ordre du jour · Question · … ». `null` pour
 * une action ferme sans point (extrait inchangé, comme avant la tranche).
 */
export function assistantHeader(h: {
  nature?: AssistantNature | undefined;
  point?: string | null | undefined;
  confirm?: ConfirmReason | null | undefined;
  keptDate?: string | null | undefined;
}): string | null {
  const nature = h.nature ?? 'action';
  if (nature === 'action' && !h.point && !h.confirm) return null;
  const where = h.point ? `Point « ${h.point.replace(/\s+/g, ' ').trim()} »` : 'Hors ordre du jour';
  const kept = h.confirm === 'date-remplacee' && h.keptDate ? ` · date retenue « ${h.keptDate} »` : '';
  return `${where} · ${ASSISTANT_NATURE_LABELS[nature]}${h.confirm ? ` · à confirmer (${CONFIRM_REASON_LABELS[h.confirm]})` : ''}${kept}`;
}

const HEADER = new RegExp(
  `^(?:Point « (.+) »|Hors ordre du jour) · (${Object.values(ASSISTANT_NATURE_LABELS).join('|')})(?: · à confirmer \\((${Object.values(CONFIRM_REASON_LABELS).join('|')})\\))?(?: · date retenue « ([^«»\\n]{1,40}) »)?$`,
  'u',
);

/**
 * Provenance relue d'une proposition d'assistant (source `ai` seulement : une note de réunion qui l'imite n'est pas lue). Garantie
 * limitée : `proposals.create` accepte une source libre, un appel direct de l'interface avec la source `ai` serait relu ;
 * l'assistant lui-même ne peut pas forger la ligne (point tiré de l'ordre du jour local, extrait après le premier saut de ligne).
 */
export function readAssistantHeader(
  p: Pick<Proposal, 'sourceKind' | 'sourceExcerpt'>,
): { nature: AssistantNature; point: string | null; confirm: ConfirmReason | null; keptDate: string | null; rest: string } | null {
  if (p.sourceKind !== 'ai' || !p.sourceExcerpt) return null;
  const nl = p.sourceExcerpt.indexOf('\n');
  const first = nl < 0 ? p.sourceExcerpt : p.sourceExcerpt.slice(0, nl);
  const m = HEADER.exec(first);
  if (!m) return null;
  const nature = (Object.keys(ASSISTANT_NATURE_LABELS) as AssistantNature[]).find((k) => ASSISTANT_NATURE_LABELS[k] === m[2])!;
  const confirm = m[3] ? (Object.keys(CONFIRM_REASON_LABELS) as ConfirmReason[]).find((k) => CONFIRM_REASON_LABELS[k] === m[3])! : null;
  return { nature, point: m[1] ?? null, confirm, keptDate: confirm === 'date-remplacee' ? (m[4] ?? null) : null, rest: nl < 0 ? '' : p.sourceExcerpt.slice(nl + 1) };
}
