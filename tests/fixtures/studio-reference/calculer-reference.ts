/**
 * SM-02 — calcul de la référence de non-régression des 19 méthodes fournies (D-139 : la non-régression porte sur les
 * méthodes fournies, pas sur une méthode d'organisation). Ne modifie rien dans `src/` : n'appelle que les fonctions
 * publiques du moteur et rend ce qu'elles donnent AUJOURD'HUI, défauts compris (impasses P1, R1, R2 constatées, non
 * corrigées). Aucune date lue : les dates passées au moteur sont écrites ici, et les champs datés de l'API sont retirés.
 *
 * Deux parties par méthode :
 * - `pur` : fonctions pures du noyau (validation, simulation, jalons, évaluation sur projet vide, dates suggérées,
 *   éléments de départ, réunions) ;
 * - `projet` : un projet neuf créé par l'API réelle (`projects.create`, `phases.overview`, `projects.closureOverview`) dans
 *   un espace temporaire, débarrassé des identifiants et des horodatages.
 */
import { METHODES_EN_PREPARATION } from '../methodes-en-preparation';
import { join } from 'node:path';
import type { BackendApp } from '../../../src/backend/app/backend-app';
import { checksumOf } from '../../../src/backend/util/hash';
import type { MethodDefinition, MilestoneDef } from '../../../src/core/contracts/method';
import { canonicalJson } from '../../../src/core/domain/canonical';
import { validateMethodDefinition } from '../../../src/core/domain/method-validation';
import { typesWithTrait } from '../../../src/core/domain/method-model';
import { evaluateMilestone, suggestMilestoneDates, type PhaseTiming } from '../../../src/core/domain/phases';
import { resolveMeetingsConfig } from '../../../src/core/meetings/config';
import { BUILTIN_METHODS } from '../../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../../src/core/methods/library';
import { simulateMethod } from '../../../src/core/studio/simulation';
import { starterItems, starterPublicationIssues } from '../../../src/core/studio/starter-items';
import { testEnv } from '../../helpers/backend';

export interface MethodeFournie {
  origine: 'builtin' | 'library';
  definition: MethodDefinition;
}

/** Méthodes fournies du catalogue (`builtin.*`) et de la bibliothèque (`pret.*`), sans les versions encore en préparation. */
export function methodesFournies(): MethodeFournie[] {
  return [
    ...BUILTIN_METHODS.filter((d) => !METHODES_EN_PREPARATION.includes(`${d.key}@${d.version}`)).map((definition) => ({ origine: 'builtin' as const, definition })),
    ...METHOD_LIBRARY.map((e) => ({ origine: 'library' as const, definition: e.definition })),
  ];
}

/** Nom de fichier de la référence d'une méthode : `<clé>@<version>.json`. */
export const nomFichier = (d: MethodDefinition): string => `${d.key}@${d.version}.json`;

/** Date de création injectée pour les dates suggérées (jamais la date du jour). */
const CREATION_INJECTEE = '2026-01-05';

const jalon = (m: MilestoneDef | undefined) =>
  m === undefined
    ? null
    : {
        label: m.label ?? null,
        derogable: m.derogable ?? null,
        deciderRole: m.deciderRole ?? null,
        prerequis: m.checks.map((c) => ({ ...c, condition: undefined, conditionCanonique: 'condition' in c && c.condition ? canonicalJson(c.condition) : null })),
      };

function partiePure(def: MethodDefinition) {
  const validation = validateMethodDefinition(def);
  const simulation = simulateMethod(def);
  const projetVide = { def, items: [], projectName: 'Projet de référence', projectFields: {} };
  const timings: PhaseTiming[] = def.phases.map((p) => ({ key: p.key, status: 'pending', enteredAt: null, exitedAt: null, plannedEnd: null }));
  const dates = suggestMilestoneDates(def, timings, CREATION_INJECTEE);
  const departs = starterItems(def);
  const reunions = resolveMeetingsConfig(def);
  return {
    empreinte: checksumOf(def),
    validation: { ok: validation.ok, problemes: validation.issues },
    simulation: simulation.findings,
    comptes: {
      typesObjet: def.objectTypes.length,
      workflows: def.workflows.length,
      etapes: def.phases.length,
      vues: def.views.length,
      champsProjet: def.projectFields.length,
      reglesDeType: def.objectTypes.reduce((n, t) => n + (t.rules?.length ?? 0), 0),
      rolesProjet: def.projectRoles?.length ?? 0,
      prerequisEtapes: def.phases.reduce((n, p) => n + (p.exit?.checks.length ?? 0), 0),
      prerequisCloture: def.closure?.checks.length ?? 0,
    },
    etapes: def.phases.map((p, position) => ({
      position,
      key: p.key,
      label: p.label,
      livrablesAttendus: p.deliverableTypes ?? [],
      dureeIndicativeJours: p.suggestedDurationDays ?? null,
      roleResponsable: p.ownerRole ?? null,
      jalon: jalon(p.exit),
      evaluationProjetVide: evaluateMilestone(p.exit, { ...projetVide, phaseKey: p.key }),
      dateSuggereeProjetCreeLe: { creation: CREATION_INJECTEE, ...(dates.get(p.key) ?? { suggestedEnd: null, suggestionBasis: null }) },
    })),
    cloture: {
      jalon: jalon(def.closure),
      evaluationProjetVide: evaluateMilestone(def.closure, { ...projetVide, phaseKey: null }),
    },
    livrables: typesWithTrait(def, 'deliverable').map((t) => t.key),
    documents: typesWithTrait(def, 'document').map((t) => t.key),
    reunions: {
      types: typesWithTrait(def, 'meeting').map((t) => t.key),
      configuration: reunions,
    },
    elementsDeDepart: { nombre: departs.length, elements: departs, problemesPublication: starterPublicationIssues(def) },
    /** Criticité : le noyau v1 n'a aucune notion de criticité de méthode ; on relève seulement les champs qui portent ce nom. */
    champsCriticite: [
      ...def.projectFields.filter((f) => /critic/i.test(f.key)).map((f) => `projet.${f.key}`),
      ...def.objectTypes.flatMap((t) => t.fields.filter((f) => /critic/i.test(f.key)).map((f) => `${t.key}.${f.key}`)),
    ],
  };
}

/** Retire les identifiants et horodatages d'une réponse de l'API (ils changent à chaque exécution). */
const verifs = (cs: { message: string; ok: boolean; detail: string; failing: unknown[] }[]) => cs.map((c) => ({ message: c.message, ok: c.ok, detail: c.detail, enDefaut: c.failing.length }));

async function partieProjet(app: BackendApp, def: MethodDefinition) {
  const p = await app.call('projects.create', { name: `Réf ${def.key}`, methodKey: def.key, methodVersion: def.version });
  const o = await app.call('phases.overview', { projectId: p.id });
  const c = await app.call('projects.closureOverview', { id: p.id });
  return {
    etapes: o.phases.map((x) => ({ key: x.key, label: x.label, statut: x.status })),
    courante: o.current,
    jalonCourant: o.milestoneLabel,
    verificationsCourantes: verifs(o.checks),
    peutValider: o.canApprove,
    derogable: o.derogable,
    roles: (o.roles ?? []).map((r) => ({ key: r.key, label: r.label })),
    cloture: {
      statut: c.status,
      etapesToutesPassees: c.phasesComplete,
      verifications: verifs(c.checks),
      peutCloturer: c.canClose,
      derogable: c.derogable,
    },
  };
}

/** Calcule la référence complète : `{ nomDeFichier → objet JSON }`. */
export async function calculerReference(): Promise<Record<string, unknown>> {
  const env = testEnv();
  try {
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ref'), name: 'Espace de référence' });
    const out: Record<string, unknown> = {};
    for (const m of methodesFournies()) {
      if (m.origine === 'library') await app.call('methods.importDefinition', { definition: m.definition });
      out[nomFichier(m.definition)] = {
        cle: m.definition.key,
        version: m.definition.version,
        nom: m.definition.name,
        origine: m.origine,
        pur: partiePure(m.definition),
        projet: await partieProjet(app, m.definition),
      };
    }
    return out;
  } finally {
    env.cleanup();
  }
}

/** Sérialisation stable d'un fichier de référence (clés dans l'ordre d'insertion, fin de ligne unique). */
export const serialiser = (v: unknown): string => `${JSON.stringify(v, null, 2)}\n`;
