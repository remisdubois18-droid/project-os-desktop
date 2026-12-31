/**
 * Lecture des plannings `.mpp` de Microsoft Project (chantier IMP-MPP, UC-06) : enveloppe stricte du résultat de la
 * passerelle Java (MPXJ non modifié, composant facultatif préparé par `npm run prepare:mpp`) et table d'import.
 *
 * Reprise (CH-12) : la table des tâches est celle du XML de projet (`mspdiTaskTable`, mêmes colonnes, mêmes bornes et
 * mêmes coupures signalées), complétée de deux colonnes propres au `.mpp` qui gardent le **type** et le **décalage** de
 * chaque lien, dans l'ordre de la colonne « Prédécesseurs ». La table des ressources est celle du XML de projet.
 * Rien n'est calculé au-delà du fichier : durées en heures converties par MPXJ avec les réglages du projet (heures par
 * jour…), comme Microsoft Project les écrit en XML ; aucun calendrier appliqué aux dates.
 */
import { z } from 'zod';
import { PosError } from '../contracts/errors';
import type { CsvTable } from './csv';
import { joinBounded, PLANNING_LIMITS, type PlanningLimits } from './mpx';
import { mspdiResourceTable, mspdiTaskTable, type MspdiProject } from './mspdi';
import { stopsBetween } from './mspdi-calendars';
import { mppLagDays } from './planning-links';

/** Borne du fichier de résultat lu, en octets ; la passerelle applique la même borne en octets UTF-8 (relance 1). */
export const MPP_MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
export const MPP_ENGINE_VERSION = '16.11.0';
export const MPP_FILE_FORMATS = ['MPP8', 'MPP9', 'MPP12', 'MPP14'] as const;
export const MPP_LAG_UNITS = ['m', 'h', 'd', 'w', 'mo', 'y', '%', 'em', 'eh', 'ed', 'ew', 'emo', 'ey', 'e%'] as const;

const text = (max: number) => z.string().max(max);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();
const time = z.string().regex(/^\d{2}:\d{2}$/);
const link = z.strictObject({ uid: text(20).min(1), type: z.enum(['FS', 'SS', 'FF', 'SF']), lag: z.number().finite(), lagUnit: z.enum(MPP_LAG_UNITS) });
const stamp = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
const assignment = z.strictObject({ name: text(1000), thing: z.boolean(), units: z.number().finite().nullable(), work: z.number().finite().nullable() });
const task = z.strictObject({
  uid: text(20).min(1), id: text(20), name: text(100_001), outlineLevel: z.number().int().min(0).max(1000).nullable(),
  outlineNumber: text(1000), wbs: text(1000), start: date, finish: date, durationHours: z.number().finite().nullable(),
  milestone: z.boolean(), summary: z.boolean(), percentComplete: z.number().finite().nullable(), notes: text(100_001),
  predecessors: z.array(link).max(10_000), resourceNames: z.array(text(1000)).max(10_000),
  // D-1236 : absents d'un lecteur préparé avant (heures, tâche désactivée, durée en temps écoulé).
  startTime: time.optional(), finishTime: time.optional(), active: z.boolean().optional(), elapsed: z.boolean().optional(),
  // D-1525, D-1526 : absents d'un lecteur préparé avant (affectations, périodes travaillées d'une tâche interrompue).
  assignments: z.array(assignment).max(10_000).optional(), worked: z.array(z.strictObject({ from: stamp, to: stamp })).max(10_000).optional(),
});
const resource = z.strictObject({ uid: text(20).min(1), id: text(20), name: text(100_001), initials: text(1000), group: text(1000), email: text(1000) });
const resultSchema = z.strictObject({
  protocol: z.literal(1), engineVersion: z.literal(MPP_ENGINE_VERSION), fileFormat: z.enum(MPP_FILE_FORMATS),
  application: text(200), name: text(100_001), title: text(100_001),
  tasks: z.array(task).max(50_001), resources: z.array(resource).max(50_001),
  more: z.strictObject({ tasks: z.boolean(), resources: z.boolean() }),
});
export const mppFailureSchema = z.strictObject({ protocol: z.literal(1), error: z.strictObject({ code: z.string().min(1).max(80), message: z.string().min(1).max(2000) }) });
export type MppResult = z.infer<typeof resultSchema>;

/** Refus explicites de la passerelle, avec la conduite à tenir ; le texte vient d'ici, jamais du composant. */
export const MPP_REFUSALS: Readonly<Record<string, string>> = {
  PASSWORD_PROTECTED: 'Ce planning .mpp est protégé par un mot de passe : Project OS ne lit pas un fichier protégé et ne contourne jamais la protection. Enregistrez une copie sans mot de passe depuis l’outil de planification, ou enregistrez-le en XML de projet.',
  UNKNOWN_VERSION: 'Version de fichier .mpp inconnue du lecteur (formats lus : Project 98 à Project 2019 et suivants, MPP8, MPP9, MPP12, MPP14) : enregistrez le planning en XML de projet depuis l’outil de planification, puis importez ce fichier.',
  NOT_MPP: 'Ce fichier .mpp n’est pas pris en charge : ce n’est pas un planning Microsoft Project lisible. Vérifiez le fichier, ou enregistrez le planning en XML de projet ou en MPX depuis l’outil de planification.',
  TOO_LARGE: 'Ce planning .mpp produit trop de données pour un import (résultat de plus de 64 Mio) : enregistrez une partie du planning, ou exportez-le en XML de projet.',
  MEMORY: 'Mémoire insuffisante pour lire ce planning .mpp (lecteur limité à 256 Mio). Aucune donnée n’est importée.',
  READ_FAILED: 'Le planning .mpp n’a pas pu être lu (fichier endommagé ou contenu non pris en charge). Aucune donnée n’est importée ; enregistrez-le en XML de projet depuis l’outil de planification.',
};

const invalid = (): never => { throw new PosError('VALIDATION', 'Le lecteur .mpp a fourni un résultat incohérent. Rien n’est importé.', { reason: 'PROTOCOL_INVALID' }); };

/** Résultat de la passerelle validé (forme stricte, identifiants uniques) ; un refus devient une `PosError` lisible. */
export function parseMppResult(value: unknown): MppResult {
  const failure = mppFailureSchema.safeParse(value);
  if (failure.success) {
    const code = failure.data.error.code;
    throw new PosError('VALIDATION', MPP_REFUSALS[code] ?? MPP_REFUSALS['READ_FAILED']!, { reason: code });
  }
  const read = resultSchema.safeParse(value);
  if (!read.success) return invalid();
  const r = read.data;
  if (new Set(r.tasks.map((t) => t.uid)).size !== r.tasks.length || new Set(r.resources.map((x) => x.uid)).size !== r.resources.length) return invalid();
  return r;
}

const UNITS: Readonly<Record<(typeof MPP_LAG_UNITS)[number], string>> = {
  m: 'min', h: 'h', d: 'j', w: 'sem', mo: 'mois', y: 'an', '%': '%',
  em: 'min écoulées', eh: 'h écoulées', ed: 'j écoulés', ew: 'sem écoulées', emo: 'mois écoulés', ey: 'an écoulé', 'e%': '% écoulé',
};

/** Décalage d'un lien tel que le fichier le donne (valeur et unité, jamais converti) : « +1 j », « -2 h », « 0 j ». */
export function mppLag(value: number, unit: (typeof MPP_LAG_UNITS)[number]): string {
  const n = value.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  return `${value > 0 ? '+' : ''}${n} ${UNITS[unit]}`;
}

/** Tâche arrêtée puis reprise, d'après ses périodes travaillées (D-1526). */
function interruptedIn(worked: { from: string; to: string }[] | undefined): Pick<MspdiProject['tasks'][number], 'interrupted'> {
  const stops = stopsBetween(worked ?? []);
  return stops?.length ? { interrupted: { stops } } : {};
}

/** Projet au modèle du XML de projet, pour reprendre ses tables. */
export function mppAsMspdi(r: MppResult): MspdiProject {
  return {
    name: r.name, title: r.title,
    tasks: r.tasks.map(({ active, elapsed, startTime, finishTime, assignments, worked, ...t }) => ({
      ...t,
      // Le lecteur donne la part de temps sur 100, le XML de projet sur 1.
      ...(assignments?.length ? { assignments: assignments.map((a) => ({ ...a, units: a.units === null ? null : a.units / 100 })) } : {}),
      ...interruptedIn(worked),
      predecessors: t.predecessors.map((l) => ({ uid: l.uid, type: l.type })),
      ...(startTime ? { startTime } : {}),
      ...(finishTime ? { finishTime } : {}),
      ...(active === false ? { inactive: true as const } : {}),
      ...(elapsed ? { elapsed: true as const } : {}),
    })),
    resources: r.resources, issues: [], cut: [],
  };
}

export const MPP_LINK_HEADERS = ['Types des liens', 'Décalages des liens'] as const;

/** Table des tâches : celle du XML de projet plus le type et le décalage de chaque lien (même ordre que « Prédécesseurs »). */
export function mppTaskTable(r: MppResult, limits: Readonly<PlanningLimits> = PLANNING_LIMITS): CsvTable & { cut: string[] } {
  const project = mppAsMspdi(r);
  const base = mspdiTaskTable(project, limits);
  const issues = [...base.issues];
  const rows = base.rows.map((row) => {
    const t = r.tasks[row.line - 1]!;
    const where = `Tâche ${t.id || t.uid}`;
    const list = (parts: string[], what: string) => joinBounded(parts, ';', limits.maxValueChars, (n) => {
      const message = `${where} : liste des ${what} (${n} éléments) coupée à ${limits.maxValueChars} caractères.`;
      issues.push({ line: row.line, message });
      project.cut.push(message);
    });
    return { ...row, cells: [...row.cells, list(t.predecessors.map((l) => l.type), 'types de liens'), list(t.predecessors.map((l) => mppLag(l.lag, l.lagUnit)), 'décalages de liens')] };
  });
  // D-424 : décalage du lien converti en jours de travail (unités écoulées, années et pourcentages : non lus). Le lecteur ne fournit pas la
  // durée du jour du projet : heures et minutes comptées en jours de 8 h (limite écrite dans D-424).
  const planningLinks = base.planningLinks?.map((links, i) => {
    const t = r.tasks[i]!;
    return { ...links, predecessors: links.predecessors.map((l, k) => {
      const src = t.predecessors[k]!;
      return { ...l, lagDays: src.lag === 0 ? 0 : mppLagDays(src.lag, src.lagUnit), raw: `${l.raw}${src.lag === 0 ? '' : mppLag(src.lag, src.lagUnit).replace(/ /g, '')}` };
    }) };
  });
  return { headers: [...base.headers, ...MPP_LINK_HEADERS], headerLine: 0, rows, emptyLines: 0, issues, cut: project.cut, ...(planningLinks ? { planningLinks } : {}), ...(base.planningPeople ? { planningPeople: base.planningPeople } : {}), ...(base.planningMarks ? { planningMarks: base.planningMarks } : {}), ...(base.planningHalves ? { planningHalves: base.planningHalves } : {}) };
}

/** Table des ressources (celle du XML de projet). */
export function mppResourceTable(r: MppResult): CsvTable {
  return mspdiResourceTable(mppAsMspdi(r));
}
