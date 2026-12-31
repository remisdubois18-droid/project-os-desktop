/**
 * Génération du brouillon de compte rendu (UC-32, sans IA) : une section par entrée du type de
 * réunion, contenu déterministe tiré des données saisies. Le compte rendu distingue les faits
 * (notes), ce qui a été validé par un humain, ce qui reste proposé et les points incertains.
 * Le brouillon reste corrigeable avant publication.
 */
import type { AgendaPoint, MeetingTypeConfig, MinutesSection, MinutesSectionConfig, Participant } from '../contracts/api/meetings';
import type { Item, Proposal } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { formatDateFr, isIsoDate } from '../domain/dates';
import { displayValue } from '../domain/fields';
import { findState, findType, findWorkflow, roleField, roleValue } from '../domain/method-model';
import { readableNote } from './note-text';
import { agendaMinutesLine } from './agenda-plan';
import { CONFIRM_REASON_LABELS, ASSISTANT_NATURE_LABELS, readAssistantHeader } from '../providers/assistants';
import {
  AI_SUMMARY_SECTION_KEY,
  AI_SUMMARY_SECTION_TITLE,
  classifySpoken,
  SPOKEN_SECTION_KEY,
  SPOKEN_SECTION_TITLE,
  SPOKEN_UNCLASSIFIED_TITLE,
  spokenTooLong,
  type ClassifiedSpoken,
  type MinutesMode,
  type SpokenSource,
} from './spoken';

export const EMPTY_SECTION = 'Aucun élément.';

/**
 * Audit du 21/12/2026 (NOV-07) : texte montré dans la zone de saisie d'une section du brouillon. Une section sans contenu
 * (« Aucun élément. » gardé tel quel dans le brouillon et les versions publiées, format inchangé) s'affiche vide, avec un
 * exemple grisé : la personne écrit directement, sans effacer de texte.
 */
export function editableBody(kind: MinutesSection['kind'], body: string): string {
  return kind !== 'free' && body === EMPTY_SECTION ? '' : body;
}

/**
 * Inverse de `editableBody` : une section (hors section libre) laissée vide reste « Aucun élément. », comme à la génération.
 * Seule une zone tout à fait vide est concernée : une espace ou un retour à la ligne tapé en premier est gardé.
 */
export function storedBody(kind: MinutesSection['kind'], typed: string): string {
  return kind !== 'free' && typed === '' ? EMPTY_SECTION : typed;
}

/** Exemple grisé d'une section vide, selon sa nature (NOV-07). */
export const SECTION_PLACEHOLDERS: Record<MinutesSection['kind'], string> = {
  participants: 'Aucun participant noté. Exemple : « Marie Martin (présente), Paul Durand (excusé) ».',
  agenda: 'Aucun point à l’ordre du jour.',
  facts: 'Aucune note. Écrivez ici ce qui a été dit, point par point.',
  validated: 'Aucune décision ni action validée.',
  pending: 'Aucune proposition en attente.',
  rejected: 'Aucune proposition rejetée.',
  uncertain: 'Aucun point incertain.',
  free: 'Texte libre (facultatif).',
  items: 'Aucun élément.',
};
/** Section réservée des sondages (chantier SONDAGES-REUNIONS, accord SR-D1) : elle n'existe que par le geste « Ajouter la synthèse au compte rendu ». */
export const SURVEYS_SECTION_KEY = '_sondages';
export const SURVEYS_SECTION_TITLE = 'Sondages';

export interface MinutesInput {
  method: MethodDefinition;
  meetingType: MeetingTypeConfig;
  meeting: Item;
  agenda: AgendaPoint[];
  participants: Participant[];
  /** Participants notés en texte dans la fiche, la liste étant vide (voir `notedParticipants`) : repris sans leur inventer de présence. */
  notedParticipants?: string | undefined;
  generalNotes: string;
  /** Propositions dont la source est la réunion, ou rattachées à elle par un assistant (source `ai`). */
  proposals: Proposal[];
  /** Objets créés par acceptation (par identifiant). */
  resultItems: Map<string, Item>;
  /** Pour chaque section `items` (par clé de section) : objets du projet reliés à la réunion, déjà lus. */
  sectionItems?: Map<string, Item[]> | undefined;
  /** Mode effectif du compte rendu (C1) ; absent : « notes », comme avant. */
  mode?: MinutesMode | undefined;
  /** Texte parlé retenu (mode « transcription » seulement) ; absent : aucun texte parlé. */
  spoken?: SpokenSource | undefined;
  /**
   * Mandat D-288, ti-invitation (TI-5) : vrai pour une séance tenue dans l'outil d'un tiers (modalité « À distance »). Sans texte
   * parlé repris, le compte rendu porte alors la mention « séance sans source orale ». Absent : comme avant.
   */
  withoutSpokenSource?: boolean | undefined;
  /**
   * Mandat D-288, suites-cr (D-310 Q7) : éléments de l'ordre du jour passés à un état « terminé » pendant la réunion (après
   * leur inscription, la réunion n'étant pas encore close). Le brouillon **propose** une ligne sous le point. Absent : aucune.
   */
  lifts?: AgendaLift[] | undefined;
  /**
   * Mandat D-288, suites-cr (D-310 Q8) : texte des sections « éléments » relevé à la publication de la version 1 (par clé de
   * section). Présent, il remplace la lecture de l'état actuel : une correction garde l'état du jour de la réunion.
   */
  dayItems?: Map<string, string> | undefined;
  /**
   * Décisions déjà inscrites, reliées à la réunion par « décision prise en réunion » (`decided_in`) sans venir d'une proposition de la
   * réunion (constat FUN-N20, D-422 : « Enregistrer la décision prise en séance » depuis un point de l'ordre du jour). Reprises dans
   * la section « validé », après les propositions acceptées. Absent : aucune.
   */
  decidedHere?: Item[] | undefined;
}

/** Mandat D-288, suites-cr (D-310 Q7) : élément inscrit à l'ordre du jour et passé à un état « terminé » pendant la réunion. */
export interface AgendaLift {
  agendaId: string;
  itemId: string;
  ref: string;
  typeLabel: string;
  title: string;
  /** État atteint (clé et libellé de la méthode). */
  state: string;
  stateLabel: string;
  /** Jour du changement d'état, date locale `AAAA-MM-JJ`. */
  on: string;
}

/** « Réserve RS-1 « Test hors ligne » levée le 11/12/2026 » : ligne proposée par le brouillon (modifiable, supprimable). */
export function liftLine(l: AgendaLift): string {
  return `${l.typeLabel} ${l.ref} « ${l.title} » ${l.stateLabel.toLocaleLowerCase('fr')} le ${isIsoDate(l.on) ? formatDateFr(l.on) : l.on}`;
}

/** Section réservée des notes de la réunion quand le type de réunion n'a pas de rubrique « Faits et échanges » (V-05). */
export const NOTES_SECTION_KEY = '_notes';
export const NOTES_SECTION_TITLE = 'Notes de la réunion';

/** Section réservée de la mention « séance sans source orale » (TI-5). */
export const NO_SPOKEN_SOURCE_KEY = '_sans_source_orale';
export const NO_SPOKEN_SOURCE_TITLE = 'Source du compte rendu';
export const NO_SPOKEN_SOURCE_MENTION =
  'Séance sans source orale : la réunion s’est tenue dans l’outil d’un tiers et aucun enregistrement ni aucune transcription n’a été repris. Ce compte rendu est établi d’après les notes prises pendant la séance.';

/** Mention des propositions faites par un assistant : jamais la citation technique qui les accompagne. */
const ASSISTANT_MENTION = 'proposée par un assistant';
const byAssistant = (p: Proposal) => p.sourceKind === 'ai';

/**
 * Mandat D-288, r4-propositions (RD-3d) : proposition d'assistant en attente marquée « à confirmer » (négation, hypothèse, date
 * remplacée, question ouverte) : elle va dans la section des points à confirmer quand le type de réunion en a une, jamais
 * parmi les propositions fermes. Acceptée ou écartée par une personne, elle suit le sort commun.
 */
const toConfirm = (p: Proposal) => p.status === 'pending' && !!readAssistantHeader(p)?.confirm;

/** « — à confirmer (négation), point « Budget » » pour une proposition d'assistant à confirmer ; vide sinon. */
function confirmMention(p: Proposal): string {
  const h = readAssistantHeader(p);
  if (!h?.confirm) return '';
  return ` — à confirmer (${CONFIRM_REASON_LABELS[h.confirm]}${h.keptDate ? `, date retenue « ${h.keptDate} »` : ''})${h.point ? `, point « ${h.point} »` : ''}`;
}

/** Libellé entre crochets : celui du type de la méthode, sauf une question (elle vise un type d'action : « Question »). */
const labelOf = (p: Proposal, typeLabel: (key: string) => string): string => (readAssistantHeader(p)?.nature === 'question' ? ASSISTANT_NATURE_LABELS.question : typeLabel(p.targetTypeKey));

/** Classement du texte parlé de l'entrée, ou `null` sans texte parlé. */
export function spokenClassification(input: MinutesInput): ClassifiedSpoken | null {
  if (input.mode !== 'transcription' || !input.spoken) return null;
  return classifySpoken(input.spoken.segments, input.agenda, input.spoken.marks, input.spoken.gaps);
}

const spokenBlock = (text: string) => `Texte parlé :\n${indent(text)}`;

const indent = (text: string) =>
  text
    .trim()
    .split('\n')
    .map((l) => `   ${l}`)
    .join('\n');

/**
 * Faits clés d'un objet selon la méthode (responsable, échéance, date), en texte, pour le compte rendu.
 */
export function keyFactsParts(method: MethodDefinition, typeKey: string, fields: Item['fields']): string[] {
  const type = findType(method, typeKey);
  const parts: string[] = [];
  for (const role of ['assignee', 'due', 'date'] as const) {
    const f = roleField(type, role);
    const v = roleValue(type, role, fields);
    if (!f || v === undefined || v === null || v === '') continue;
    parts.push(`${f.label} : ${f.type === 'date' && isIsoDate(v) ? formatDateFr(v) : displayValue(f, v as string)}`);
  }
  return parts;
}

function keyFacts(method: MethodDefinition, typeKey: string, fields: Item['fields']): string {
  const parts = keyFactsParts(method, typeKey, fields);
  return parts.length ? ` (${parts.join(', ')})` : '';
}

export function participantsBody(participants: Pick<Participant, 'name' | 'role' | 'attendance'>[]): string {
  const groups: [string, Participant['attendance']][] = [
    ['Présents', 'present'],
    ['Excusés', 'excused'],
    ['Absents', 'absent'],
    ['Présence non renseignée', 'unknown'],
  ];
  const lines = groups
    .map(([label, a]) => {
      const names = participants.filter((p) => p.attendance === a).map((p) => (p.role ? `${p.name} (${p.role})` : p.name));
      return names.length ? `${label} : ${names.join(', ')}` : null;
    })
    .filter((l): l is string => l !== null);
  return lines.join('\n');
}

/**
 * Champs choisis par la section (`items.fields`), en « libellé : valeur » dans l'ordre configuré. Un champ inconnu du
 * type, vide ou déjà donné par un rôle (responsable, échéance, date) est ignoré : jamais deux fois la même valeur.
 */
function chosenFacts(method: MethodDefinition, item: Item, keys: string[] | undefined, already: Set<string>): string[] {
  const type = findType(method, item.typeKey);
  const parts: string[] = [];
  for (const key of keys ?? []) {
    const f = type?.fields.find((x) => x.key === key);
    const v = item.fields[key];
    if (!f || already.has(key) || v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)) continue;
    parts.push(`${f.label} : ${displayValue(f, v)}`);
  }
  return parts;
}

/** Ligne d'un objet d'une section `items` : référence, titre, faits clés, champs choisis, état. */
function itemLine(method: MethodDefinition, item: Item, fields?: string[]): string {
  const state = findState(findWorkflow(method, item.typeKey), item.state)?.label ?? item.state;
  const type = findType(method, item.typeKey);
  const byRole = new Set((['assignee', 'due', 'date'] as const).flatMap((r) => (roleField(type, r) ? [roleField(type, r)!.key] : [])));
  const parts = [...keyFactsParts(method, item.typeKey, item.fields), ...chosenFacts(method, item, fields, byRole)];
  return `- ${item.ref} ${item.title}${parts.length ? ` (${parts.join(', ')})` : ''}${state ? ` — état : ${state}` : ''}`;
}

const byRef = (a: Item, b: Item) => a.ref.localeCompare(b.ref, 'fr', { numeric: true });

/**
 * Objets du type visé (et des états retenus, tous si absent), triés par référence. Mandat D-288, suites-cr (D-310 Q8) : après
 * la version 1, le texte relevé ce jour-là (`dayItems`) remplace la lecture de l'état actuel.
 */
function itemsBody(section: MinutesSectionConfig, input: MinutesInput): string {
  const day = input.dayItems?.get(section.key);
  if (day !== undefined) return day;
  return liveItemsBody(section, input);
}

/** Texte d'une section « éléments » d'après l'état actuel des objets liés (sans l'état du jour gardé). */
export function liveItemsBody(section: MinutesSectionConfig, input: MinutesInput): string {
  const opts = section.items;
  if (!opts) return '';
  const states = opts.states?.length ? new Set(opts.states) : null;
  return (input.sectionItems?.get(section.key) ?? [])
    .filter((i) => i.typeKey === opts.typeKey && !i.deletedAt && (!states || (i.state !== null && states.has(i.state))))
    .sort(byRef)
    .map((i) => itemLine(input.method, i, opts.fields))
    .join('\n');
}

/** « - D-1 [Décision] Choix de l'hébergeur — prise en séance (Prise) » : ligne d'une décision enregistrée prise en séance (FUN-N20). */
export function decidedHereLine(method: MethodDefinition, i: Item): string {
  const stateLabel = i.state ? (findState(findWorkflow(method, i.typeKey), i.state)?.label ?? i.state) : null;
  return `- ${i.ref} [${findType(method, i.typeKey)?.label ?? i.typeKey}] ${i.title}${keyFacts(method, i.typeKey, i.fields)} — prise en séance${stateLabel ? ` (${stateLabel})` : ''}`;
}

/** Décision retenue en séance que le registre ne dit pas encore prise (D-869) : le compte rendu donne son statut, sans le changer. */
function registerState(method: MethodDefinition, i: Item | undefined): string {
  if (!i || !findType(method, i.typeKey)?.traits?.includes('decision')) return '';
  const state = findState(findWorkflow(method, i.typeKey), i.state);
  return state && state.category !== 'done' ? ` — statut au registre : ${state.label}` : '';
}

const hasSection = (input: MinutesInput, kind: MinutesSectionConfig['kind']): boolean => input.meetingType.sections.some((x) => x.kind === kind);

/**
 * Titre numéroté d'un point sous les faits. V-05 (vérification de l'audit du 21/12/2026) : un type de réunion sans rubrique « Points
 * incertains » garde ses points incertains à leur place, avec cette mention ; avant, leur note manquait sans avertissement.
 */
const pointHeading = (input: MinutesInput, p: AgendaPoint): string =>
  `${input.agenda.indexOf(p) + 1}. ${p.title}${p.uncertain && !hasSection(input, 'uncertain') ? ' — point incertain' : ''}${p.outcome === 'postponed' ? ' — point reporté' : ''}`;

const generalNotesBlock = (input: MinutesInput) => `Notes générales\n${indent(readableNote(input.generalNotes))}`;

/**
 * Notes, changements d'état et texte parlé, point par point. Une note ou un texte parlé d'un point incertain va dans la rubrique « Points
 * incertains » quand le type de réunion en a une, ici sinon : toujours à un endroit, jamais à deux. `every` : chaque point devient un
 * sous-titre, même sans note (NOV-07) ; `filled` : seulement les points qui ont un contenu.
 */
function sessionBlocks(input: MinutesInput, spoken: ClassifiedSpoken | null, keep: 'every' | 'filled'): string[] {
  const hasUncertain = hasSection(input, 'uncertain');
  return input.agenda.flatMap((p) => {
    const here = !p.uncertain || !hasUncertain;
    const parts: string[] = [];
    if (here && p.notes.trim()) parts.push(indent(readableNote(p.notes)));
    // Mandat D-288, suites-cr (D-310 Q7) : changement d'état d'un élément du point pendant la réunion, dit sous le point
    // (point incertain compris : c'est un fait, pas une note).
    for (const l of input.lifts ?? []) if (l.agendaId === p.id) parts.push(indent(liftLine(l)));
    if (here && spoken?.byPoint.has(p.id)) parts.push(indent(spokenBlock(spoken.byPoint.get(p.id)!)));
    return parts.length > 0 || (keep === 'every' && here) ? [[pointHeading(input, p), ...parts].join('\n')] : [];
  });
}

/**
 * Vrai si une note ou un changement d'état de la réunion manquait au brouillon avant la correction V-05 : point incertain sans rubrique pour lui, ou type de
 * réunion sans rubrique « Faits et échanges ». Sert à l'empreinte : un tel brouillon, préparé avant, est dit à régénérer.
 */
export function noteFormerlyLeftOut(input: MinutesInput): boolean {
  const facts = hasSection(input, 'facts');
  const uncertain = hasSection(input, 'uncertain');
  return (!facts && (!!input.generalNotes.trim() || (input.lifts ?? []).length > 0)) || input.agenda.some((p) => !!p.notes.trim() && (p.uncertain ? !uncertain : !facts));
}

function sectionBody(section: MinutesSectionConfig, input: MinutesInput): string {
  const kind = section.kind;
  const { method, agenda } = input;
  const hasUncertain = hasSection(input, 'uncertain');
  const typeLabel = (key: string) => findType(method, key)?.label ?? key;
  switch (kind) {
    case 'participants':
      return participantsBody(input.participants) || (input.notedParticipants ? `Présence non renseignée : ${input.notedParticipants}` : '');
    case 'agenda':
      return agenda.map(agendaMinutesLine).join('\n');
    case 'facts': {
      const spoken = spokenClassification(input);
      const blocks = sessionBlocks(input, spoken, 'every');
      if (input.generalNotes.trim()) blocks.push(generalNotesBlock(input));
      if (spoken?.unclassified) blocks.push(`${SPOKEN_UNCLASSIFIED_TITLE}\n${indent(spoken.unclassified)}`);
      return blocks.join('\n\n');
    }
    case 'validated':
      return [
        ...input.proposals
          .filter((p) => p.status === 'accepted')
          .map((p) => {
            const item = p.resultItemId ? input.resultItems.get(p.resultItemId) : undefined;
            const title = item?.title ?? p.payload.title;
            const facts = keyFacts(method, p.targetTypeKey, item?.fields ?? p.payload.fields);
            return `- ${item ? `${item.ref} ` : ''}[${typeLabel(p.targetTypeKey)}] ${title}${facts} — validation : ${p.decidedBy ?? '?'}${registerState(method, item)}${byAssistant(p) ? ` — ${ASSISTANT_MENTION}` : ''}`;
          }),
        // FUN-N20 (D-422) : décision inscrite avant la séance et enregistrée « prise en séance ».
        ...[...(input.decidedHere ?? [])].sort(byRef).map((i) => decidedHereLine(method, i)),
      ].join('\n');
    case 'pending':
      return input.proposals
        .filter((p) => p.status === 'pending' && !(hasUncertain && toConfirm(p)))
        .map(
          (p) =>
            `- [${labelOf(p, typeLabel)}] ${p.payload.title}${keyFacts(method, p.targetTypeKey, p.payload.fields)}${confirmMention(p)}${byAssistant(p) ? ` — ${ASSISTANT_MENTION}${toConfirm(p) ? '' : ', à vérifier'}` : p.sourceExcerpt ? `\n  Extrait : « ${p.sourceExcerpt.trim()} »` : ''}`,
        )
        .join('\n');
    case 'rejected':
      return input.proposals
        .filter((p) => p.status === 'rejected')
        .map((p) => `- [${typeLabel(p.targetTypeKey)}] ${p.payload.title}${p.decisionNote ? ` — motif : ${p.decisionNote}` : ''}${byAssistant(p) ? ` — ${ASSISTANT_MENTION}` : ''}`)
        .join('\n');
    case 'uncertain': {
      const spoken = spokenClassification(input);
      const points = agenda
        .filter((p) => p.uncertain)
        .map((p) => `- ${pointHeading(input, p)}${p.notes.trim() ? `\n${indent(readableNote(p.notes))}` : ''}${spoken?.byPoint.has(p.id) ? `\n${indent(spokenBlock(spoken.byPoint.get(p.id)!))}` : ''}`);
      const proposed = input.proposals.filter(toConfirm).map((p) => `- [${labelOf(p, typeLabel)}] ${p.payload.title}${keyFacts(method, p.targetTypeKey, p.payload.fields)}${confirmMention(p)} — ${ASSISTANT_MENTION}`);
      return [...points, ...proposed].join('\n');
    }
    case 'free':
      return '';
    case 'items':
      return itemsBody(section, input);
  }
}

/** Texte parlé à porter par la section réservée quand le type de réunion n'a pas de section « faits ». */
function reservedSpokenBody(input: MinutesInput, spoken: ClassifiedSpoken): string {
  // V-05 : le texte d'un point incertain est déjà dans « Points incertains » quand cette rubrique existe.
  const elsewhere = (p: AgendaPoint) => p.uncertain && hasSection(input, 'uncertain');
  const blocks = input.agenda.filter((p) => spoken.byPoint.has(p.id) && !elsewhere(p)).map((p) => `${pointHeading(input, p)}\n${indent(spokenBlock(spoken.byPoint.get(p.id)!))}`);
  if (spoken.unclassified) blocks.push(`${SPOKEN_UNCLASSIFIED_TITLE}\n${indent(spoken.unclassified)}`);
  return blocks.join('\n\n');
}

export function buildMinutes(input: MinutesInput): MinutesSection[] {
  const spoken = spokenClassification(input);
  const tooLong = spoken ? spokenTooLong(spoken.characters) : null;
  if (tooLong) throw new Error(tooLong);
  const sections: MinutesSection[] = input.meetingType.sections.map((s) => {
    const body = sectionBody(s, input);
    return { key: s.key, kind: s.kind, title: s.title, body: body || (s.kind === 'free' ? '' : EMPTY_SECTION) };
  });
  const factsAt = input.meetingType.sections.findIndex((s) => s.kind === 'facts');
  const reserved: MinutesSection[] = [];
  if (factsAt < 0) {
    // V-05 : type de réunion sans rubrique de faits : les notes écrites ont leur propre rubrique, seulement s'il y en a.
    const blocks = sessionBlocks(input, null, 'filled');
    if (input.generalNotes.trim()) blocks.push(generalNotesBlock(input));
    if (blocks.length) reserved.push({ key: NOTES_SECTION_KEY, kind: 'free', title: NOTES_SECTION_TITLE, body: blocks.join('\n\n') });
  }
  if (spoken && factsAt < 0) {
    const body = reservedSpokenBody(input, spoken);
    if (body) reserved.push({ key: SPOKEN_SECTION_KEY, kind: 'free', title: SPOKEN_SECTION_TITLE, body });
  }
  if (input.withoutSpokenSource && !spoken) reserved.push({ key: NO_SPOKEN_SOURCE_KEY, kind: 'free', title: NO_SPOKEN_SOURCE_TITLE, body: NO_SPOKEN_SOURCE_MENTION });
  if (input.mode === 'ia') reserved.push({ key: AI_SUMMARY_SECTION_KEY, kind: 'free', title: AI_SUMMARY_SECTION_TITLE, body: '' });
  if (!reserved.length) return sections;
  // Après la section « faits » quand elle existe, à la fin sinon.
  const at = factsAt < 0 ? sections.length : factsAt + 1;
  return [...sections.slice(0, at), ...reserved, ...sections.slice(at)];
}

/** Référence portée par une ligne d'élément (« - RS-1 Titre… ») ; `null` pour toute autre ligne. */
const refOfLine = (line: string): string | null => /^- (\S+-\d+) /u.exec(line)?.[1] ?? null;
const linesByRef = (body: string): Map<string, string> => {
  const out = new Map<string, string>();
  for (const line of body.split('\n')) {
    const ref = refOfLine(line);
    if (ref) out.set(ref, line);
  }
  return out;
};

/**
 * Mandat D-288, suites-cr (D-310 Q8) : ce qui a changé, dans les sections « éléments », entre l'état gardé du jour de la
 * réunion (`input.dayItems`) et l'état actuel, en phrases. Une phrase par élément ; `itemOf` donne le titre et l'état actuel
 * en mots d'un élément par sa référence (`null` : élément introuvable, supprimé).
 */
export function dayStateChanges(input: MinutesInput, itemOf: (ref: string) => { title: string; state: string | null } | null): string[] {
  const out: string[] = [];
  const named = (ref: string, line: string) => {
    const item = itemOf(ref);
    return { name: item ? `${ref} « ${item.title} »` : line.slice(2), state: item?.state ?? null };
  };
  for (const section of input.meetingType.sections) {
    if (section.kind !== 'items') continue;
    const day = input.dayItems?.get(section.key);
    if (day === undefined) continue;
    const before = linesByRef(day);
    const after = linesByRef(liveItemsBody(section, input));
    for (const [ref, line] of before) {
      const now = after.get(ref);
      if (now === line) continue;
      const { name, state } = named(ref, line);
      out.push(
        now === undefined
          ? `${name} ne figurerait plus aujourd’hui dans « ${section.title} »${state ? ` (état actuel : ${state})` : ''}.`
          : `${name} a changé depuis, dans « ${section.title} » : aujourd’hui « ${now.slice(2)} ».`,
      );
    }
    for (const [ref, line] of after) if (!before.has(ref)) out.push(`${named(ref, line).name} figurerait aujourd’hui dans « ${section.title} ».`);
  }
  return out;
}

/** Texte intégral d'un compte rendu (affichage, export). */
export function minutesText(title: string, sections: MinutesSection[]): string {
  return [title, ...sections.map((s) => `${s.title}\n${s.body || EMPTY_SECTION}`)].join('\n\n');
}

/**
 * Sections dont le contenu diffère entre la dernière version publiée et le brouillon :
 * permet d'annoncer clairement ce qu'une nouvelle version corrigera. Sans version publiée : `[]`.
 */
export function changedSections(published: MinutesSection[] | undefined, draft: MinutesSection[]): { key: string; title: string; change: 'modified' | 'added' | 'removed' }[] {
  if (!published) return [];
  const before = new Map(published.map((s) => [s.key, s]));
  const after = new Map(draft.map((s) => [s.key, s]));
  const out: { key: string; title: string; change: 'modified' | 'added' | 'removed' }[] = [];
  for (const s of draft) {
    const prev = before.get(s.key);
    if (!prev) out.push({ key: s.key, title: s.title, change: 'added' });
    else if (prev.body !== s.body || prev.title !== s.title) out.push({ key: s.key, title: s.title, change: 'modified' });
  }
  for (const s of published) if (!after.has(s.key)) out.push({ key: s.key, title: s.title, change: 'removed' });
  return out;
}
