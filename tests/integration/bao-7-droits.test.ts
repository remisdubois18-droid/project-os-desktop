/**
 * BAO-7, étape 1, résultats 2 bis et 3 (UC-15) : droits des points d'avancement en mode équipe, sur une application réelle.
 * - Écriture : sans droit de modifier le projet, ni création, ni modification, ni suppression ; la lecture suit la lecture
 *   du projet ; un compte sans lecture du projet ne lit aucun point.
 * - Essai deux comptes : un élément que Camille (A) lit mais que Bob (B, lecture limitée au type « action ») ne lit pas
 *   n'apparaît pas dans le point lu par B, alors qu'il est dans le cliché pris pour A.
 * - Aucune lecture « pour voir » : les lectures de B n'inscrivent aucun refus (`access.denied`) au Journal.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { pptxAdapter } from '../../src/backend/modules/documents/pptx';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  const action = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action visible' });
  const decision = await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Décision confidentielle' });
  const camille = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[], projectId = alpha.id) => {
    await app.call('access.selectAccount', { accountId: camille.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'project', projectId } });
    return acc;
  };
  const scope = { kind: 'project', projectId: alpha.id } as const;
  const bob = await member('Bob', [
    { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope },
    { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: alpha.id } },
  ]);
  const ann = await member('Ann', [{ grant: { kind: 'nature', nature: 'read' }, scope }]);
  const lou = await member('Lou', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: beta.id } }], beta.id);
  await app.call('access.selectAccount', { accountId: camille.id });
  const report = await app.call('report.create', { projectId: alpha.id, reportDate: '2026-11-19', weather: 'watch', weatherNote: 'Comité jeudi' });
  const as = async (acc: { id: string }) => app.call('access.selectAccount', { accountId: acc.id });
  const denials = () => app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;
  return { app, alpha, beta, action, decision, camille, bob, ann, lou, report, as, denials };
}

describe('BAO-7 — droits des points d’avancement', () => {
  it('deux comptes : l’élément que B ne lit pas est absent du point lu par B ; présent pour A', async () => {
    const w = await setup();
    expect(w.report.snapshot.map((s) => s.id).sort()).toEqual([w.action.id, w.decision.id].sort());
    await w.as(w.bob);
    const before = w.denials();
    const seen = await w.app.call('report.get', { id: w.report.id });
    expect(seen.snapshot.map((s) => s.id)).toEqual([w.action.id]);
    expect(JSON.stringify(seen)).not.toContain('Décision confidentielle');
    expect((await w.app.call('report.list', { projectId: w.alpha.id })).map((r) => r.id)).toEqual([w.report.id]);
    expect((await w.app.call('report.latest', { projectId: w.alpha.id }))?.report.weather).toBe('watch');
    expect(w.denials()).toBe(before);
    await w.as(w.camille);
    expect((await w.app.call('report.get', { id: w.report.id })).snapshot).toHaveLength(2);
  });

  it('sans droit de modifier le projet : ni création, ni modification, ni suppression ; la lecture reste permise', async () => {
    const w = await setup();
    await w.as(w.ann);
    expect((await w.app.call('report.get', { id: w.report.id })).snapshot).toHaveLength(2);
    await expect(w.app.call('report.create', { projectId: w.alpha.id, reportDate: '2026-11-20', weather: 'good', weatherNote: '' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(w.app.call('report.update', { id: w.report.id, weather: 'good', weatherNote: '', rev: 1 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(w.app.call('report.remove', { id: w.report.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await w.as(w.camille);
    const after = await w.app.call('report.get', { id: w.report.id });
    expect(after).toMatchObject({ weather: 'watch', weatherNote: 'Comité jeudi', rev: 1 });
    expect(await w.app.call('report.list', { projectId: w.alpha.id })).toHaveLength(1);
  });

  it('sans lecture du projet : aucun point lu (liste, point, météo)', async () => {
    const w = await setup();
    await w.as(w.lou);
    await expect(w.app.call('report.list', { projectId: w.alpha.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(w.app.call('report.get', { id: w.report.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(w.app.call('report.latest', { projectId: w.alpha.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await w.app.call('report.list', { projectId: w.beta.id })).toEqual([]);
  });

  it('relecture indépendante : la référence et les totaux du budget du point ne sont rendus qu’au lecteur qui les lit', async () => {
    const w = await setup();
    await w.app.call('baselines.capture', { projectId: w.alpha.id, label: 'Initiale' });
    const r = await w.app.call('report.create', { projectId: w.alpha.id, reportDate: '2026-11-20', weather: 'good', weatherNote: '' });
    expect(r.baselineId).not.toBeNull();
    expect((await w.app.call('report.get', { id: r.id })).baselineId).toBe(r.baselineId);
    // Bob lit le projet (groupe « Projets ») mais ni les références ni le budget.
    await w.as(w.bob);
    const seen = await w.app.call('report.get', { id: r.id });
    expect(seen.baselineId).toBeNull();
    expect(seen.budget).toBeNull();
  });
});

describe('BAO-7 — relance 1 : « fait depuis » entre deux points pris avec des droits différents', () => {
  /** Bea : modifie le projet, lit seulement le type « action ». Dan : lit le projet, et les éléments sous la seule règle « @moi ». */
  async function withBeaDan() {
    const w = await setup();
    await w.as(w.camille);
    const scope = { kind: 'project', projectId: w.alpha.id } as const;
    const make = async (name: string, permissions: AccessPermission[]) => {
      const acc = await w.app.call('access.createAccount', { name });
      const role = await w.app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
      await w.app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
      return acc;
    };
    const bea = await make('Bea', [
      { grant: { kind: 'group', group: 'projects' }, scope },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: w.alpha.id } },
    ]);
    const dan = await make('Dan', [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope },
      { grant: { kind: 'nature', nature: 'read' }, scope, rule: { op: 'eq', field: 'responsable', value: '@moi' } },
    ]);
    // Le point de la préparation est retiré : Bea fait le point 1, Camille le point 2.
    await w.app.call('report.remove', { id: w.report.id });
    await w.as(bea);
    const p1 = await w.app.call('report.create', { projectId: w.alpha.id, reportDate: '2026-11-20', weather: 'good', weatherNote: '' });
    await w.as(w.camille);
    const p2 = await w.app.call('report.create', { projectId: w.alpha.id, reportDate: '2026-11-21', weather: 'watch', weatherNote: '' });
    return { ...w, bea, dan, p1, p2, out: mkdtempSync(join(tmpdir(), 'bao7-portees-')) };
  }

  it('la décision existante, hors de la portée du point 1, n’est pas « Nouveau » : ni au rapport, ni au Word, ni au diaporama', async () => {
    const w = await withBeaDan();
    expect(w.p1.snapshot.map((s) => s.id)).toEqual([w.action.id]);
    expect(w.p2.snapshot).toHaveLength(2);
    const latest = await w.app.call('report.latest', { projectId: w.alpha.id });
    expect(latest?.report.id).toBe(w.p2.id);
    expect(latest?.context.since).toEqual([]);
    expect(latest?.context.sinceEmpty).toBe('Aucun changement depuis le point du 20/11/2026 parmi les éléments comparables (les deux points n’ont pas été pris avec les mêmes droits).');
    const word = await w.app.call('report.exportWord', { projectId: w.alpha.id, reportId: w.p2.id, targetPath: join(w.out, 'rapport.docx') });
    const deck = await w.app.call('report.exportDeck', { projectId: w.alpha.id, reportId: w.p2.id, targetPath: join(w.out, 'comite.pptx') });
    for (const text of [docxAdapter.read(word.written.path).text, pptxAdapter.read(deck.written.path).text]) {
      expect(text).not.toContain('Nouveau :');
      expect(text).toContain('parmi les éléments comparables');
    }
  });

  it('dans la portée commune, un vrai changement reste dit ; aucune portée commune : « à compléter »', async () => {
    const w = await withBeaDan();
    const cur = await w.app.call('items.get', { id: w.action.id });
    await w.app.call('items.transition', { id: w.action.id, rev: cur.rev, to: 'terminee' });
    const p3 = await w.app.call('report.create', { projectId: w.alpha.id, reportDate: '2026-11-22', weather: 'good', weatherNote: '' });
    // Point 2 (Camille, tout) → point 3 (Camille, tout) : mêmes droits, la comparaison est entière.
    expect((await w.app.call('report.latest', { projectId: w.alpha.id }))?.context.since).toEqual([`Terminé : ${w.action.ref} — Action visible`]);
    void p3;
    // Dan ne lit aucun élément (règle « @moi », personne ne lui est assigné) : rien de comparable, jamais « Aucun changement ».
    await w.as(w.dan);
    const before = w.denials();
    const seen = await w.app.call('report.latest', { projectId: w.alpha.id });
    expect(seen?.context.since).toBeNull();
    expect(w.denials()).toBe(before);
  });
});
