/**
 * « proposer » (D-1140 à D-1142 ; UC-41) : lit les changements demandés par l'application Claude ou ChatGPT et les dépose pour la personne. Synchrone :
 * l'accès, vérifié juste avant par l'appelant, ne peut pas changer en route.
 *
 * L'application écrit parfois sans voir ce qu'elle change. Sa réponse ne doit donc rien lui apprendre : ni un nom, ni une valeur cachée, ni le fait
 * qu'elle ait deviné juste. Un changement sans effet est dit « reçu » comme un autre, et un refus ne cite jamais une donnée.
 */
import { z } from 'zod';
import type { FieldValue, FieldValues, Item, Project } from '../../../../core/contracts/entities';
import { PosError } from '../../../../core/contracts/errors';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { jsonEqual } from '../../../../core/domain/canonical';
import { isIsoDate } from '../../../../core/domain/dates';
import { dependentIssues } from '../../../../core/domain/field-rules';
import { initialFieldValues, isEmpty, isListField, normalizeFieldValue, splitNames, TEXT_MAX } from '../../../../core/domain/fields';
import { findType, findWorkflow, roleField } from '../../../../core/domain/method-model';
import { foldText } from '../../../../core/domain/text';
import { dueField } from '../../../../core/domain/work-due';
import { appProposalExcerpt, assigneeField, bareRef, likelyDue, matchPerson, oneLine, REASON_MAX, text, TITLE_MAX } from '../../../../core/providers/ask-proposals';
import type { DataClassKey } from '../../../../core/providers/data-classes';
import { labelsIn, type StableMask } from '../../../../core/providers/reading/stable-mask';
import { CHANGE_KINDS, CHANGES_MAX, FILLED_FIELDS_MAX, LINK_RELATIONS, PROPOSED_TEXT_MAX, type ReaderApp } from '../../../../core/providers/reading/tools';
import type { WorkspaceSession } from '../../../workspace/session';
import type { AppProposals } from './app-proposals';
import { openFields, type OpenField } from './open-fields';
import { ReadRefusal, readableItems, readableTypes } from './read';

const short = z.string().max(1_000).optional();
const FilledSchema = z.strictObject({ nom: z.string().trim().min(1).max(1_000), valeur: z.union([z.string().max(PROPOSED_TEXT_MAX), z.number(), z.boolean(), z.array(z.string().max(1_000)).max(100)]) });
type Filled = z.infer<typeof FilledSchema>;
const ChangeSchema = z.strictObject({ nature: z.enum(CHANGE_KINDS), type: short, reference: short, titre: short, description: z.string().max(PROPOSED_TEXT_MAX).optional(), echeance: short, responsable: short, etat: short, champs: z.array(FilledSchema).min(1).max(FILLED_FIELDS_MAX).optional(), avec: short, relation: z.enum(LINK_RELATIONS).optional(), pourquoi: short });
const ProposeSchema = z.strictObject({ projet: z.string().trim().min(1).max(100), repere: z.string().trim().min(1).max(40), changements: z.array(ChangeSchema).min(1).max(CHANGES_MAX) });
type Change = z.infer<typeof ChangeSchema>;
export type ProposeArgs = z.infer<typeof ProposeSchema>;

export function proposeArgs(raw: unknown): ProposeArgs {
  const parsed = ProposeSchema.safeParse(raw ?? {});
  if (parsed.success) return parsed.data;
  // Des noms de paramètres connus, jamais un texte reçu.
  const where = parsed.error.issues.map((i) => i.path.filter((x) => typeof x === 'string').at(-1) ?? 'les paramètres');
  throw new ReadRefusal(`Demande refusée : vérifiez ${[...new Set(where)].slice(0, 3).map((w) => `« ${String(w)} »`).join(', ')}. ${CHANGES_MAX} changements au plus par appel.`);
}

export interface ProposeContext {
  s: WorkspaceSession;
  store: AppProposals;
  app: ReaderApp;
  project: Project;
  method: MethodDefinition;
  classes: readonly DataClassKey[];
  /** Noms écrits dans ce projet, si leur lecture est permise ; `hidden` : lu sous une étiquette à cause d'un mot toujours masqué. */
  people: readonly { name: string; hidden: boolean }[];
  mask: StableMask;
  /** L'accord donné couvre les autres champs (D-1356). */
  fields: boolean;
  /** Des mots de la méthode tels que cette application les lit, masqués : elle ne vérifie pas ainsi un nom caché dans un choix. */
  shownAs: (values: readonly string[]) => string[];
  /** Vrai pour une étiquette que l'application a lue dans ce projet. */
  seen: (label: string) => boolean;
}

/** Refus d'un seul changement ; les autres suivent leur cours. */
class NotKept extends Error {}

/** Trop long : refusé, jamais coupé. Une étiquette coupée (« Personne 12 ») en désignerait une autre. */
function within(name: string, v: string | undefined, max: number): string | undefined {
  if (v !== undefined && v.trim().length > max) throw new NotKept(`« ${name} » dépasse ${max} signes`);
  return v;
}
/** Paramètres propres à une demande : ailleurs, ils sont refusés plutôt que laissés de côté sans le dire. */
const ONLY_FOR: readonly { given: (c: Change) => boolean; name: string; natures: readonly Change['nature'][] }[] = [
  { given: (c) => c.champs !== undefined, name: 'champs', natures: ['creer', 'modifier'] },
  { given: (c) => c.avec !== undefined, name: 'avec', natures: ['relier'] },
  { given: (c) => c.relation !== undefined, name: 'relation', natures: ['relier'] },
];
const RULES = 'les règles du projet ne le permettent pas';

export function depositChanges(c: ProposeContext, changes: readonly Change[]): { text: string; received: number } {
  const items = readableItems(c.s, c.method, c.project.id);
  /** Une donnée cachée ne revient que dans le projet où l'application l'a lue : sinon elle la porterait d'un projet à l'autre. */
  const restored: Restore = (v, max) => {
    if (v === null) return null;
    const r = c.mask.restore(v, c.seen);
    if ('refused' in r) throw new NotKept(`« ${r.refused} » n’a pas été lu dans ce projet : relisez l’élément, ou écrivez sans cette étiquette`);
    // Trop long une fois remis : les étiquettes restent. Un refus dirait la longueur de la donnée cachée.
    return r.text.length > max ? v : r.text;
  };
  const refusals: string[] = [];
  let received = 0;
  for (const [i, change] of changes.entries()) {
    try {
      deposit(c, items, change, restored);
      received += 1;
    } catch (e) {
      const why = e instanceof NotKept ? e.message : PosError.is(e) && ['VALIDATION', 'FORBIDDEN', 'CONFLICT'].includes(e.code) ? RULES : null;
      if (why === null) throw e;
      refusals.push(`- n° ${i + 1} : ${why}.`);
    }
  }
  const lines = [
    received === 0
      ? 'Aucun changement reçu. Rien n’a été modifié.'
      : `${received} ${received > 1 ? 'changements reçus' : 'changement reçu'}. Rien n’est modifié pour l’instant : la personne accepte ou refuse dans Project OS, rubrique « Propositions » du projet. Ce qui est déjà fait ou déjà en attente n’y est pas ajouté.`,
    ...(refusals.length ? [`Non repris :\n${refusals.join('\n')}`] : []),
  ];
  return { text: lines.join('\n'), received };
}

type Restore = (v: string | null, max: number) => string | null;

function deposit(c: ProposeContext, items: readonly Item[], change: Change, restored: Restore): void {
  const misplaced = ONLY_FOR.find((x) => x.given(change) && !x.natures.includes(change.nature));
  if (misplaced) throw new NotKept(`« ${misplaced.name} » ne va pas avec « ${change.nature} »`);
  const title = restored(oneLine(within('titre', change.titre, TITLE_MAX), TITLE_MAX), 500);
  const description = restored(text(change.description, PROPOSED_TEXT_MAX), 10_000);
  const source = { projectId: c.project.id, sourceKind: 'ai', sourceId: null, sourceExcerpt: appProposalExcerpt(c.app, restored(oneLine(within('pourquoi', change.pourquoi, REASON_MAX), REASON_MAX), 2_000)) };
  const keep = (params: Parameters<AppProposals['deposit']>[1]) => c.store.deposit(c.app, params);

  if (change.nature === 'creer') {
    const wanted = oneLine(change.type, 120);
    // Un document naît d'un fichier ou d'un modèle : une proposition ne saurait pas le créer.
    const type = wanted === null ? undefined : readableTypes(c.method).find((t) => !t.traits.includes('document') && (foldText(t.label) === foldText(wanted) || t.key === wanted));
    if (!type) throw new NotKept('ce type n’existe pas dans ce projet, ou ne se crée pas ainsi');
    if (title === null) throw new NotKept('il manque « titre »');
    if (change.reference !== undefined || change.etat !== undefined) throw new NotKept('« reference » et « etat » ne vont pas avec « creer »');
    const fields = fieldsOf(c, type.key, change, description, restored);
    // Sur un élément existant, ce refus dirait la valeur d'un autre champ : la personne le voit alors à l'acceptation.
    if (dependentIssues(type.fields, initialFieldValues(type.fields, fields).values, Object.keys(fields)).length > 0) throw new NotKept('un choix ne va pas avec celui du champ dont il dépend');
    return keep({ ...source, targetTypeKey: type.key, payload: { title, fields } });
  }

  const byRef = (written: string | undefined): Item | undefined => {
    const ref = bareRef(written)?.toUpperCase();
    return ref === undefined ? undefined : items.find((i) => i.ref.toUpperCase() === ref);
  };
  const item = byRef(change.reference);
  if (!item) throw new NotKept('aucun élément de ce projet ne porte cette référence');
  if (change.nature === 'relier') {
    if ([change.titre, change.description, change.echeance, change.responsable, change.etat, change.type].some((v) => v !== undefined)) throw new NotKept('« relier » ne fait que relier : envoyez le reste avec « modifier » ou « etat »');
    const other = byRef(change.avec);
    if (!other) throw new NotKept('« avec » attend la référence d’un autre élément de ce projet');
    if (other.id === item.id) throw new NotKept('un élément ne se relie pas à lui-même');
    if (change.relation === undefined) throw new NotKept('il manque « relation »');
    // « A bloque B » : B attend A. « Reliée à » n'a pas de sens : toujours le même ordre, pour qu'une demande ne soit gardée qu'une fois.
    const turned = change.relation === 'bloque' || (change.relation === 'reliee' && items.indexOf(other) < items.indexOf(item));
    const [from, to] = turned ? [other, item] : [item, other];
    const kind = change.relation === 'reliee' ? 'relates' : 'depends_on';
    // Déjà reliés : rien à demander. Une boucle, elle, est montrée à la personne et n'est pas dite ici : les liens ne se lisent pas.
    if (c.s.links.obstacle(from.id, to.id, kind) === 'linked') return;
    return keep({ ...source, kind: 'update', itemId: from.id, baseRev: from.rev, link: { toId: to.id, kind } });
  }
  const target = { itemId: item.id, baseRev: item.rev };
  if (change.nature === 'etat') {
    if (change.titre !== undefined || change.description !== undefined || change.echeance !== undefined || change.responsable !== undefined) throw new NotKept('« etat » ne change que l’état : envoyez le reste avec « modifier »');
    const wanted = oneLine(change.etat, 120);
    const state = wanted === null ? undefined : findWorkflow(c.method, item.typeKey)?.states.find((x) => foldText(x.label) === foldText(wanted) || x.key === wanted);
    if (state?.key === item.state && state) return;
    if (!state || !c.s.items.availableTransitions(item.id).some((t) => t.to === state.key)) throw new NotKept('cet état n’existe pas ou ne suit pas l’état actuel : « element » donne les états possibles');
    return keep({ ...source, ...target, kind: 'transition', to: state.key });
  }

  if (change.etat !== undefined || change.type !== undefined) throw new NotKept('« modifier » ne change ni l’état ni le type');
  if (change.description !== undefined) {
    const field = roleField(findType(c.method, item.typeKey), 'description');
    const now = field ? item.fields[field.key] : null;
    // Remplacer un texte que l'application n'a pas pu lire en entier l'effacerait sans qu'elle le sache.
    if (field?.type !== 'longtext' || !c.classes.includes('project.long-text')) throw new NotKept('la description de cet élément n’est pas ouverte à la lecture : elle ne peut pas être remplacée');
    if (typeof now === 'string' && now.length > PROPOSED_TEXT_MAX) throw new NotKept('la description actuelle est trop longue pour être remplacée ainsi');
  }
  const all = fieldsOf(c, item.typeKey, change, description, restored);
  for (const { def } of openFields(c.method, item.typeKey, c.classes)) {
    const now = item.fields[def.key];
    if (def.key in all && def.type === 'longtext' && typeof now === 'string' && now.length > PROPOSED_TEXT_MAX) throw new NotKept('un texte actuel est trop long pour être remplacé ainsi');
  }
  if (title === null && Object.keys(all).length === 0) throw new NotKept('il ne dit pas quoi changer');
  const fields = Object.fromEntries(Object.entries(all).filter(([k, v]) => !jsonEqual(v, item.fields[k] ?? null) && !(isEmpty(v) && isEmpty(item.fields[k] ?? null))));
  const newTitle = title === null || title === item.title ? {} : { title };
  if (Object.keys(fields).length === 0 && !('title' in newTitle)) return;
  keep({ ...source, ...target, kind: 'update', payload: { ...newTitle, fields } });
}

function fieldsOf(c: ProposeContext, typeKey: string, change: Change, description: string | null, restored: Restore): FieldValues {
  const type = findType(c.method, typeKey);
  const fields: FieldValues = {};
  if (description !== null) {
    const field = roleField(type, 'description');
    if (field?.type !== 'longtext' && field?.type !== 'text') throw new NotKept('ce type n’a pas de description');
    fields[field.key] = field.type === 'text' ? restored(oneLine(within('description', change.description, TEXT_MAX), TEXT_MAX), TEXT_MAX) : description;
  }
  if (change.echeance !== undefined) {
    const field = dueField(c.method, typeKey);
    const day = change.echeance.trim();
    if (!field) throw new NotKept('ce type n’a pas d’échéance');
    if (!isIsoDate(day) || !likelyDue(day, c.s.today())) throw new NotKept('« echeance » attend une date proche, écrite AAAA-MM-JJ');
    fields[field.key] = day;
  }
  if (change.responsable !== undefined) {
    const field = assigneeField(type);
    if (!field) throw new NotKept('ce type n’a pas de responsable');
    if (!c.classes.includes('project.people')) throw new NotKept('les personnes ne sont pas ouvertes à la lecture : le responsable ne peut pas être proposé');
    const name = personNamed(c, change.responsable, restored);
    if (name === null) throw new NotKept('ce responsable n’est pas nommé dans ce projet');
    fields[field.key] = name;
  }
  if (change.champs !== undefined) Object.assign(fields, filledFields(c, typeKey, change.champs, restored));
  return fields;
}

/** Personne déjà nommée dans ce projet ; `null` : aucune, ou une que l'application ne doit pas pouvoir confirmer. */
function personNamed(c: ProposeContext, given: string, restored: Restore): string | null {
  const written = restored(given, 1_000)!;
  // Un nom caché ne se désigne que par son étiquette, seule ; écrit en clair, même en partie, il répond comme un nom inconnu.
  const label = given.trim();
  const byLabel = labelsIn(label)[0] === label;
  return matchPerson(c.people.filter((p) => !p.hidden || byLabel).map((p) => ({ name: p.name, aliases: [] })), written);
}

/** Autres champs (D-1356) : nom et choix comparés à ce que l'application a lu. Un refus cite ses mots à elle, jamais ceux du projet. */
function filledFields(c: ProposeContext, typeKey: string, asked: readonly Filled[], restored: Restore): FieldValues {
  if (!c.fields) throw new NotKept('l’accord de la personne date d’avant « champs » : elle peut le refaire dans Project OS, rubrique « Lecture par une IA », avec « Changer ce choix »');
  const open = openFields(c.method, typeKey, c.classes);
  const labels = c.shownAs(open.map((f) => f.def.label));
  const out: FieldValues = {};
  for (const { nom, valeur } of asked) {
    const said = `« ${oneLine(nom, 120) ?? ''} »`;
    const found = open.filter((_, i) => foldText(labels[i]!) === foldText(nom));
    if (found.length !== 1) throw new NotKept(found.length > 1 ? `plusieurs champs s’appellent ${said}` : `${said} n’est pas un champ à remplir ici : « element » donne ceux qui le sont`);
    const { def } = found[0]!;
    if (def.key in out) throw new NotKept(`${said} est donné deux fois`);
    const raw = filledValue(c, found[0]!, valeur, restored, said);
    const { value, issue } = normalizeFieldValue(def, raw);
    if (issue !== undefined || isEmpty(value)) throw new NotKept(`${said} n’accepte pas cette valeur`);
    out[def.key] = value;
  }
  return out;
}

const listOf = (v: Filled['valeur']): string[] => (Array.isArray(v) ? v : String(v).split(';')).map((x) => x.trim()).filter(Boolean);

function filledValue(c: ProposeContext, { def, options }: OpenField, given: Filled['valeur'], restored: Restore, said: string): FieldValue {
  if (Array.isArray(given) && !isListField(def)) throw new NotKept(`${said} attend une seule valeur`);
  const one = Array.isArray(given) ? given.join(' ; ') : String(given).trim();
  switch (def.type) {
    case 'number':
      return typeof given === 'number' ? given : one;
    case 'boolean': {
      const word = foldText(one);
      if (!['oui', 'non', 'true', 'false'].includes(word)) throw new NotKept(`${said} attend « oui » ou « non »`);
      return word === 'oui' || word === 'true';
    }
    case 'enum':
    case 'multienum': {
      const labels = c.shownAs(options.map((o) => o.label));
      const pick = (written: string): string | null => {
        const hits = options.filter((_, i) => foldText(labels[i]!) === foldText(written));
        if (hits.length > 1) throw new NotKept(`plusieurs choix de ${said} s’écrivent ainsi`);
        return hits[0]?.key ?? null;
      };
      const whole = pick(one);
      const keys = whole !== null ? [whole] : def.type === 'enum' ? [null] : listOf(given).map(pick);
      if (keys.some((k) => k === null)) throw new NotKept(`${said} n’a pas ce choix : « element » donne ceux qui existent`);
      return def.type === 'enum' ? keys[0]! : (keys as string[]);
    }
    case 'person':
    case 'people': {
      const names = (def.type === 'person' ? [one] : Array.isArray(given) ? given : splitNames(one)).map((n) => personNamed(c, n, restored));
      if (names.some((n) => n === null)) throw new NotKept(`${said} : cette personne n’est pas nommée dans ce projet`);
      return def.type === 'person' ? names[0]! : (names as string[]);
    }
    case 'url':
      // Une donnée remise dans une adresse partirait au premier clic ; une adresse de fichier ouvrirait un dossier du réseau.
      if (labelsIn(one).length > 0 || !/^(https?:\/\/|mailto:)/i.test(one)) throw new NotKept(`${said} attend une adresse https://, sans étiquette`);
      return one;
    case 'longtext':
      return restored(text(within('valeur', one, PROPOSED_TEXT_MAX), PROPOSED_TEXT_MAX), 10_000);
    case 'text':
      // Le contrôle d'un courriel ou d'un téléphone porterait sur la donnée remise, et la réponse en dirait la forme.
      if (def.format && labelsIn(one).length > 0) throw new NotKept(`${said} n’accepte pas d’étiquette`);
      return restored(oneLine(within('valeur', one, TEXT_MAX), TEXT_MAX), TEXT_MAX);
    default:
      return one;
  }
}
