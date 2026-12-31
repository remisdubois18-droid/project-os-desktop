/**
 * Modèles de projet, côté lectures et écritures (D-695, D-696), sans React, avec `call` injecté : un essai d'intégration rejoue ces suites contre le
 * vrai module. Un projet tiré d'un modèle est écrit par la suite de la duplication (`runProjectCopy`), puis ses rôles sont attribués, dans le même
 * lot : en entier ou pas du tout.
 */
import type { PeopleState } from '../../../../core/contracts/api/people';
import type { FlowSpec } from '../../../../core/contracts/api/flows';
import type { WorkcalState } from '../../../../core/contracts/api/workcal';
import type { MethodVersionRecord, MethodVersionSummary, PhaseOverview, ProjectRoleView } from '../../../../core/contracts/entities';
import { compareSemver } from '../../../../core/domain/semver';
import { sourceRefusal, SOURCE_DELETED, SOURCE_FREE_BOARD, SOURCE_HANDED_BACK, SOURCE_LENT_HERE, SOURCE_PARTIAL_COPY } from '../../../../core/domain/project-copy';
import { calendarsForProject } from '../../../../core/domain/workcal-lent';
import { calendarFor, calendarsOf } from '../../../../core/domain/workcal-resolve';
import type { WorkCalendar } from '../../../../core/domain/workdays';
import { awaitedKeys, pickVersion, versionsToTry, type FromTemplateResult, type ProjectTemplateContent, type SourceMeeting, type TemplateLosses } from '../../../../core/project-templates';
import type { Atomic } from '../../../api/atomic';
import { readExtras, writeFlows, writeMeetings } from './template-extras-run';
import { copyInOneGo, readLentHere, readProjectSource, runProjectCopy, withExpected, type CopyCall, type ProjectCopyOptions, type ProjectCopyResult, type SourceRead } from '../project-copy/project-copy-run';

/** Jours de travail qui comptent ceux d'un modèle : ceux de l'équipe, ou du projet lu ou qui reçoit (D-1367). */
export async function readTeamCalendar(call: CopyCall, projectId?: string): Promise<WorkCalendar> {
  const state = (await call('workcal.get')) as WorkcalState;
  return calendarFor(null, projectId === undefined ? calendarsOf(state) : calendarsForProject(state, projectId)).calendar;
}

const REFUSALS: Readonly<Record<string, string>> = {
  [SOURCE_PARTIAL_COPY]: 'Ce projet est une copie partielle : son contenu est incomplet, il ne peut pas servir de modèle.',
  [SOURCE_HANDED_BACK]: 'Vous avez rendu ce projet : il ne vous appartient plus, il ne peut pas servir de modèle.',
  [SOURCE_LENT_HERE]: 'Ce projet vous est prêté : seule la personne qui l’a prêté peut en garder un modèle.',
  [SOURCE_DELETED]: 'Ce projet est supprimé : restaurez-le pour en garder un modèle.',
  [SOURCE_FREE_BOARD]: 'Ce projet est un tableau libre : choisissez « Garder comme modèle de tableau… » dans le menu du tableau.',
};

export interface TemplateSource {
  source: SourceRead['input'];
  method: { key: string; version: string; name: string };
  methodRoles: ProjectRoleView[];
  awaited: (typeKey: string, state?: string | null) => string[];
  /** Profils à pourvoir de la liste des personnes. */
  profiles: { name: string; aliases: string[] }[];
  calendar: WorkCalendar;
  meetings: SourceMeeting[];
  flows: { name: string; spec: FlowSpec; enabled: boolean }[];
}

/** Profils à pourvoir de la liste des personnes. */
export async function readOpenProfiles(call: CopyCall): Promise<TemplateSource['profiles']> {
  const { people } = (await call('people.list')) as PeopleState;
  return people.filter((p) => p.profile).map((p) => ({ name: p.name, aliases: p.aliases.map((x) => x.name) }));
}

/** Lit un projet pour en tirer un modèle (lectures seulement) ; `refusal` : il ne peut pas en servir. */
export async function readTemplateSource(call: CopyCall, projectId: string): Promise<{ refusal: string; read: null } | { refusal: null; read: TemplateSource }> {
  const lentHere = await readLentHere(call, projectId);
  const { detail, input } = await readProjectSource(call, projectId);
  const { project, method } = detail;
  const refusal = sourceRefusal({
    copy: project.copy,
    handedBack: project.handedBack,
    deletedAt: project.deletedAt,
    methodKey: project.methodKey,
    // Une version archivée ne gêne pas : le modèle servira avec une version encore publiée de la méthode.
    methodStatus: 'published',
    methodVersion: project.methodVersion,
    phases: method.definition.phases.length,
    types: method.definition.objectTypes,
    lentHere,
  });
  if (refusal) return { refusal: REFUSALS[refusal] ?? refusal, read: null };
  const hasRoles = (method.definition.projectRoles?.length ?? 0) > 0;
  const overview = hasRoles ? ((await call('phases.overview', { projectId })) as PhaseOverview) : null;
  return { refusal: null, read: { profiles: await readOpenProfiles(call), source: input, method: { key: project.methodKey, version: project.methodVersion, name: method.name }, methodRoles: overview?.roles ?? [], awaited: (typeKey, state) => awaitedKeys(method.definition, typeKey, state), calendar: await readTeamCalendar(call, projectId), ...(await readExtras(call, projectId, method.definition)) } };
}

export interface TemplateMethod {
  record: MethodVersionRecord;
  /** Le modèle à la forme de cette version. */
  content: ProjectTemplateContent;
  lost: TemplateLosses;
}

/** Version de la méthode qui reçoit le modèle ; `null` : la méthode n'est plus proposée dans cet Espace de travail. */
export async function readTemplateMethod(call: CopyCall, content: ProjectTemplateContent): Promise<TemplateMethod | null> {
  const published = ((await call('methods.list')) as MethodVersionSummary[]).filter((m) => m.key === content.methodKey && m.status === 'published').map((m) => m.version).sort((a, b) => compareSemver(b, a));
  const tried = await Promise.all(versionsToTry(content, published).map(async (version) => {
    const record = (await call('methods.get', { key: content.methodKey, version })) as MethodVersionRecord;
    return { record, definition: record.definition };
  }));
  const picked = pickVersion(content, tried);
  return picked && { record: picked.method.record, content: picked.content, lost: picked.lost };
}

export interface CreateFromTemplate {
  name: string;
  method: MethodVersionRecord;
  planned: Extract<FromTemplateResult, { ok: true }>;
  /** Profils à pourvoir à inscrire d'abord : ensuite, leur nom serait déjà celui d'une personne. */
  profiles?: readonly string[];
}

/** Inscrit les profils à pourvoir, écrit le projet, puis attribue ses rôles. Avec `atomic` : tout, ou rien. */
export async function createFromTemplate(call: CopyCall, a: CreateFromTemplate, atomic?: Atomic<CopyCall>, options: ProjectCopyOptions = {}): Promise<ProjectCopyResult> {
  const { definition, key, version } = a.method;
  return copyInOneGo(
    call,
    async (c) => {
      for (const name of a.profiles ?? []) await c('people.ensureProfile', { name });
      const r = await runProjectCopy(c, { name: a.name, methodKey: key, methodVersion: version, types: definition.objectTypes, projectFields: definition.projectFields }, a.planned.plan, options);
      if (!r.complete || !r.project) return r;
      try {
        for (const { roleKey, person } of a.planned.methodRoles) await c('phases.assignRole', { projectId: r.project.id, roleKey, person });
      } catch (e) {
        const err = e as { message?: string; code?: string };
        return { ...r, complete: false, failure: { stage: 'project', message: err.message ?? 'Un rôle du projet n’a pas pu être attribué.', code: err.code ?? null } };
      }
      // Les réunions que la méthode prévoit, si le modèle les a, passent avant sa création d'office ; les automatismes en dernier : rien de neuf ne les déclenche.
      const met = await writeMeetings(c, r, a.planned.meetings, definition, options);
      return writeFlows(c, await withExpected(c, definition, Promise.resolve(met)), a.planned.flows, options);
    },
    atomic,
  );
}
