/** Revue adverse G38 — essai SM-23 comparé au vrai moteur (mêmes réponses, même méthode). */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { evaluateScenario, defaultAnswers } from '../../src/core/studio/trial';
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

const DOCS = 'Documents obligatoires fournis';
async function projet(def: Souple, fields: Json = {}, name = 'Projet'): Promise<string> {
  try { await app.call('methods.importDefinition', { definition: def }); } catch (e: any) { console.log('IMPORT', def.key, JSON.stringify(e.details ?? e.message).slice(0, 800)); throw e; }
  return (await app.call('projects.create', { name, methodKey: def.key, fields })).id;
}
async function enEtude(id: string): Promise<void> {
  const it = (await app.call('items.create', { projectId: id, typeKey: 'livrable', title: 'x', methodElement: 'doc_demande' } as never)) as Json;
  await app.call('items.transition', { id: it.id, rev: it.rev, to: 'valide' });
  const p = (await app.call('projects.get', { id })).project as Json;
  await app.call('phases.decide', { projectId: id, rev: p.rev, phaseKey: 'demande', kind: 'approved' } as never);
}
const vue = async (id: string): Promise<Json> => (await app.call('phases.overview', { projectId: id })) as Json;

describe('revue G38 — essai contre moteur', () => {
  it('Z2 : document obligatoire rattaché à un point retiré par une règle : l’essai le bloque encore', async () => {
    const d: Souple = atelier('user.z2');
    // pt_revue est ajouté par une règle ; sans la règle il n'existe pas.
    d.deliverables.push({ id: 'doc_revue', label: 'Compte rendu de revue', phase: 'etude', point: 'pt_revue', typeKey: 'livrable', obligation: 'required' });
    const id = await projet(d, { criticite: 'standard', donnees_perso: 'non', fournisseur: 'non' });
    await enEtude(id);
    const o = await vue(id);
    const moteur = JSON.stringify(o).includes('Compte rendu de revue');
    expect(moteur).toBe(false); // le moteur ne le demande nulle part
    const essai = evaluateScenario(d, { criticite: 'standard', donnees_perso: 'non', fournisseur: 'non' });
    const etude = essai.steps.find((s) => s.key === 'etude')!;
    expect(etude.points.some((p) => p.key === 'pt_revue')).toBe(false); // point absent
    expect(etude.blockers.some((b) => b.includes('Compte rendu de revue'))).toBe(false); // mais blocage affiché
  });

  it('Z3 : règle qui lit le titre : le moteur l’évalue, l’essai la dit impossible', async () => {
    const d: Souple = atelier('user.z3');
    d.conditionalRules.push({ id: 'regle_titre', label: 'Titre Alpha', when: { op: 'eq', field: 'title', value: 'Projet Alpha' }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_risques' } }] });
    const id = await projet(d, { criticite: 'standard', donnees_perso: 'non', fournisseur: 'non' }, 'Projet Alpha');
    await enEtude(id);
    const moteurDemande = JSON.stringify(await vue(id)).includes('Fiche de risques');
    expect(moteurDemande).toBe(true); // la règle sur le titre a joué dans le moteur
    const essai = evaluateScenario(d, { criticite: 'standard', donnees_perso: 'non', fournisseur: 'non' });
    expect(essai.unevaluable).toEqual([]);
  });

  it('Z4 : champ calculé lu par une règle : le moteur le calcule, l’essai non', async () => {
    const d: Souple = atelier('user.z4');
    d.projectFields.push({ key: 'budget', label: 'Budget', type: 'number' });
    d.projectFields.push({ key: 'gros', label: 'Gros budget', type: 'boolean', formula: { op: 'if', condition: { op: 'gte', field: 'budget', value: 1000 }, then: { value: true }, else: { value: false } } });
    d.conditionalRules.push({ id: 'regle_gros', label: 'Gros budget', when: { op: 'eq', field: 'gros', value: true }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_risques' } }] });
    const rep = { criticite: 'standard', donnees_perso: 'non', fournisseur: 'non', budget: 5000 };
    const essai = evaluateScenario(d, rep);
    const doc = essai.steps.flatMap((s) => s.documents).find((x) => x.id === 'doc_risques')!;
    let reel: boolean | null = null;
    try {
      const id = await projet(d, rep);
      const p = (await app.call('projects.get', { id })).project as Json;
      reel = p.fields.gros === true;
    } catch (e) { reel = null; void e; }
    expect({ reel, essai: doc.required }).toEqual({ reel: true, essai: true });
  });

  it('Z5 : valeur par défaut de la méthode : le vrai projet la reçoit, l’essai prend le premier choix', async () => {
    const d: Souple = atelier('user.z5');
    d.projectFields.find((f: Json) => f.key === 'fournisseur').defaultValue = 'non';
    d.projectFields.find((f: Json) => f.key === 'fournisseur').options = [{ key: 'oui', label: 'Oui' }, { key: 'non', label: 'Non' }];
    const id = await projet(d, { criticite: 'standard', donnees_perso: 'non' });
    const p = (await app.call('projects.get', { id })).project as Json;
    expect(defaultAnswers(d).fournisseur).toBe(p.fields.fournisseur);
  });
});
