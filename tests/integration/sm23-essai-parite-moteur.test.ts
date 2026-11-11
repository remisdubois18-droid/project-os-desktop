/**
 * SM-23 relance 1 — parité de l'essai par scénarios avec le vrai moteur : mêmes réponses (valeurs par défaut et champs calculés compris),
 * même titre → mêmes points, mêmes attendus, mêmes blocages que `phases.overview` d'un projet créé avec ces réponses.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { applyFormulas } from '../../src/core/domain/expressions';
import { defaultAnswers, evaluateScenario, type ScenarioStep } from '../../src/core/studio/trial';
import { testEnv, type TestEnv } from '../helpers/backend';
import { atelier } from '../helpers/sm22-atelier';

type Json = Record<string, any>;
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp({ clock: () => new Date('2026-11-02T08:00:00.000Z') });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const quoted = (text: string): string[] => [...text.matchAll(/« ([^»]+) »/g)].map((m) => m[1]!);
const sorted = (xs: string[]): string[] => [...new Set(xs)].sort();

/** Ce que le moteur arrête à l'étape courante : documents et réunions manquants des prérequis en échec, points obligatoires non décidés. */
function blocagesMoteur(o: Json): string[] {
  const checks: Json[] = [...o.checks, ...o.points.flatMap((p: Json) => (p.level === 'required' ? p.checks : []))];
  return sorted([...checks.filter((c) => !c.ok).flatMap((c) => quoted(c.detail)), ...o.missingPoints.map((p: Json) => p.label)]);
}
/** Ce que l'essai arrête à une étape : sans la validation de la sortie elle-même (la décision que le moteur ne compte pas comme manquante). */
function blocagesEssai(step: ScenarioStep): string[] {
  const own = new Set(step.points.filter((p) => p.kind !== 'point').map((p) => p.label));
  return sorted(step.blockers.flatMap((b) => quoted(b)).filter((l) => !own.has(l)));
}

async function enEtude(id: string): Promise<void> {
  const it = (await app.call('items.create', { projectId: id, typeKey: 'livrable', title: 'x', methodElement: 'doc_demande' } as never)) as Json;
  await app.call('items.transition', { id: it.id, rev: it.rev, to: 'valide' });
  const p = (await app.call('projects.get', { id })).project as Json;
  await app.call('phases.decide', { projectId: id, rev: p.rev, phaseKey: 'demande', kind: 'approved' } as never);
}

/** Variante de l'Atelier : valeur par défaut, champ calculé lu par une règle, règle sur le titre, point ajouté avec un document qui s'y rattache. */
function variante(): Souple {
  const d: Souple = atelier('user.parite_variante');
  const fournisseur = d.projectFields.find((f: Json) => f.key === 'fournisseur');
  fournisseur.defaultValue = 'oui';
  d.projectFields.push({ key: 'budget', label: 'Budget', type: 'number' });
  d.projectFields.push({ key: 'gros', label: 'Gros budget', type: 'boolean', formula: { op: 'if', condition: { op: 'gte', field: 'budget', value: 1000 }, then: { value: true }, else: { value: false } } });
  d.conditionalRules.push({ id: 'regle_gros', label: 'Gros budget', when: { op: 'eq', field: 'gros', value: true }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_risques' } }] });
  d.conditionalRules.push({ id: 'regle_titre', label: 'Titre Alpha', when: { op: 'eq', field: 'title', value: 'Projet Alpha' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_planning' } }] });
  d.conditionalRules.push({ id: 'regle_revue', label: 'Revue si critique', when: { op: 'eq', field: 'criticite', value: 'critique' }, then: [{ do: 'include', target: { kind: 'point', id: 'pt_revue' } }] });
  d.deliverables.push({ id: 'doc_revue', label: 'Compte rendu de revue', phase: 'etude', point: 'pt_revue', typeKey: 'livrable', obligation: 'required' });
  d.deliverables.push({ id: 'doc_suivi', label: 'Note de suivi', phase: 'etude', point: 'pt_suivi', typeKey: 'livrable', obligation: 'optional' });
  // Rattachés à un point : obligatoires, ils ne comptent que si le point s'applique et arrête le passage ; sinon « non contrôlés ».
  d.expectedMeetings.push({ id: 'reu_revue', label: 'Réunion de revue', phase: 'etude', point: 'pt_revue', obligation: 'required' });
  d.expectedMeetings.push({ id: 'reu_suivi', label: 'Réunion de suivi', phase: 'etude', point: 'pt_suivi', obligation: 'optional' });
  // Une règle rend obligatoires un document et une réunion d'un point « pour information » : le moteur ne les contrôle pas.
  d.conditionalRules.push({ id: 'regle_suivi', label: 'Suivi si critique', when: { op: 'eq', field: 'criticite', value: 'critique' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_suivi' } }, { do: 'require', target: { kind: 'meeting', id: 'reu_suivi' } }] });
  return d;
}

interface Cas { nom: string; def: () => Souple; reponses: Json; titre: string }
const CAS: Cas[] = [
  { nom: 'Atelier, critique · oui · oui', def: () => atelier('user.parite_a'), reponses: { criticite: 'critique', donnees_perso: 'oui', fournisseur: 'oui' }, titre: 'Projet A' },
  { nom: 'Atelier, standard · non · non', def: () => atelier('user.parite_b'), reponses: { criticite: 'standard', donnees_perso: 'non', fournisseur: 'non' }, titre: 'Projet B' },
  { nom: 'Atelier, élevée · oui · non', def: () => atelier('user.parite_c'), reponses: { criticite: 'elevee', donnees_perso: 'oui', fournisseur: 'non' }, titre: 'Projet C' },
  { nom: 'Atelier, questions laissées sans réponse', def: () => atelier('user.parite_d'), reponses: {}, titre: 'Projet D' },
  { nom: 'Variante : défaut, champ calculé, titre, point ajouté', def: variante, reponses: { criticite: 'critique', donnees_perso: 'non', budget: 5000 }, titre: 'Projet Alpha' },
  { nom: 'Variante : mêmes règles, autres réponses', def: variante, reponses: { criticite: 'standard', donnees_perso: 'oui', budget: 10 }, titre: 'Autre' },
];

describe('SM-23 relance 1 — parité de l’essai avec phases.overview', () => {
  for (const cas of CAS) {
    it(cas.nom, async () => {
      const def = cas.def();
      try { await app.call('methods.importDefinition', { definition: def }); } catch (e: any) { throw new Error(JSON.stringify(e.details ?? e.message).slice(0, 900)); }
      // Même chemin que le moteur : le projet reçoit seul ses valeurs par défaut et ses champs calculés.
      const id = (await app.call('projects.create', { name: cas.titre, methodKey: def.key, fields: cas.reponses })).id as string;
      const reel = (await app.call('projects.get', { id })).project as Json;
      // L'essai part des réponses de départ d'un vrai projet, puis des mêmes réponses.
      const answers = { ...defaultAnswers(def), ...cas.reponses };
      expect(applyFormulas(def.projectFields, answers, cas.titre)).toEqual(reel.fields);
      const essai = evaluateScenario(def, answers, cas.titre);
      expect(essai.unevaluable).toEqual([]);

      const verifie = async (stepKey: string): Promise<void> => {
        const o = (await app.call('phases.overview', { projectId: id })) as Json;
        expect(o.current).toBe(stepKey);
        const step = essai.steps.find((s) => s.key === stepKey)!;
        // Points de validation de l'étape : ceux qui s'appliquent (hors sortie).
        expect(sorted(step.points.filter((p) => p.kind === 'point').map((p) => p.key))).toEqual(sorted(o.points.map((p: Json) => p.key)));
        // Blocages : mêmes documents, mêmes réunions, mêmes points manquants.
        expect(blocagesEssai(step)).toEqual(blocagesMoteur(o));
      };
      await verifie('demande');
      await enEtude(id);
      await verifie('etude');
    });
  }
});
