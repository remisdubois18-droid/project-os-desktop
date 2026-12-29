/**
 * Modèle de projet (D-695 ; UC-04, UC-05) : ce qu'il contient, et ce qui le rend lisible. Noyau pur, sans base ni horloge.
 *
 * Un modèle ne porte **ni date ni nom de personne** :
 * - un jour est un **nombre de jours de travail depuis le début du projet** (0 = le jour du début, montré « Jour 1 » ; négatif : avant) ;
 * - une personne est un **rôle**, défini dans le modèle, attribué à la création du projet.
 * Il ne porte pas non plus d'identifiant de projet ou d'élément : ses éléments se citent entre eux par leur clé (`e1`, `e2`…).
 *
 * Il cite la méthode d'où il vient et garde les clés de cette méthode. La méthode peut changer ensuite : `fitTemplate` (`apply.ts`) dit alors ce
 * qui ne va plus, sans jamais changer le modèle. Le contenu est validé à l'écriture et à la lecture : il peut venir d'un autre poste.
 */
import { z } from 'zod';
import { CHECKLIST_TEXT_MAX } from '../contracts/api/checklists';
import { fieldValuesSchema } from '../contracts/api/common';
import { DEPENDENCY_TYPES } from '../contracts/entities';
import { PosError } from '../contracts/errors';
import { keySchema } from '../contracts/method';
import { CHECKLIST_LIST_TITLE_MAX, CHECKLIST_MAX_LISTS } from '../domain/checklist-lists';
import { cycleMembers } from '../domain/critical-path';
import { LABEL_NAME_MAX } from '../domain/labels';
import { LAG_MAX, LAG_MIN } from '../domain/link-timing';
import { PROJECT_COPY_ITEMS_MAX } from '../domain/project-copy';
import { CONSTRAINT_TYPES, needsDate } from '../domain/task-constraint';
import { RUNSHEET_DURATION_MAX, RUNSHEET_KIND_LABELS, RUNSHEET_OFFSET_MAX, RUNSHEET_STEP_KINDS, RUNSHEET_STEPS_MAX, RUNSHEET_TEXT_MAX, RUNSHEET_TITLE_MAX, RUNSHEET_TRACK_LABELS, RUNSHEET_TRACKS, RUNSHEETS_PER_PROJECT_MAX } from '../runsheets/model';
import { REFERENCES_MAX } from '../domain/link-fields';

export const PROJECT_TEMPLATE_TITLE_MAX = 200;
export const PROJECT_TEMPLATE_ITEMS_MAX = PROJECT_COPY_ITEMS_MAX;
export const PROJECT_TEMPLATE_ROLES_MAX = 50;
export const PROJECT_TEMPLATE_ROLE_LABEL_MAX = 80;
export const PROJECT_TEMPLATE_LINKS_MAX = 2000;
/** Un modèle voyage d'un seul tenant dans l'équipe, comme un modèle de schéma. */
export const PROJECT_TEMPLATE_MAX_BYTES = 2 * 1024 * 1024;
/** Jours de travail depuis le début : dix ans et plus, dans un sens ou dans l'autre. */
export const PROJECT_TEMPLATE_DAY_MAX = 3000;

/** Clé d'une méthode (type, champ, étape, option) : la forme est celle de la méthode, la méthode dit si elle existe. */
const methodKey = z.string().min(1).max(200).regex(/^[A-Za-z0-9_.-]+$/).refine((k) => k !== '__proto__');
const localKey = z.string().regex(/^[a-z][a-z0-9]{0,15}$/);
const day = z.number().int().min(-PROJECT_TEMPLATE_DAY_MAX).max(PROJECT_TEMPLATE_DAY_MAX);
const daysSchema = z.record(methodKey, day);
const peopleSchema = z.record(methodKey, z.array(localKey).min(1).max(PROJECT_TEMPLATE_ROLES_MAX));

export const projectTemplateItemSchema = z.strictObject({
  key: localKey,
  typeKey: methodKey,
  title: z.string().trim().min(1, 'Chaque élément a un titre.').max(500),
  /** Champs saisis, sans date, sans personne et sans lien vers un élément. */
  fields: fieldValuesSchema,
  days: daysSchema,
  people: peopleSchema,
  /** Champs « lien vers un élément » : clé d'un autre élément du modèle. */
  refs: z.record(methodKey, z.union([localKey, z.array(localKey).min(1).max(REFERENCES_MAX)])),
  phase: methodKey.nullable(),
  methodElement: keySchema.max(64).optional(),
  parent: localKey.optional(),
  scheduling: z.strictObject({ constraint: z.strictObject({ type: z.enum(CONSTRAINT_TYPES), day: day.nullable() }).nullable(), deadline: day.nullable() }).optional(),
  coverColor: z.string().regex(/^[a-z]{1,20}$/).optional(),
  labels: z.array(z.string().min(1).max(LABEL_NAME_MAX)).max(200),
  lists: z.array(z.strictObject({
    title: z.string().min(1).max(CHECKLIST_LIST_TITLE_MAX),
    entries: z.array(z.strictObject({ text: z.string().min(1).max(CHECKLIST_TEXT_MAX), role: localKey.optional(), day: day.optional() })).max(1000),
  })).max(CHECKLIST_MAX_LISTS),
});

export const projectTemplateSchema = z.strictObject({
  schemaVersion: z.literal(1),
  methodKey: z.string().min(1).max(120),
  methodVersion: z.string().min(1).max(32),
  methodName: z.string().min(1).max(200),
  description: z.string().max(10000),
  projectFields: fieldValuesSchema,
  projectDays: daysSchema,
  projectPeople: peopleSchema,
  roles: z.array(z.strictObject({ key: localKey, label: z.string().trim().min(1, 'Chaque rôle a un nom.').max(PROJECT_TEMPLATE_ROLE_LABEL_MAX) })).max(PROJECT_TEMPLATE_ROLES_MAX, `Un modèle a ${PROJECT_TEMPLATE_ROLES_MAX} rôles au plus.`),
  /** Rôle de projet de la méthode (chef de projet, commanditaire…) tenu par un rôle du modèle. */
  methodRoles: z.record(z.string().min(1).max(64).refine((k) => k !== '__proto__'), localKey),
  labels: z.array(z.strictObject({ name: z.string().min(1).max(LABEL_NAME_MAX), color: z.string().regex(/^[a-z]{1,20}$/) })).max(200),
  /** Fin prévue des étapes. */
  phases: z.array(z.strictObject({ phaseKey: methodKey, day })).max(200),
  items: z.array(projectTemplateItemSchema).max(PROJECT_TEMPLATE_ITEMS_MAX, `Un modèle a ${PROJECT_TEMPLATE_ITEMS_MAX} éléments au plus.`),
  /** Dépendances : `from` dépend de `to`. */
  links: z.array(z.strictObject({ from: localKey, to: localKey, type: z.enum(DEPENDENCY_TYPES).optional(), lag: z.number().int().min(LAG_MIN).max(LAG_MAX).optional() })).max(PROJECT_TEMPLATE_LINKS_MAX),
  /** Déroulés heure par heure (D-861) : un jour du modèle, une heure du lieu, un rôle par étape. Absent : aucun, comme avant la 0.10.8. */
  runsheets: z.array(z.strictObject({
    title: z.string().trim().min(1, 'Chaque déroulé a un nom.').max(RUNSHEET_TITLE_MAX),
    notes: z.string().max(RUNSHEET_TEXT_MAX),
    item: localKey.optional(),
    day,
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    steps: z.array(z.strictObject({
      track: z.enum(RUNSHEET_TRACKS),
      kind: z.enum(RUNSHEET_STEP_KINDS),
      title: z.string().trim().min(1, 'Chaque étape d’un déroulé a un nom.').max(RUNSHEET_TITLE_MAX),
      details: z.string().max(RUNSHEET_TEXT_MAX),
      role: localKey.optional(),
      offsetMin: z.number().int().min(0).max(RUNSHEET_OFFSET_MAX),
      durationMin: z.number().int().min(0).max(RUNSHEET_DURATION_MAX),
    }).refine((s) => s.track !== 'back' || s.kind !== 'gate')).max(RUNSHEET_STEPS_MAX),
  })).min(1).max(RUNSHEETS_PER_PROJECT_MAX).optional(),
});

export type ProjectTemplateContent = z.infer<typeof projectTemplateSchema>;
export type ProjectTemplateItem = z.infer<typeof projectTemplateItemSchema>;
export type ProjectTemplateRole = ProjectTemplateContent['roles'][number];
export type ProjectTemplateRunsheet = NonNullable<ProjectTemplateContent['runsheets']>[number];
export type ProjectTemplateLink = ProjectTemplateContent['links'][number];

const BROKEN = 'Ce modèle de projet est abîmé';

/** Ce qui ne se tient pas dans un contenu bien formé ; `null` : tout va. */
function incoherence(t: ProjectTemplateContent): string | null {
  const items = new Set(t.items.map((i) => i.key));
  if (items.size !== t.items.length) return 'deux éléments ont la même clé.';
  const roles = new Set(t.roles.map((r) => r.key));
  if (roles.size !== t.roles.length) return 'deux rôles ont la même clé.';
  const cited = [...Object.values(t.projectPeople).flat(), ...Object.values(t.methodRoles), ...t.items.flatMap((i) => [...Object.values(i.people).flat(), ...i.lists.flatMap((l) => l.entries.flatMap((e) => (e.role ? [e.role] : [])))]), ...(t.runsheets ?? []).flatMap((r) => r.steps.flatMap((s) => (s.role ? [s.role] : [])))];
  if (cited.some((r) => !roles.has(r))) return 'un rôle cité n’existe pas.';
  const labels = new Set(t.labels.map((l) => l.name));
  if (new Set(t.phases.map((p) => p.phaseKey)).size !== t.phases.length) return 'une étape a deux fins prévues.';
  if (t.runsheets?.some((r) => r.item !== undefined && !items.has(r.item))) return 'un déroulé cite un élément qui n’existe pas.';
  const parents = new Map<string, string[]>();
  for (const i of t.items) {
    if (i.parent !== undefined) {
      if (!items.has(i.parent)) return `« ${i.title} » est rangé dans un élément qui n’existe pas.`;
      parents.set(i.key, [i.parent]);
    }
    if (Object.values(i.refs).flat().some((k) => !items.has(k))) return `« ${i.title} » cite un élément qui n’existe pas.`;
    if (i.labels.some((l) => !labels.has(l))) return `« ${i.title} » porte une étiquette qui n’existe pas.`;
    const c = i.scheduling?.constraint;
    if (c && needsDate(c.type) !== (c.day !== null)) return `la contrainte de « ${i.title} » n’est pas complète.`;
  }
  if (cycleMembers([...items], parents).size > 0) return 'un élément est rangé dans lui-même.';
  const seen = new Set<string>();
  const succ = new Map<string, string[]>();
  for (const l of t.links) {
    if (!items.has(l.from) || !items.has(l.to) || l.from === l.to) return 'un enchaînement cite un élément qui n’existe pas.';
    const pair = `${l.from} ${l.to}`;
    if (seen.has(pair)) return 'deux enchaînements relient les mêmes éléments.';
    seen.add(pair);
    succ.set(l.to, [...(succ.get(l.to) ?? []), l.from]);
  }
  if (cycleMembers([...items], succ).size > 0) return LINK_LOOP;
  return null;
}

export const LINK_LOOP = 'des tâches s’attendent les unes les autres.';

/** Contenu vérifié ; lève `VALIDATION` avec une phrase lisible. */
export function checkProjectTemplate(value: unknown): ProjectTemplateContent {
  const parsed = projectTemplateSchema.safeParse(value);
  if (!parsed.success) {
    const said = parsed.error.issues[0]?.message ?? '';
    // Seules nos phrases sont montrées ; celles de la bibliothèque sont en anglais.
    throw new PosError('VALIDATION', /^(Chaque|Un modèle|Trop de)/.test(said) ? said : `${BROKEN} : son contenu n’a pas la forme attendue.`);
  }
  const wrong = incoherence(parsed.data);
  if (wrong) throw new PosError('VALIDATION', `${BROKEN} : ${wrong}`);
  return parsed.data;
}

/** Lit un contenu enregistré ou reçu d'un collègue. */
export function parseProjectTemplate(text: string): ProjectTemplateContent {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new PosError('VALIDATION', `${BROKEN} : son contenu ne se lit pas.`);
  }
  return checkProjectTemplate(value);
}

/** Modèle prêt à ranger. */
export function encodeProjectTemplate(value: unknown): { content: ProjectTemplateContent; text: string } {
  const content = checkProjectTemplate(value);
  const text = JSON.stringify(content);
  if (new TextEncoder().encode(text).byteLength > PROJECT_TEMPLATE_MAX_BYTES) {
    throw new PosError('VALIDATION', `Ce modèle de projet est trop lourd (${PROJECT_TEMPLATE_MAX_BYTES / 1024 / 1024} Mio au plus). Raccourcissez des textes ou retirez des éléments, puis recommencez.`);
  }
  return { content, text };
}

/** Modèle vide pour une méthode : aucun élément, aucun rôle. */
export function emptyProjectTemplate(method: { key: string; version: string; name: string }): ProjectTemplateContent {
  return { schemaVersion: 1, methodKey: method.key, methodVersion: method.version, methodName: method.name, description: '', projectFields: {}, projectDays: {}, projectPeople: {}, roles: [], methodRoles: {}, labels: [], phases: [], items: [], links: [] };
}

/** « Jour 1 » est le jour du début. */
export const dayLabel = (n: number): string => (n >= 0 ? `Jour ${n + 1}` : `${-n} ${n === -1 ? 'jour' : 'jours'} avant le début`);

/** Rôles et éléments d'un modèle, en texte : ce que montre une saisie à vérifier dans l'équipe. */
export function projectTemplateOutline(t: ProjectTemplateContent): string {
  const role = new Map(t.roles.map((r) => [r.key, r.label]));
  const title = new Map(t.items.map((i) => [i.key, i.title]));
  const lines = t.items.map((i) => {
    const days = Object.values(i.days);
    const [first, last] = [Math.min(...days), Math.max(...days)];
    const held = [...new Set(Object.values(i.people).flat())].map((r) => role.get(r)).join(', ');
    const after = t.links.filter((l) => l.from === i.key).map((l) => `${title.get(l.to)}${l.lag ? ` (délai de ${l.lag} j)` : ''}`).join(', ');
    return [i.title, i.parent !== undefined && `dans ${title.get(i.parent)}`, days.length > 0 && (first === last ? dayLabel(first) : `${dayLabel(first)} à ${dayLabel(last)}`), held, after && `après ${after}`].filter(Boolean).join(' — ');
  });
  // Le reste, pour que deux versions qui ne diffèrent que là ne paraissent pas identiques.
  const texts = (v: unknown): string[] => (typeof v === 'string' ? [v] : typeof v === 'number' ? [String(v)] : Array.isArray(v) ? v.flatMap(texts) : v !== null && typeof v === 'object' ? Object.values(v).flatMap(texts) : []);
  const more = t.items.flatMap((i) => {
    const said = [...texts(i.fields), ...i.lists.flatMap((l) => l.entries.map((e) => e.text))].filter(Boolean);
    return said.length > 0 ? [`${i.title} : ${said.join(' ; ')}`] : [];
  });
  more.push(...(t.runsheets ?? []).map((r) => `Déroulé ${r.title} : ${[`${dayLabel(r.day)} à ${r.time}`, r.item !== undefined && `pour ${title.get(r.item)}`, r.notes, ...r.steps.map((s) => [`${s.offsetMin} min`, s.title, `${s.durationMin} min`, s.track === 'back' && RUNSHEET_TRACK_LABELS.back, s.kind === 'gate' && RUNSHEET_KIND_LABELS.gate, s.role && role.get(s.role), s.details].filter(Boolean).join(', '))].filter(Boolean).join(' ; ')}`));
  const ends = t.phases.map((p) => `${p.phaseKey} ${dayLabel(p.day)}`);
  const sheet = [t.description, ...texts(t.projectFields)].filter(Boolean);
  lines.push(...(ends.length > 0 ? [`Fins d’étape : ${ends.join(', ')}`] : []), ...more, ...(sheet.length > 0 ? [`Fiche du projet : ${sheet.join(' ; ')}`] : []));
  return [...(t.roles.length > 0 ? [`Rôles : ${t.roles.map((r) => r.label).join(', ')}`] : []), ...lines].join('\n');
}

/** Clé libre suivante (`e12`, `r3`). */
export function nextKey(prefix: 'e' | 'r', used: Iterable<string>): string {
  let max = 0;
  for (const k of used) if (k.startsWith(prefix) && /^\d+$/.test(k.slice(1))) max = Math.max(max, Number(k.slice(1)));
  return `${prefix}${max + 1}`;
}
