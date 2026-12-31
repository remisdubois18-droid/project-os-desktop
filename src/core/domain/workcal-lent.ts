/**
 * **Copie des jours de travail portée par un prêt** (CAL-i, D-136 Q5 (a), D-177) — domaine pur, sans base ni écran. Une seule fonction pour
 * l'écrivain (`backend/modules/workcal/lent.ts`), l'aperçu « Voir ce qui voyage » et la liste des dates portées chez l'emprunteur :
 *
 * - `namesInProject` : les personnes nommées dans un projet (six sources, une seule règle de comparaison, PD-5) ;
 * - `buildLentCopy` : les lignes de la copie (une pour l'équipe, une par personne nommée qui a des jours) — **des dates seules** : jamais un
 *   compte, une ligne ou une date retirée, qui a écrit ni quand, un motif ;
 * - `parseLentCopy` : lecture **stricte** (une forme refusée rend la copie illisible : « jours non lus », jamais un repli sur les jours de
 *   l'emprunteur) ;
 * - `lentCopySummary` : les dates, à montrer ; `calendarsForProject` : les calendriers à passer à `calendarFor` pour un projet.
 */
import {
  LENT_COPY_DATA_MAX,
  LENT_COPY_NAME_MAX,
  lentPersonCopySchema,
  lentTeamCopySchema,
  type WorkcalPerson,
  type WorkcalProjectCalendar,
  type WorkcalRhythmPeriod,
  type WorkcalSpan,
  type WorkcalState,
  type WorkcalTeam,
  type WorkcalHolidayOff,
  type WorkcalRhythm,
} from '../contracts/api/workcal';
import type { MethodDefinition } from '../contracts/method';
import { resolveFinanceConfig } from '../finance/config';
import type { ButtonSpec } from './automation-steps';
import { PROJECT_DAYS_UNREADABLE, withProjectDays } from './workcal-project';
import { calendarFor, calendarsOf, normalizeName, personNamed, type WorkcalCalendars } from './workcal-resolve';

/** Ligne de la copie telle que la base la range (sans son identifiant, tiré à l'écriture). */
export interface LentCopyRow {
  kind: 'team' | 'person';
  name: string | null;
  data: string;
}

/** La copie est illisible : le message est une phrase, montrable. */
export class LentCopyError extends Error {
  constructor(message = 'Les jours de travail portés par ce prêt ne se lisent pas.') {
    super(message);
    this.name = 'LentCopyError';
  }
}

/**
 * Identifiant d'une ligne de copie : un UUID **aléatoire** de version 4. Jamais `newId()` (UUID v7, 48 bits d'horodatage : il dirait la date de la
 * copie), jamais un identifiant tiré du nom.
 */
export function newCopyId(): string {
  return globalThis.crypto.randomUUID();
}

/* ------------------------------------------------------------------ Personnes nommées dans le projet -------- */

export interface NamesInput {
  definition: MethodDefinition;
  /** Tous les éléments du projet, archivés **et à la corbeille** compris (un élément se restaure, D-64). */
  items: readonly { typeKey: string; fields: Readonly<Record<string, unknown>> }[];
  /** Modèles de carte non archivés. */
  cardTemplates: readonly { typeKey: string; fields: Readonly<Record<string, unknown>> }[];
  /** Boutons non archivés (déjà lus). */
  buttons: readonly Pick<ButtonSpec, 'steps'>[];
}

/**
 * Les personnes nommées dans le projet (D-136 Q5 (a)), noms normalisés (PD-5), sans doublon, rangés. Six sources :
 * 1. les valeurs de tout champ `person` des éléments ; 2. la valeur du champ du rôle `assignee` de chaque type, quel que soit son type ;
 * 3. ces mêmes champs dans les modèles de carte ; 4. les étapes `assignee` nommées des boutons ; 5. la valeur par défaut de ces champs ;
 * 6. la ressource de la charge (`resourceField ?? assignee` des types de `workload`), valeur et valeur par défaut. Les champs « personne » de la
 * fiche du projet ne servent à aucun compte.
 */
export function namesInProject(input: NamesInput): string[] {
  const def = input.definition;
  const found = new Set<string>();
  const add = (v: unknown): void => {
    if (typeof v === 'string') {
      const n = normalizeName(v);
      if (n !== '') found.add(n);
    } else if (Array.isArray(v)) for (const x of v) add(x);
  };
  const resource = new Map<string, string>();
  for (const cfg of resolveFinanceConfig(def).config?.workload?.types ?? []) {
    const type = def.objectTypes.find((t) => t.key === cfg.typeKey);
    const key = cfg.resourceField ?? type?.roles?.assignee;
    if (type && key) resource.set(type.key, key);
  }
  const keysOf = (typeKey: string): string[] => {
    const type = def.objectTypes.find((t) => t.key === typeKey);
    if (!type) return [];
    const keys = new Set<string>(type.fields.filter((f) => f.type === 'person').map((f) => f.key));
    if (type.roles?.assignee) keys.add(type.roles.assignee);
    const r = resource.get(type.key);
    if (r) keys.add(r);
    return [...keys];
  };
  for (const it of [...input.items, ...input.cardTemplates]) for (const key of keysOf(it.typeKey)) add(it.fields[key]);
  for (const type of def.objectTypes) for (const key of keysOf(type.key)) add(type.fields.find((f) => f.key === key)?.defaultValue);
  for (const b of input.buttons) for (const step of b.steps) if (step.kind === 'assignee' && step.who === 'person') add(step.name);
  return [...found].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/* ------------------------------------------------------------------ Construire et lire la copie ------------ */

const personDays = (p: Pick<WorkcalPerson, 'rhythms' | 'off' | 'worked'>): boolean => p.rhythms.length + p.off.length + p.worked.length > 0;

/**
 * Lignes de la copie : l'équipe (toujours), puis chaque personne **nommée** qui a des jours chez le prêteur ; entre homonymes, l'ancienne fiche
 * rattachée à un compte l'emporte, comme dans `calendarFor`. Aucune ligne ni date retirée n'y entre (`source.people` ne porte que des dates actives), aucun compte, aucun auteur ni horodatage.
 */
export function buildLentCopy(source: { team: WorkcalTeam; people: readonly WorkcalPerson[] }, names: readonly string[]): LentCopyRow[] {
  const t = source.team;
  const rows: LentCopyRow[] = [
    {
      kind: 'team',
      name: null,
      data: JSON.stringify({ source: t.source, rhythm: t.rhythm, rhythms: t.rhythms ?? [], closed: t.closed, worked: t.worked, alsaceMoselle: t.alsaceMoselle, holidaysOff: t.holidaysOff }),
    },
  ];
  for (const name of [...new Set(names.map(normalizeName).filter((n) => n !== ''))].sort()) {
    const chosen = personNamed(source.people, name);
    if (!chosen || !personDays(chosen)) continue;
    // Le nom écrit dans le projet : c'est lui que l'emprunteur cherchera, même s'il est une autre écriture de la personne.
    rows.push({ kind: 'person', name, data: JSON.stringify({ rhythms: chosen.rhythms, off: chosen.off, worked: chosen.worked }) });
  }
  return rows;
}

function readJson(data: string): unknown {
  if (data.length > LENT_COPY_DATA_MAX) throw new LentCopyError();
  try {
    return JSON.parse(data);
  } catch {
    throw new LentCopyError();
  }
}

/**
 * Lecture **stricte** de la copie : une ligne d'équipe, au plus une ligne par nom, schémas stricts (un champ inconnu, une date hors de 2000 à 2999,
 * un rythme vide, un nom de plus de 500 signes ou des données trop longues rendent la copie illisible). Lève `LentCopyError`.
 */
export function parseLentCopy(rows: readonly LentCopyRow[]): WorkcalProjectCalendar {
  const teamRows = rows.filter((r) => r.kind === 'team');
  if (teamRows.length !== 1 || teamRows[0]!.name !== null) throw new LentCopyError();
  const parsedTeam = lentTeamCopySchema.safeParse(readJson(teamRows[0]!.data));
  if (!parsedTeam.success) throw new LentCopyError();
  const team: WorkcalTeam = { ...parsedTeam.data, rhythms: parsedTeam.data.rhythms, updatedAt: null, updatedBy: null };
  const people: WorkcalPerson[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    if (r.kind === 'team') continue;
    const name = r.name === null ? '' : normalizeName(r.name);
    if (r.kind !== 'person' || name === '' || name.length > LENT_COPY_NAME_MAX || seen.has(name)) throw new LentCopyError();
    seen.add(name);
    const parsed = lentPersonCopySchema.safeParse(readJson(r.data));
    if (!parsed.success) throw new LentCopyError();
    const last = parsed.data.rhythms.length === 0 ? null : parsed.data.rhythms[parsed.data.rhythms.length - 1]!.rhythm;
    people.push({ name, account: null, rhythm: last, rhythms: parsed.data.rhythms, off: parsed.data.off, worked: parsed.data.worked });
  }
  const copy: WorkcalProjectCalendar = { team, people };
  // Le noyau juge ce qu'il compterait : un rythme vide ou une période incohérente est « illisible », jamais un calendrier deviné. Les lecteurs
  // comptent avec l'équipe portée comme base quelle que soit sa marque (`calendarsForProject`) : elle est jugée de même, « départ » compris.
  try {
    calendarFor(null, { team: null, people: [], project: copy });
    for (const p of people) calendarFor(p.name, { team: null, people: [], project: copy });
  } catch {
    throw new LentCopyError();
  }
  return copy;
}

/* ------------------------------------------------------------------ Résumé, calendrier d'un projet ---------- */

/** Les dates qui voyagent (ou qui ont voyagé), à montrer : mêmes données que la copie, sans rien de plus. */
export interface LentCopySummary {
  team: { source: WorkcalTeam['source']; rhythm: WorkcalRhythm | null; rhythms: WorkcalRhythmPeriod[]; closed: WorkcalSpan[]; worked: WorkcalSpan[]; alsaceMoselle: boolean; holidaysOff: WorkcalHolidayOff[] };
  people: { name: string; rhythms: WorkcalRhythmPeriod[]; off: WorkcalSpan[]; worked: WorkcalSpan[] }[];
}

export function lentCopySummary(copy: WorkcalProjectCalendar): LentCopySummary {
  const t = copy.team;
  return {
    team: { source: t.source, rhythm: t.rhythm, rhythms: t.rhythms ?? [], closed: t.closed, worked: t.worked, alsaceMoselle: t.alsaceMoselle, holidaysOff: t.holidaysOff },
    people: copy.people.map((p) => ({ name: p.name, rhythms: p.rhythms, off: p.off, worked: p.worked })),
  };
}

/**
 * Calendriers à passer à `calendarFor` pour **un projet** (même règle que le serveur) :
 * - entrée lisible : l'équipe de l'emprunteur reste la base commune, mais **ses personnes ne servent pas** (`people` vide) et le calendrier porté sert
 *   (« Marie compte alors comme Paul ») ;
 * - entrée `null` (copie illisible) : `LentCopyError` — « jours non lus », jamais un repli sur les jours de l'emprunteur ;
 * - pas d'entrée : les calendriers communs ;
 * - jours propres au projet (D-1367) : posés par-dessus, prêt ou non ; illisibles, `LentCopyError` aussi.
 */
export function calendarsForProject(state: ProjectDaysState, projectId: string): WorkcalCalendars {
  const entry = state.carried?.find((c) => c.projectId === projectId);
  if (entry?.calendar === null) throw new LentCopyError();
  const base = entry ? calendarsOf({ team: state.team, people: [], project: entry.calendar }) : calendarsOf(state);
  const own = state.projects?.find((p) => p.projectId === projectId);
  if (!own) return base;
  if (own.days === null) throw new LentCopyError(PROJECT_DAYS_UNREADABLE);
  return withProjectDays(base, own.days);
}

type ProjectDaysState = Pick<WorkcalState, 'team' | 'people' | 'project' | 'carried' | 'projects'>;

/** Projets qui ne se comptent pas avec les jours communs : tenus par un prêt, ou avec leurs propres jours. */
export const projectsWithDays = (state: Pick<WorkcalState, 'carried' | 'projects'>): string[] => [...new Set([...(state.carried ?? []), ...(state.projects ?? [])].map((p) => p.projectId))];
