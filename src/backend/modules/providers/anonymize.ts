/**
 * Masquage avant l'envoi à une IA hors du poste (D-255, D-256) : `knownData` rassemble à chaque demande les noms et montants
 * connus (liste des personnes, profil du poste, champs et auteurs du projet, participants et intervenants de ses réunions, annuaire des fournisseurs), et ce que ses
 * éléments annoncent comme secret ; `maskForSend` applique le masquage pur du cœur.
 * La table de correspondance ne vit que le temps de la demande : elle n'est gardée ni tracée nulle part.
 */
import { vatOf } from '../../../core/vat';
import { shownAmounts } from '../../../core/vat/shown';
import type { Item, ProjectDetail, ProjectSummary } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { foldText } from '../../../core/domain/text';
import type { PeopleState } from '../../../core/contracts/api/people';
import { directoryOf, personResolver, type PeopleDirectory } from '../../../core/people';
import { assertNoListedWord, assertOnlineAllowed, alwaysMasked } from './project-rules';
import { announcedValues, civilityNames, maskCounts, maskNotices, maskText, sourcePartsOf, unmaskReply, unmaskReplyChecked, unmaskText, writtenIn, maskKindOf, type KnownData, type MaskKind, type SourcePart, type TextMask } from '../../../core/providers/anonymize';
import type { UnclearName } from '../../../core/providers/anonymize-question';
import type { SaidValue } from '../../../core/providers/anonymize-shapes';
import { readSigns } from '../../../core/providers/anonymize-signs';
import { isPeopleList, isPeopleText, labelWords, moneyValues, namesOf, namesWritten, peopleWritten, titleNames } from '../../../core/providers/known-fields';
import type { ApiResult } from '../../../core/contracts/api';
import type { WorkspaceSession } from '../../workspace/session';
import { classValuesOf } from './contexts/classes';
import { isPersonField, namesIn } from '../../../core/domain/fields';
import { guestNameKey } from '../../../core/guests/config';

/** Appel imbriqué par le dispatcher. */
export type AnonymizeCall = (method: string, params: unknown) => Promise<unknown>;

/** Lecture facultative : un objet disparu vaut « rien de plus à masquer » ; toute autre erreur arrête l'envoi. */
async function optional<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (e) {
    if (PosError.is(e) && e.code === 'NOT_FOUND') return null;
    throw e;
  }
}

/** Ce que le poste sait devoir masquer, et de quoi reconnaître une personne de la liste. */
export interface KnownForSend extends KnownData {
  /**
   * Nom (tel que la liste l'écrit) de la personne de la liste (ou du profil du poste) que `name` désigne, alias compris
   * (`personResolver`, seule règle de rapprochement) ; `null` pour un nom hors liste, deux noms, ou un nom seul.
   */
  personOf(name: string): string | null;
}

/** Ce que le poste sait devoir masquer pour une demande sur ce projet (`null` : aucun projet). */
export async function knownData(session: WorkspaceSession, call: AnonymizeCall, projectId: string | readonly string[] | null): Promise<KnownForSend> {
  // Liste des personnes lue par l'API (`people.list`) : ce module ne nomme pas
  // le registre de la session hors de son service propriétaire (règle de confinement des secrets).
  const listed = await optional(() => call('people.list', undefined) as Promise<PeopleState>);
  // Seule fabrique de la liste (RES-PERS2, CH-12) : aucune copie faite main (coordination, intégration de D-256).
  const directory: PeopleDirectory = directoryOf(listed ?? { people: [] });
  const resolver = personResolver(directory);
  /** Nom de la personne → ses écritures (le nom d'abord), dans l'ordre de découverte. */
  const groups = new Map<string, string[]>();
  const add = (raw: unknown) => {
    if (typeof raw !== 'string' || !raw.trim()) return;
    const names = resolver.namesOf(raw);
    const key = names[0]!;
    const group = groups.get(key) ?? [];
    for (const n of names) if (n && !group.includes(n)) group.push(n);
    groups.set(key, group);
  };
  const amounts = new Set<number>();
  const met = new Set<string>();
  /** Mots des noms écrits dans un titre ou une liste, et mots des libellés des méthodes, qui n'en sont pas (D-1265). */
  const nameWords = new Set<string>();
  const labels = new Set<string>();
  /** Personnes de la liste et profil de ce poste, sous le nom que la liste leur donne. */
  const inList = new Set<string>();
  const addListed = (raw: unknown) => {
    add(raw);
    if (typeof raw === 'string' && raw.trim()) inList.add(resolver.canonical(raw));
  };

  for (const p of directory.people) {
    addListed(p.name);
    for (const a of p.aliases) add(a);
  }
  addListed(session.actor.name);
  /** Texte libre qui nomme quelqu'un : une personne se reconnaît par chacun de ses mots, une autre désignation en entier seulement. */
  const addWritten = (raw: unknown) => {
    if (typeof raw !== 'string' || !raw.trim()) return;
    const names = namesOf(raw);
    names.people.forEach(add);
    names.whole.forEach((n) => met.add(n));
  };
  /** Texte long ou titre : seules les personnes écrites comme un nom (D-1265). */
  const addPeople = (raw: unknown) => {
    if (typeof raw !== 'string' || !raw.trim()) return;
    const { names, words } = peopleWritten(raw);
    names.forEach((n) => met.add(n));
    words.forEach((w) => nameWords.add(w));
  };
  // Annuaire des fournisseurs, commun à tous les projets (D-846) : ses contacts, et leurs coordonnées telles qu'écrites.
  const said: SaidValue[] = [];
  const directorySuppliers = (await optional(() => call('suppliers.list', {}) as Promise<ApiResult<'suppliers.list'>>))?.suppliers ?? [];
  for (const s of directorySuppliers) {
    addWritten(s.contact);
    for (const [kind, text] of [['phone', s.phone], ['email', s.email], ['address', s.address]] as const) for (const line of text.split(/\r?\n/)) if (line.trim().length >= 6 && (kind === 'email' || /\d/.test(line))) said.push({ kind, text: line.trim() });
  }

  // « Tous les projets » (D-354) : les noms de tous les projets, clos, archivés et supprimés compris, car un échange précédent peut
  // citer un projet qui n'est plus dans la demande. Les montants ne sont lus que dans les projets dont des données partent.
  const sending = new Set(projectId === null ? [] : typeof projectId === 'string' ? [projectId] : projectId);
  const read = new Set(sending);
  if (Array.isArray(projectId)) for (const p of (await call('projects.list', { deleted: 'include' })) as ProjectSummary[]) read.add(p.id);
  for (const pid of read) {
    for (const raw of (await optional(() => call('meetings.names', { projectId: pid }) as Promise<string[]>)) ?? []) for (const n of namesWritten(raw)) met.add(n);
    const detail = await optional(() => call('projects.get', { id: pid }) as Promise<ProjectDetail>);
    if (detail) {
      const method = detail.method.definition;
      labelWords(method).forEach((w) => labels.add(w));
      const own = detail.project.fields;
      for (const f of method.projectFields) {
        if (isPersonField(f)) for (const n of namesIn(own[f.key])) add(n);
        else if (isPeopleText(f)) addWritten(own[f.key]);
        else if (isPeopleList(f)) addPeople(own[f.key]);
      }
      if (sending.has(pid)) for (const n of moneyValues(method, null, method.projectFields, own)) amounts.add(n);
      // TVA gérée (D-1151) : le budget et les achats montrent des montants convertis ; ils se masquent comme ceux qui sont écrits.
      const vat = sending.has(pid) ? vatOf(own) : null;
      const written = vat ? session.items.list({ projectId: pid }) : [];
      const shown = vat ? shownAmounts(method, vat, written, own) : null;
      for (const n of shown?.amounts ?? []) amounts.add(n);
      const views = (it: Item) => [it.fields, ...(shown?.fields.get(it.id) ?? [])];
      for (const type of method.objectTypes) {
        // Tous les éléments du projet, pas seulement ceux qui partent : un nom écrit ailleurs doit aussi être reconnu.
        const items: Item[] = session.items.list({ projectId: pid, typeKeys: [type.key] });
        const guestKey = guestNameKey(method, type.key);
        const named = type.fields.filter((f) => isPeopleText(f) && f.key !== guestKey);
        const lists = type.fields.filter(isPeopleList);
        const titled = titleNames(type);
        for (const it of items) {
          add(it.createdBy);
          add(it.updatedBy);
          for (const f of named) addWritten(it.fields[f.key]);
          for (const f of lists) addPeople(it.fields[f.key]);
          if (titled === 'person') addPeople(it.title);
          // Une entreprise a souvent un nom fait de mots courants : il n'est reconnu qu'en entier.
          else if (titled) for (const n of peopleWritten(it.title).names) met.add(n);
          const guest = guestKey ? it.fields[guestKey] : null;
          // Désigné comme un nom par la méthode : masqué même en un seul mot, ou s'il ressemble à une organisation.
          if (typeof guest === 'string' && guest.trim()) add(guest);
          if (sending.has(pid)) {
            for (const n of views(it).flatMap((v) => moneyValues(method, type.key, type.fields, v))) amounts.add(n);
            // Annoncé dans un élément (« mot de passe : », « né le », « Mme »), masqué dans tout ce qui part (D-845).
            for (const v of [it.title, ...Object.values(it.fields)]) {
              if (typeof v !== 'string') continue;
              said.push(...announcedValues(v));
              for (const n of civilityNames(readSigns(v.normalize('NFC')).text)) met.add(n);
            }
          }
          for (const v of views(it).flatMap((f) => classValuesOf(method, type.key, f))) {
            if (v.key === 'project.people') add(v.value);
            else if (v.key === 'project.amounts' && sending.has(pid)) {
              // Un zéro ne dit rien d'un montant, et masquerait tous les zéros du texte ; « 0 € » reste masqué par sa devise.
              const n = Number.parseFloat(v.value);
              if (Number.isFinite(n) && n !== 0) amounts.add(n);
            }
          }
        }
      }
    }
  }
  return {
    people: [...groups.values()],
    amounts: [...amounts],
    wholeNames: [...met],
    nameWords: [...nameWords].filter((w) => !labels.has(foldText(w))),
    said,
    ...alwaysMasked(session),
    personOf: (name) => {
      const canonical = name.trim() ? resolver.canonical(name) : '';
      return canonical && inList.has(canonical) ? canonical : null;
    },
  };
}

/** Texte prêt à partir, et de quoi retraduire la réponse — à ne garder que le temps de la demande. */
export interface MaskedForSend {
  /** Texte exact qui part (étiquettes comprises). */
  text: string;
  /** Mentions de l'aperçu (nombres seulement). */
  notices: string[];
  /** Nombre de valeurs masquées par genre (D-1011). */
  counts: { label: string; count: number }[];
  /** Ce qui a été masqué, tel qu'écrit : à garder en mémoire le temps de la conversation, jamais ailleurs (D-845). */
  said: SaidValue[];
  /** Noms seuls de la question que rien ne relie à une seule personne (D-1487). */
  unclear: readonly UnclearName[];
  /** Retraduit la réponse brute de l'assistant (JSON ou texte simple), mention d'étiquette inconnue comprise. */
  restore(reply: string): string;
  /** Retraduit un texte simple (partie du texte envoyé, par exemple). */
  restoreText(text: string): string;
  /** Retraduit un texte simple et rend à part les étiquettes que ce poste n'a pas posées (à refuser ou à dire). */
  restoreChecked(text: string): Restored;
  /** Comme `restore` (JSON ou texte simple), sans mention ajoutée : les étiquettes inconnues sont rendues à part. */
  restoreReplyChecked(reply: string): Restored;
  /** Parties du texte masqué (dans l'ordre) ramenées sur le poste : texte d'origine exact, texte retraduit, positions. */
  sources(parts: readonly string[]): SourcePart[];
}

/** Texte retraduit et étiquettes que ce poste n'a pas posées (jamais à écrire dans une donnée). */
export interface Restored {
  text: string;
  unknown: string[];
}

/**
 * Contrôle d'une réponse **sans masquage** (connexion de ce poste) : rien n'est retraduit, mais une étiquette que le
 * texte envoyé ne portait pas est rendue comme inconnue — elle n'a pas à être écrite dans un champ.
 */
export function checkedWithoutMask(sent: string, reply: string): Restored {
  return unmaskText(reply, writtenIn(sent));
}

/** Balises des délimiteurs d'un texte de contexte (`<donnees-…>`, `<comptages-…>`, `<echanges-…>` de la conversation), à ne jamais masquer. */
const delimiterTags = (text: string): string[] => [...new Set(text.match(/<\/?(?:donnees|echanges|comptages)-[0-9A-Za-z]+>/g) ?? [])];

/** Ce qui est masqué : le texte entier, ou la seule question de la personne (assistant « Administration »). */
export interface MaskScope {
  /**
   * Vrai : seule la question qui suit le bloc de données est masquée. Le paquet de méthode (clés, libellés de
   * structure) part tel quel — un compte « Chef Projet » n'altère pas la clé `chef_projet` (relance 2, comme pour la
   * formule et le remplissage). Sans bloc de données reconnu, tout le texte est masqué (dans le doute, masquer).
   */
  questionOnly?: boolean;
}

/** Début de la question dans un texte « …</donnees-…>\nQuestion : … » ; 0 si la forme n'est pas reconnue. */
function questionStart(text: string): number {
  const m = /<\/donnees-[0-9A-Za-z]+>\nQuestion : /.exec(text);
  return m ? m.index + m[0].length : 0;
}

/** Début de la question qui suit les données, les comptages ou les échanges ; `undefined` : aucune question. Une donnée ne peut pas écrire ces balises. */
function askedFrom(text: string): number | undefined {
  const m = /<\/(?:donnees|comptages|echanges)-[0-9A-Za-z]+>\nQuestion : /.exec(text);
  return m ? m.index + m[0].length : undefined;
}

/** Portée des échanges rappelés dans un texte composé ; `null` sans échange. */
function recalledSpan(text: string): [number, number] | null {
  const open = /<echanges-([0-9A-Za-z]+)>/.exec(text);
  const close = open ? text.indexOf(`</echanges-${open[1]}>`, open.index) : -1;
  return open && close > 0 ? [open.index + open[0].length, close] : null;
}

/** Valeurs masquées par une demande, à masquer encore quand un échange les rappelle. Un nom écrit en minuscules reste un mot courant. */
function saidBy(mask: TextMask): SaidValue[] {
  const out = new Map<string, SaidValue>();
  const keep = (kind: MaskKind, text: string) => {
    // Un mot de la liste y est cherché à chaque demande : retiré de la liste, il ne l'est plus.
    if (kind === 'word') return;
    if (kind !== 'person' || /^\p{Lu}/u.test(text)) out.set(`${kind}|${text}`, { kind, text });
  };
  for (const s of mask.spans) {
    const kind = maskKindOf(s.label);
    keep(kind, s.original);
    keep(kind, mask.table.get(s.label) ?? s.original);
  }
  return [...out.values()];
}

export function maskForSend(text: string, known: KnownData, protect: readonly string[] = [], scope: MaskScope = {}): MaskedForSend {
  const composed = text.normalize('NFC');
  const mask: TextMask = maskText(composed, known, { protect: [...protect, ...delimiterTags(composed)], recalled: recalledSpan(composed), ...(scope.questionOnly ? { from: questionStart(composed) } : { question: askedFrom(composed) }) });
  return {
    sources: (parts) => sourcePartsOf(mask, parts),
    text: mask.text,
    notices: maskNotices(mask),
    counts: maskCounts(mask),
    said: saidBy(mask),
    unclear: mask.unclear,
    restore: (reply) => unmaskReply(reply, mask),
    restoreText: (t) => unmaskText(t, mask).text,
    restoreChecked: (t) => unmaskText(t, mask),
    restoreReplyChecked: (reply) => unmaskReplyChecked(reply, mask),
  };
}

/** Masquage d'une demande : fait pour une connexion hors du poste seulement ; sinon `null` (texte inchangé). */
export async function maskIfOutside(
  session: WorkspaceSession,
  call: AnonymizeCall,
  target: { sendsOutside: boolean; projectId: string | readonly string[] | null },
  text: string,
  protect: readonly string[] = [],
  scope: MaskScope = {},
  /** Masqué par les demandes précédentes de la conversation (D-845). */
  before: readonly SaidValue[] = [],
): Promise<MaskedForSend | null> {
  if (!target.sendsOutside) return null;
  assertOnlineAllowed(session, target);
  const known = await knownData(session, call, target.projectId);
  // La règle a pu être posée pendant la lecture.
  assertOnlineAllowed(session, target);
  // Un repère protégé part tel quel. Celui d'un élément (« [A-12] ») ne porte que la lettre de son type.
  assertNoListedWord(session, true, protect.filter((p) => /^\[.*\]$/su.test(p) && !/^\[[\p{L}\p{N}]{1,41}-\d+\]$/u.test(p)));
  return maskForSend(text, before.length ? { ...known, said: [...(known.said ?? []), ...before] } : known, protect, scope);
}

/**
 * Citations d'une réponse lue contre le texte **retraduit** d'une partie, ramenées sur son texte **d'origine**
 * (relance 2) : positions et passage cité sont ceux du texte que la personne a fourni (un alias reste l'alias), et
 * l'empreinte de la partie se calcule sur ce même texte.
 */
export function citedOnOriginal<A extends { excerpt: string | null; citation?: { part: number; start: number; end: number } }, P extends { actions: A[] }>(parsed: P | null, source: SourcePart | undefined): P | null {
  if (!parsed || !source) return parsed;
  const actions = parsed.actions.map((a) => {
    if (!a.citation || !a.excerpt) return a;
    const [start, end] = source.toOriginal(a.citation.start, a.citation.end);
    return { ...a, excerpt: source.original.slice(start, end), citation: { ...a.citation, start, end } };
  });
  return { ...parsed, actions };
}

/**
 * Propositions lues dans une réponse retraduite (« Réunion — actions ») : celles qui citent encore une étiquette que ce
 * poste n'a pas posée ne sont **pas créées** (relance 1, M6) ; un avertissement le dit à l'écran, sans autre contenu que
 * l'étiquette. Les autres propositions restent.
 */
export function withoutUnknownLabels<A, P extends { actions: A[]; warnings: string[] }>(parsed: P | null, unknown: readonly string[]): P | null {
  if (!parsed || unknown.length === 0) return parsed;
  const cites = (flat: string, label: string) => new RegExp(`${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(flat);
  const actions: A[] = [];
  const warnings = [...parsed.warnings];
  for (const action of parsed.actions) {
    const flat = JSON.stringify(action);
    const cited = unknown.filter((label) => cites(flat, label));
    if (cited.length === 0) actions.push(action);
    else warnings.push(`Une proposition n’a pas été créée : la réponse y cite ${cited.map((l) => `« ${l} »`).join(', ')}, ${cited.length > 1 ? 'des étiquettes que ce poste n’a pas posées' : 'une étiquette que ce poste n’a pas posée'}. Relisez la transcription et créez l’action à la main si besoin.`);
  }
  return { ...parsed, actions, warnings };
}
