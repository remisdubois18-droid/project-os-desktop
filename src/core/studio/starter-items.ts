/**
 * Éléments de départ d'une méthode (bloc `modules.starter`, décision Q-STU-4, tranche de contrat `stu-C1`) : lecture et
 * contrôle, en logique pure. Le contrôle reprend les étapes de la création d'un élément (`items.create`, dans le même
 * ordre et avec les mêmes fonctions du domaine : valeurs normalisées, champs calculés, champs obligatoires, puis
 * contrôles bloquants s'il n'y a aucun autre problème) ; s'y ajoutent les interdits propres à un contenu fourni dans une
 * méthode (aucune personne, aucune date, aucune référence, aucun champ calculé saisi). Une personne ou une date
 * obligatoire est demandée à la création du projet (`starterFieldsToAsk`) : les contrôles bloquants qui en dépendent sont
 * alors vérifiés à ce moment-là, pas ici. Les références que vérifie `items.create` ne peuvent pas l'être ici (aucune
 * référence n'est permise).
 *
 * Branchement : l'assistant de création appelle `starterRequest` (stu-T7) ; le noyau appelle `starterPublicationIssues` dans la
 * validation des blocs de modules (`core/methods.ts`, stu-T7-b : problèmes au Studio, avertissement à l'import, refus à la
 * publication, sauf au rejeu) ; `starterBlockIssues` (schéma strict) signale en plus les propriétés inconnues.
 */
import type { Issue } from '../contracts/errors';
import {
  STARTER_MODULE_ID,
  StarterBlockReadSchema,
  StarterBlockSchema,
  StarterItemReadSchema,
  StarterItemSchema,
  type FieldDef,
  type MethodDefinition,
  type ObjectTypeDef,
  type StarterItemDef,
} from '../contracts/method';
import { conditionFields } from '../domain/conditions';
import { applyFormulas } from '../domain/expressions';
import { initialFieldValues, isEmpty, missingRequired, isPersonField } from '../domain/fields';
import { dependentIssues, isRequiredNow } from '../domain/field-rules';
import { evaluateRules } from '../domain/rules';
import { isLinkField } from '../domain/link-fields';
import { resolveMeetingsConfig } from '../meetings/config';

const PATH = `modules.${STARTER_MODULE_ID}`;

/**
 * Éléments de départ lisibles d'une définition, élément par élément : un élément illisible (version future qui élargirait
 * une propriété, bloc abîmé) est ignoré sans faire disparaître les autres ; jamais d'exception.
 */
export function starterItems(def: MethodDefinition): StarterItemDef[] {
  const block = StarterBlockReadSchema.safeParse(def.modules?.[STARTER_MODULE_ID]);
  if (!block.success) return [];
  return block.data.items.flatMap((raw) => {
    const item = StarterItemReadSchema.safeParse(raw);
    return item.success ? [item.data as StarterItemDef] : [];
  });
}

/** Champs que le type désigne comme une personne : type `person`, responsable, propriétaire d'un risque, ressource de la charge. */
function personFields(def: MethodDefinition, type: ObjectTypeDef): Set<string> {
  const out = new Set(type.fields.filter(isPersonField).map((f) => f.key));
  if (type.roles?.assignee) out.add(type.roles.assignee);
  const risks = def.modules?.risks as { types?: { typeKey?: unknown; ownerField?: unknown }[] } | undefined;
  for (const t of Array.isArray(risks?.types) ? risks.types : []) if (t?.typeKey === type.key && typeof t.ownerField === 'string') out.add(t.ownerField);
  const finance = def.modules?.finance as { workload?: { types?: { typeKey?: unknown; resourceField?: unknown }[] } } | undefined;
  for (const t of Array.isArray(finance?.workload?.types) ? finance.workload.types : []) {
    if (t?.typeKey === type.key && typeof t.resourceField === 'string') out.add(t.resourceField);
  }
  return out;
}

/**
 * Champs obligatoires qu'un élément de départ ne remplit pas et qui seront demandés à la création du projet (personne,
 * date) — à utiliser par l'écran de création (stu-T7), pour ne pas recoder la règle.
 */
export function starterFieldsToAsk(def: MethodDefinition, item: StarterItemDef): FieldDef[] {
  const type = def.objectTypes.find((t) => t.key === item.typeKey);
  if (!type) return [];
  const persons = personFields(def, type);
  const values = initialFieldValues(type.fields, item.fields ?? {}).values;
  const state = def.workflows.find((w) => w.key === type.workflow)?.initial ?? null;
  const required = (f: FieldDef) => isRequiredNow(f, type.fields, values, { title: item.title, state });
  return type.fields.filter((f) => !f.formula && required(f) && (f.type === 'date' || persons.has(f.key)) && isEmpty((item.fields ?? {})[f.key] as never));
}

/**
 * Champs d'un type où un élément de départ peut porter une valeur d'exemple (éditeur du Studio) : ni personne, ni date,
 * ni référence, ni champ calculé — les interdits de `starterBlockIssues`.
 */
export function starterExampleFields(def: MethodDefinition, typeKey: string): FieldDef[] {
  const type = def.objectTypes.find((t) => t.key === typeKey);
  if (!type) return [];
  const persons = personFields(def, type);
  return type.fields.filter((f) => !f.formula && !persons.has(f.key) && f.type !== 'date' && !isLinkField(f) && f.type !== 'file');
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const KNOWN_ITEM_PROPS = new Set(Object.keys(StarterItemSchema.shape));

/** Propriétés d'un élément inconnues de cette version du contrat (version plus récente, ou faute de frappe). */
export function unknownStarterProps(item: StarterItemDef): string[] {
  return Object.keys(item).filter((k) => !KNOWN_ITEM_PROPS.has(k));
}

/** Ligne de l'éditeur : élément lisible (propriétés inconnues gardées), ou élément brut illisible (conservé tel quel). */
export type StarterRow = { ok: true; item: StarterItemDef; raw: unknown } | { ok: false; raw: unknown };

/**
 * Lecture du bloc pour une modification **sur place** (éditeur du Studio, règle d'évolution du contrat) : le bloc brut et
 * chacun de ses éléments, lisibles ou non, dans l'ordre.
 */
export function starterRows(def: MethodDefinition): { block: Record<string, unknown> | null; rows: StarterRow[] } {
  const raw = def.modules?.[STARTER_MODULE_ID];
  const block = isRecord(raw) ? raw : null;
  const rawItems = Array.isArray(block?.items) ? (block.items as unknown[]) : [];
  return {
    block,
    rows: rawItems.map((r): StarterRow => {
      const parsed = StarterItemReadSchema.safeParse(r);
      return parsed.success ? { ok: true, item: parsed.data as StarterItemDef, raw: r } : { ok: false, raw: r };
    }),
  };
}

/**
 * Bloc réécrit avec ces éléments bruts, propriétés du bloc conservées ; plus aucun élément ni autre propriété → bloc retiré
 * (le contrat exige au moins un élément).
 */
export function withStarterItems(def: MethodDefinition, block: Record<string, unknown> | null, items: unknown[]): MethodDefinition {
  const others = Object.fromEntries(Object.entries(block ?? {}).filter(([k]) => k !== 'items'));
  const modules: Record<string, unknown> = { ...(def.modules ?? {}) };
  if (items.length === 0 && Object.keys(others).length === 0) delete modules[STARTER_MODULE_ID];
  else modules[STARTER_MODULE_ID] = { ...others, items };
  const next: MethodDefinition = { ...def };
  if (Object.keys(modules).length > 0) next.modules = modules;
  else delete next.modules;
  return next;
}

/**
 * Problèmes qui empêchent la publication (noyau, stu-T7-b) : ceux de `starterBlockIssues` sur les éléments **lisibles**, comme
 * le veut la règle d'évolution du contrat (stu-C1) : une propriété inconnue est ignorée ; un élément illisible par cette
 * version (forme plus récente) est ignoré comme à la lecture (`starterItems`) ; l'un et l'autre restent conservés. Chaque
 * élément lisible est contrôlé : un élément illisible ne masque pas les problèmes des autres. Les chemins gardent l'indice
 * d'origine de l'élément.
 */
export function starterPublicationIssues(def: MethodDefinition): Issue[] {
  const raw = def.modules?.[STARTER_MODULE_ID];
  if (!isRecord(raw) || !Array.isArray(raw.items)) return starterBlockIssues(def);
  const readable = raw.items.flatMap((it, index) => {
    if (!StarterItemReadSchema.safeParse(it).success) return [];
    const known = Object.fromEntries(Object.entries(it as Record<string, unknown>).filter(([k]) => KNOWN_ITEM_PROPS.has(k)));
    return [{ index, item: known }];
  });
  if (readable.length === 0) return raw.items.length > 0 ? [] : starterBlockIssues({ ...def, modules: { ...def.modules, [STARTER_MODULE_ID]: { items: [] } } });
  const issues = starterBlockIssues({ ...def, modules: { ...def.modules, [STARTER_MODULE_ID]: { items: readable.map((r) => r.item) } } });
  // Indice dans le bloc filtré → indice d'origine.
  return issues.map((i) => ({
    ...i,
    ...(i.path !== undefined ? { path: i.path.replace(/^modules\.starter\.items\[(\d+)\]/, (_, n: string) => `${PATH}.items[${readable[Number(n)]?.index ?? n}]`) } : {}),
  }));
}

/** L'élément de départ est-il une réunion (type au trait `meeting`) ? Elle se crée alors par `meetings.schedule`. */
export function isStarterMeeting(def: MethodDefinition, item: StarterItemDef): boolean {
  return def.objectTypes.find((t) => t.key === item.typeKey)?.traits.includes('meeting') ?? false;
}

/**
 * Identité d'un élément de départ : son type et son titre, casse et espaces ignorés. C'est la clé du contrôle des doublons
 * du bloc (`starterBlockIssues` : deux éléments ne peuvent pas la partager) ; elle sert aussi à repérer, dans un projet,
 * la réunion déjà créée pour un élément de départ (mandat D-288, L1-B2), sans aucun stockage de plus.
 */
export function starterIdentity(typeKey: string, title: string): string {
  return `${typeKey}\u0000${title.trim().toLowerCase()}`;
}

/** Réunion du projet de même identité que cet élément de départ (`starterIdentity`), s'il y en a une. */
export function findStarterMeeting<M extends { item: { typeKey: string; title: string } }>(item: StarterItemDef, meetings: readonly M[]): M | undefined {
  const key = starterIdentity(item.typeKey, item.title);
  return meetings.find((m) => starterIdentity(m.item.typeKey, m.item.title) === key);
}

/**
 * Réunions de départ de la méthode que le projet n'a pas encore (L1-B2) : proposées par « Planifier une réunion » (onglet
 * Réunions), dans l'étape prévue, après une fermeture de l'assistant sur un échec ou un décochage. Une réunion du projet
 * de même identité, quelle que soit son étape, suffit : la réunion n'est plus proposée (jamais une seconde).
 */
export function plannedStarterMeetings(def: MethodDefinition, meetings: readonly { item: { typeKey: string; title: string } }[]): StarterItemDef[] {
  return starterItems(def).filter((item) => isStarterMeeting(def, item) && !findStarterMeeting(item, meetings));
}

/**
 * Échec d'une création dont on ne sait pas s'il a écrit (L1-B2) : réponse perdue (aucune réponse du service, `error`
 * absent) ou panne interne (`INTERNAL`, qui peut survenir après l'écriture). Un refus motivé (projet clôturé, valeurs, conflit…)
 * est rendu avant toute écriture conservée : il est certain. Avant de renvoyer une réunion dont l'échec est incertain, on
 * relit les réunions du projet (`findStarterMeeting`).
 */
export function starterFailureUncertain(error: { code: string } | null | undefined): boolean {
  return !error || error.code === 'INTERNAL';
}

/** Proposé coché à la création d'un projet, sauf `checked: false` (Q-STU-4 : décochable). */
export function starterCheckedByDefault(item: StarterItemDef): boolean {
  return item.checked !== false;
}

/** Appel qui crée un élément de départ dans un projet (stu-T7). */
export type StarterRequest =
  | {
      method: 'items.create';
      params: { projectId: string; typeKey: string; title: string; fields?: Record<string, unknown>; phase?: string | null };
    }
  | {
      method: 'meetings.schedule';
      /**
       * `phase` (mandat D-288, L1-B) : la réunion est créée directement dans son étape, en un seul appel ; absente : étape
       * courante du projet. Plus aucun rattachement après coup : un échec du second appel laissait une réunion dans la
       * mauvaise étape, et « Réessayer » en créait une autre.
       */
      params: { projectId: string; typeKey: string; title: string; date?: string; meetingType?: string; fields?: Record<string, unknown>; phase?: string | null };
    };

/**
 * Appel de création d'un élément de départ : valeurs d'exemple de la méthode, puis valeurs demandées à la création
 * (`asked`, champs de `starterFieldsToAsk`). Une réunion passe par `meetings.schedule` : sa date (rôle `date` du type)
 * devient le paramètre `date` ; son étape est donnée à `meetings.schedule` (`phase`), qui la crée directement dans cette étape
 * (L1-B : un seul appel, jamais de rattachement après coup).
 */
export function starterRequest(def: MethodDefinition, item: StarterItemDef, projectId: string, asked: Record<string, unknown> = {}): StarterRequest {
  const filled = Object.fromEntries(Object.entries(asked).filter(([, v]) => !isEmpty(v as never)));
  const fields: Record<string, unknown> = { ...(item.fields ?? {}), ...filled };
  if (isStarterMeeting(def, item)) {
    const dateKey = def.objectTypes.find((t) => t.key === item.typeKey)?.roles?.date;
    const date = dateKey ? fields[dateKey] : undefined;
    if (dateKey) delete fields[dateKey];
    return {
      method: 'meetings.schedule',
      params: {
        projectId,
        typeKey: item.typeKey,
        title: item.title,
        ...(typeof date === 'string' && date ? { date } : {}),
        ...(item.meetingType ? { meetingType: item.meetingType } : {}),
        ...(Object.keys(fields).length ? { fields } : {}),
        ...(item.phase !== undefined ? { phase: item.phase } : {}),
      },
    };
  }
  return {
    method: 'items.create',
    params: {
      projectId,
      typeKey: item.typeKey,
      title: item.title,
      ...(Object.keys(fields).length ? { fields } : {}),
      ...(item.phase !== undefined ? { phase: item.phase } : {}),
    },
  };
}

/** Interdits d'une valeur d'exemple ; `null` si elle est permise. Une valeur vide ne fixe rien : elle est permise. */
function forbiddenValue(type: ObjectTypeDef, persons: Set<string>, key: string, value: unknown): string | null {
  const field = type.fields.find((f) => f.key === key);
  if (!field) return `Le type « ${type.label} » n’a pas de champ « ${key} ».`;
  if (field.formula) return `« ${field.label} » est calculé : il ne se saisit pas.`;
  if (value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) return null;
  if (persons.has(key)) return `« ${field.label} » désigne une personne : un élément de départ n’en nomme aucune (la personne est choisie dans le projet).`;
  if (field.type === 'date') return `« ${field.label} » est une date : un élément de départ ne fixe pas de date (elle dépend de chaque projet).`;
  if (field.type === 'file') return `« ${field.label} » désigne un fichier joint : impossible dans un élément de départ.`;
  if (isLinkField(field)) return `« ${field.label} » désigne un autre élément : impossible dans un élément de départ.`;
  if (field.type === 'url' && typeof value === 'string' && /^mailto:/i.test(value.trim())) return `« ${field.label} » contient une adresse de messagerie : un élément de départ ne nomme personne.`;
  return null;
}

function itemIssues(def: MethodDefinition, item: StarterItemDef, path: string): Issue[] {
  const type = def.objectTypes.find((t) => t.key === item.typeKey);
  if (!type) return [{ path: `${path}.typeKey`, message: `L’élément de départ « ${item.title} » cite un type inconnu : ${item.typeKey}.` }];
  const issues: Issue[] = [];
  const blockingRef = type.fields.find((f) => f.required && isLinkField(f) && !f.formula);
  if (blockingRef) {
    issues.push({ path: `${path}.typeKey`, message: `Le type « ${type.label} » exige une référence (« ${blockingRef.label} ») : il ne peut pas servir d’élément de départ.` });
  }
  if (typeof item.phase === 'string' && !def.phases.some((p) => p.key === item.phase)) {
    issues.push({ path: `${path}.phase`, message: `L’élément de départ « ${item.title} » cite une étape inconnue : ${item.phase}.` });
  }
  if (item.meetingType !== undefined) {
    if (!type.traits.includes('meeting')) {
      issues.push({ path: `${path}.meetingType`, message: `« ${item.title} » n’est pas une réunion : le type de réunion ne s’applique pas.` });
    } else if (!resolveMeetingsConfig(def).config.meetingTypes.some((m) => m.key === item.meetingType)) {
      // Même résolution que `meetings.schedule` : un bloc de réunions invalide ramène au type par défaut.
      issues.push({ path: `${path}.meetingType`, message: `« ${item.title} » cite un type de réunion inconnu : ${item.meetingType}.` });
    }
  }
  const raw = item.fields ?? {};
  const persons = personFields(def, type);
  for (const [key, value] of Object.entries(raw)) {
    const reason = forbiddenValue(type, persons, key, value);
    if (reason) issues.push({ path: `${path}.fields.${key}`, message: reason });
  }
  if (issues.length) return issues;

  // Étapes de `items.create`, dans le même ordre.
  const initial = initialFieldValues(type.fields, raw);
  for (const i of initial.issues) issues.push({ path: `${path}.${i.path ?? 'fields'}`, message: `« ${item.title} » : ${i.message}` });
  const values = applyFormulas(type.fields, initial.values, item.title);
  const asked = new Set(starterFieldsToAsk(def, item).map((f) => f.key));
  const initialState = (type.workflow ? def.workflows.find((w) => w.key === type.workflow) : undefined)?.initial ?? null;
  const missing = missingRequired(type.fields, values, { title: item.title, state: initialState }).filter((i) => !asked.has(i.path!.slice('fields.'.length)));
  for (const i of [...missing, ...dependentIssues(type.fields, values, Object.keys(raw))]) {
    issues.push({ path: `${path}.${i.path ?? 'fields'}`, message: `« ${item.title} » : ${i.message} Donnez une valeur d’exemple, ou retirez l’élément.` });
  }
  if (issues.length) return issues;
  const workflow = type.workflow ? def.workflows.find((w) => w.key === type.workflow) : undefined;
  const state = workflow?.initial ?? null;
  const verifiedLater = new Set((type.rules ?? []).filter((r) => conditionFields(r.condition).some((f) => asked.has(f))).map((r) => `rules.${r.key}`));
  for (const e of evaluateRules(type, { title: item.title, state, fields: values }).errors) {
    if (verifiedLater.has(e.path ?? '')) continue; // dépend d'une valeur demandée à la création : vérifié alors
    issues.push({ path: `${path}.${e.path ?? 'rules'}`, message: `« ${item.title} » ne pourrait pas être créé : contrôle bloquant « ${e.message} ».` });
  }
  return issues;
}

const TYPE_NAMES: Record<string, string> = { string: 'un texte', number: 'un nombre', boolean: 'oui ou non', object: 'un objet', array: 'une liste', record: 'un objet' };

/** Message français d'un problème de structure (les messages du schéma déjà en français sont gardés). */
function frenchMessage(issue: { code: string; message: string; expected?: unknown; keys?: unknown }): string {
  switch (issue.code) {
    case 'invalid_type':
      return `Valeur attendue : ${TYPE_NAMES[String(issue.expected)] ?? String(issue.expected)}.`;
    case 'unrecognized_keys':
      return `Propriété inconnue : ${Array.isArray(issue.keys) ? issue.keys.join(', ') : ''} (faute de frappe ?).`;
    case 'invalid_key':
      return 'Nom court invalide : minuscules, chiffres et « _ », commençant par une lettre.';
    default:
      return /^(Invalid|Too|Unrecognized|Expected)/.test(issue.message) ? 'Valeur invalide.' : issue.message;
  }
}

/**
 * Problèmes du bloc `modules.starter` d'une définition : structure (schéma strict : une propriété inconnue est signalée),
 * clés et éléments en double, puis cohérence de chaque élément avec la méthode. Liste vide si le bloc est absent ou
 * correct. Chemins au format de la validation (`modules.starter.items[0].fields.priorite`).
 */
export function starterBlockIssues(def: MethodDefinition): Issue[] {
  const block = def.modules?.[STARTER_MODULE_ID];
  if (block === undefined) return [];
  const parsed = StarterBlockSchema.safeParse(block);
  if (!parsed.success) {
    return parsed.error.issues.map((i) => ({
      path: [PATH, ...i.path.map((p) => (typeof p === 'number' ? `[${p}]` : String(p)))].join('.').replace(/\.\[/g, '['),
      message: frenchMessage(i as never),
    }));
  }
  const issues: Issue[] = [];
  const keys = new Set<string>();
  const pairs = new Set<string>();
  parsed.data.items.forEach((item, i) => {
    const path = `${PATH}.items[${i}]`;
    if (keys.has(item.key)) issues.push({ path: `${path}.key`, message: `Nom court d’élément de départ en double : ${item.key}.` });
    keys.add(item.key);
    const pair = starterIdentity(item.typeKey, item.title);
    if (pairs.has(pair)) issues.push({ path: `${path}.title`, message: `Élément de départ en double : « ${item.title} » (même type, même titre).` });
    pairs.add(pair);
    issues.push(...itemIssues(def, item, path));
  });
  return issues;
}
