/**
 * Module Risques via l'API réelle (SQLite temporaire), sur une méthode de test créée par l'API avec la
 * configuration recommandée : registre et matrice cohérents, cotation recalculée et historisée, workflow,
 * persistance après réouverture, erreurs.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedRisks } from '../../src/core/risks';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let projectId: string;

async function testMethod(a: BackendApp): Promise<string> {
  const draft = await a.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.risques', name: 'Méthode de test risques' });
  const def: MethodDefinition = withRecommendedRisks(draft.definition);
  await a.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await a.call('methods.publish', { key: draft.key, version: draft.version });
  return draft.key;
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  const methodKey = await testMethod(app);
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey })).id;
});
afterEach(() => env.cleanup());

const createRisk = (title: string, fields: Record<string, string>) => app.call('items.create', { projectId, typeKey: 'risque', title, fields });

function sameSelection(r: Awaited<ReturnType<typeof registerOf>>): void {
  const matrixIds = [...r.matrix!.cells.flatMap((c) => c.itemIds), ...r.matrix!.unratedIds].sort();
  expect(matrixIds).toEqual(r.rows.map((x) => x.id).sort());
}
const registerOf = (scope?: 'open' | 'all') => app.call('risks.register', { projectId, ...(scope ? { scope } : {}) });

describe('configuration', () => {
  it('résout le bloc de la méthode ; méthode fournie sans bloc : non configuré', async () => {
    const cfg = await app.call('risks.config', { projectId });
    expect(cfg.source).toBe('method');
    expect(cfg.config!.types[0]!.typeKey).toBe('risque');
    const simple = (await app.call('projects.create', { name: 'Simple', methodKey: 'builtin.simple', methodVersion: '1.3.0' })).id;
    expect(await app.call('risks.config', { projectId: simple })).toEqual({ config: null, source: 'none', issues: [] });
    const r = await app.call('risks.register', { projectId: simple });
    expect(r).toMatchObject({ configured: false, rows: [], matrix: null });
  });

  it('valide un bloc, seul ou contre une définition', async () => {
    expect(await app.call('risks.validateConfig', { block: { types: [], levels: [] } })).toMatchObject({ issues: [{ path: 'modules.risks.types' }, { path: 'modules.risks.levels' }] });
    const def = (await app.call('methods.get', { key: 'builtin.simple', version: '1.3.0' })).definition;
    const res = await app.call('risks.validateConfig', {
      block: { types: [{ typeKey: 'action', probabilityField: 'priorite', impactField: 'priorite' }], levels: [{ key: 'a', label: 'A', min: 1 }] },
      definition: def,
    });
    expect(res.issues.map((i) => i.message)).toContain('Le type « Action » doit porter l’usage « Risque (module Risques : matrice et registre) ».');
    expect((await app.call('risks.validateConfig', { block: {}, definition: { nimporte: 'quoi' } })).issues).toEqual([
      { path: 'definition', message: 'La définition de méthode fournie est invalide.' },
    ]);
  });

  it('erreurs explicites : projet inconnu, paramètres invalides', async () => {
    await expect(app.call('risks.register', { projectId: 'inconnu' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.call('risks.register', { projectId, scope: 'tous' as never })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('registre et matrice (UC-17)', () => {
  it('même risque, même identifiant dans le registre, la matrice et la liste du noyau', async () => {
    const r1 = await createRisk('Retard de livraison', { probabilite: 'probable', impact: 'fort', proprietaire: 'Alice' });
    const r2 = await createRisk('Départ d’un expert', { probabilite: 'rare', impact: 'critique' });
    const r3 = await createRisk('Budget incertain', { probabilite: 'possible' });
    expect(r1.fields.criticite).toBe(9);
    const reg = await registerOf();
    expect(reg.rows.map((r) => [r.ref, r.score, r.level?.label ?? null])).toEqual([
      ['RQ-1', 9, 'Élevé'],
      ['RQ-2', 4, 'Moyen'],
      ['RQ-3', null, null],
    ]);
    const cell = reg.matrix!.cells.find((c) => c.probability === 'probable' && c.impact === 'fort')!;
    expect(cell).toMatchObject({ score: 9, level: { label: 'Élevé' }, itemIds: [r1.id] });
    expect(reg.matrix!.unratedIds).toEqual([r3.id]);
    sameSelection(reg);
    const listed = await app.call('items.list', { projectId, typeKeys: ['risque'] });
    expect(listed.map((i) => i.id).sort()).toEqual([r1.id, r2.id, r3.id].sort());
  });

  it('cotation modifiée → case et niveau mis à jour, évolution tracée dans l’historique de l’objet', async () => {
    const r = await createRisk('Retard', { probabilite: 'rare', impact: 'faible' });
    const u = await app.call('items.update', { id: r.id, rev: r.rev, fields: { probabilite: 'quasi_certain', impact: 'critique' } });
    expect(u.fields.criticite).toBe(16);
    const reg = await registerOf();
    expect(reg.matrix!.cells.find((c) => c.itemIds.includes(r.id))).toMatchObject({ probability: 'quasi_certain', impact: 'critique', level: { key: 'critique' } });
    expect(reg.matrix!.cells.find((c) => c.probability === 'rare' && c.impact === 'faible')!.itemIds).toEqual([]);
    const hist = await app.call('history.list', { entityId: r.id, limit: 1 });
    expect(hist[0]!.changes).toEqual(
      expect.arrayContaining([
        { field: 'fields.probabilite', before: 'rare', after: 'quasi_certain' },
        { field: 'fields.impact', before: 'faible', after: 'critique' },
        { field: 'fields.criticite', before: 1, after: 16 },
      ]),
    );
  });

  it('traitement et statut par le workflow du type : conditions, sélection ouverts / tous', async () => {
    const r = await createRisk('Retard', { probabilite: 'probable', impact: 'fort' });
    const blocked = await app.call('items.transition', { id: r.id, rev: r.rev, to: 'en_traitement' }).catch((e) => e);
    expect(blocked).toMatchObject({ code: 'TRANSITION_BLOCKED', details: { reasons: ['Choisissez une stratégie de traitement.'] } });
    const r2 = await app.call('items.update', { id: r.id, rev: r.rev, fields: { strategie: 'reduire', plan_traitement: 'Relancer le fournisseur' } });
    const r3 = await app.call('items.transition', { id: r.id, rev: r2.rev, to: 'en_traitement' });
    let reg = await registerOf();
    expect(reg.rows[0]).toMatchObject({ stateLabel: 'En traitement', category: 'active' });
    expect(reg.rows[0]!.treatment.map((t) => t.value)).toEqual(['Réduire', 'Relancer le fournisseur', '']);
    await app.call('items.transition', { id: r.id, rev: r3.rev, to: 'clos', comment: 'Fournisseur livré' });
    reg = await registerOf();
    expect(reg.rows).toEqual([]);
    sameSelection(reg);
    const all = await registerOf('all');
    expect(all.rows.map((x) => x.stateLabel)).toEqual(['Clos']);
    sameSelection(all);
  });

  it('un risque supprimé disparaît du registre et de la matrice', async () => {
    const r = await createRisk('Retard', { probabilite: 'probable', impact: 'fort' });
    await app.call('items.delete', { id: r.id, rev: r.rev });
    const reg = await registerOf('all');
    expect(reg.rows).toEqual([]);
    expect(reg.matrix!.cells.every((c) => c.itemIds.length === 0)).toBe(true);
  });

  it('persiste après fermeture et réouverture de l’espace', async () => {
    await createRisk('Retard', { probabilite: 'probable', impact: 'fort' });
    await createRisk('Départ', { probabilite: 'rare', impact: 'critique' });
    const before = await registerOf();
    app.dispose();
    app = env.makeApp();
    await app.call('workspace.open', { directory: wsDir });
    expect(await registerOf()).toEqual(before);
  });
});

describe('relance 2 : échelle étendue sans mise à jour de la formule', () => {
  it('le registre signale la case et le risque sans criticité, sans bloquer le module', async () => {
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.echelle', name: 'Échelle étendue' });
    const def: MethodDefinition = withRecommendedRisks(draft.definition);
    def.objectTypes.find((t) => t.key === 'risque')!.fields.find((f) => f.key === 'impact')!.options!.push({ key: 'extreme', label: 'Extrême' });
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    const pid = (await app.call('projects.create', { name: 'Échelle', methodKey: draft.key })).id;
    await app.call('items.create', { projectId: pid, typeKey: 'risque', title: 'Panne', fields: { probabilite: 'rare', impact: 'extreme' } });
    const reg = await app.call('risks.register', { projectId: pid });
    expect(reg.configured).toBe(true);
    expect(reg.rows[0]).toMatchObject({ rated: true, score: null, level: null });
    expect(reg.issues.map((i) => i.path)).toEqual(['modules.risks.types.0.scoreField', 'rows.RQ-1']);
    expect(reg.issues[0]!.message).toContain('4 case(s)');
  });
});
