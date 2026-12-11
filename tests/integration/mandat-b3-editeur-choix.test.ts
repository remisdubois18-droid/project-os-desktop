/**
 * Mandat D-288, tranche b3-editeur (vague 11), choix provisoire de la coordination (question 1 de b3-notes) — l'API réelle (base
 * temporaire) : les choix « Notes et images du diaporama… » d'un point sont gardés avec lui (`report.update`, `deck`), relus par
 * `report.get`, servis par `report.exportDeck` quand l'écran n'en envoie pas, inchangés par un changement de météo, retirés par
 * `null` ; un lecteur partiel (espace d'équipe simulé, D-291 Q25) ne les obtient ni par `report.get` ni par l'export, et un compte qui
 * modifie le point sans tout lire ne les remplace pas ; un point diffusé en diaporama garde ceux de sa diffusion (refus motivé d'un changement, rien d'écrit).
 *
 * Dépend du passage demandé à la coordination (`reports/index.ts` transmet `deck`).
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { slideNotes } from '../../src/backend/modules/documents/pptx';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { methodePV } from '../fixtures/bao14/methode';
import { STORED_PNG_PASTED } from '../fixtures/tableau-blanc/images-rangees';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const DECK = { notes: [{ slide: 'meteo' as const, text: 'Insister sur le commentaire' }], milestones: true, images: [{ after: 'meteo' as const, title: 'Photo de la salle', alt: 'Salle équipée', data: STORED_PNG_PASTED }] };

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await app.call('methods.importDefinition', { definition: methodePV('test.recette') });
  const p = await app.call('projects.create', { name: 'Tablettes', code: 'TAB', methodKey: 'test.recette' });
  const point = await app.call('report.create', { projectId: p.id, reportDate: '2026-11-19', weather: 'watch', weatherNote: 'Comité jeudi' });
  return { app, p, point, out: mkdtempSync(join(tmpdir(), 'mandat-b3-choix-')) };
}

describe('Mandat b3-editeur — choix du diaporama gardés avec le point', () => {
  it('gardés, relus, servis à l’export sans paramètre ; météo changée : choix gardés ; null : retirés', async () => {
    const w = await setup();
    expect((await w.app.call('report.get', { id: w.point.id })).deck).toBeUndefined();
    const saved = await w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité jeudi', rev: w.point.rev, deck: DECK });
    expect((await w.app.call('report.get', { id: w.point.id })).deck).toEqual(DECK);
    // Export sans choix envoyés : ceux gardés (note de la Météo, photo après la Météo).
    const r = await w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'garde.pptx') });
    expect(slideNotes(r.written.path)[1]).toBe('Insister sur le commentaire');
    // Choix envoyés par l'écran : ils priment (aucune note ici).
    const r2 = await w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'envoye.pptx'), deck: { provenanceNotes: false } });
    expect(slideNotes(r2.written.path).every((n) => n === null)).toBe(true);
    // Météo changée sans `deck` : choix inchangés.
    const weather = await w.app.call('report.update', { id: w.point.id, weather: 'good', weatherNote: 'Comité jeudi', rev: saved.rev });
    expect((await w.app.call('report.get', { id: w.point.id })).deck).toEqual(DECK);
    await w.app.call('report.update', { id: w.point.id, weather: 'good', weatherNote: 'Comité jeudi', rev: weather.rev, deck: null });
    expect((await w.app.call('report.get', { id: w.point.id })).deck).toBeUndefined();
    const r3 = await w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'sans.pptx') });
    expect(slideNotes(r3.written.path).every((n) => n === null)).toBe(true);
  }, 120_000);

  it('point diffusé en diaporama : choix figés (refus motivé, rien d’écrit), mêmes choix renvoyés : rien ne change', async () => {
    const w = await setup();
    const saved = await w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité jeudi', rev: w.point.rev, deck: DECK });
    const r = await w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'comite.pptx') });
    const d = await w.app.call('documents.importFile', { projectId: w.p.id, typeKey: 'document', sourcePath: r.written.path, title: 'Diaporama du comité' });
    const diffused = await w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité jeudi', rev: saved.rev, edition: { documentId: d.item.id, versionId: d.versions[0]!.id } });
    const got = await w.app.call('report.get', { id: w.point.id });
    expect(got.deckFrozen).toBe(true);
    expect(got.deck).toEqual(DECK);
    await expect(w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité jeudi', rev: diffused.rev, deck: { notes: [{ slide: 'meteo', text: 'Autre note' }] } })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('Ce point a été diffusé en diaporama : ses notes et images sont celles de cette diffusion et ne changent plus.'),
    });
    await expect(w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité jeudi', rev: diffused.rev, deck: null })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await w.app.call('report.get', { id: w.point.id })).deck).toEqual(DECK);
    // Mêmes choix renvoyés (fermeture du panneau) : aucun changement, aucun refus.
    const same = await w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité jeudi', rev: diffused.rev, deck: DECK });
    expect(same.rev).toBe(diffused.rev);
  }, 120_000);

  /** Espace d'équipe simulé : Bob lit le projet et les actions seulement (aucun budget), avec ou sans le droit de modifier le projet. */
  async function bob(w: Awaited<ReturnType<typeof setup>>, edit: boolean) {
    await w.app.call('access.enableTeam', { confirm: true, accountName: 'Camille' });
    const account = await w.app.call('access.createAccount', { name: 'Bob' });
    const perms: AccessPermission[] = [
      { grant: { kind: 'group', group: 'projects', nature: edit ? 'write' : 'read' }, scope: { kind: 'project', projectId: w.p.id } },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: w.p.id } },
    ];
    const role = await w.app.call('access.createRole', { name: 'Actions seulement', permissions: perms });
    await w.app.call('access.assign', { accountId: account.id, roleId: role.id, scope: { kind: 'project', projectId: w.p.id } });
    const camille = (await w.app.call('access.accounts', {})).find((a) => a.name === 'Camille')!.id;
    await w.app.call('access.selectAccount', { accountId: account.id });
    return camille;
  }

  it('accès limité : Bob (actions seulement) n’obtient ni les notes ni les images gardées, ni par report.get ni par l’export', async () => {
    const w = await setup();
    await w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité jeudi', rev: w.point.rev, deck: DECK });
    expect((await w.app.call('report.get', { id: w.point.id })).deck).toEqual(DECK);
    await bob(w, false);
    const got = await w.app.call('report.get', { id: w.point.id });
    expect(got.deck).toBeUndefined();
    expect(got.deckHidden).toBe(true);
    const r = await w.app.call('report.exportDeck', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'bob.pptx') });
    expect(slideNotes(r.written.path).every((n) => n === null)).toBe(true);
  }, 120_000);

  it('accès limité : Bob modifie le projet sans tout lire — ses choix ne remplacent pas ceux gardés (refus motivé, rien d’écrit)', async () => {
    const w = await setup();
    const saved = await w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité jeudi', rev: w.point.rev, deck: DECK });
    const camille = await bob(w, true);
    for (const deck of [{ notes: [{ slide: 'meteo' as const, text: 'Note de Bob' }] }, null]) {
      await expect(w.app.call('report.update', { id: w.point.id, weather: 'watch', weatherNote: 'Comité jeudi', rev: saved.rev, deck })).rejects.toMatchObject({
        code: 'VALIDATION',
        message: expect.stringContaining('Votre compte ne lit pas tout le projet et son budget'),
      });
    }
    // Sa météo, elle, s'enregistre (sans `deck`) ; les choix gardés restent ceux de Claire.
    await w.app.call('report.update', { id: w.point.id, weather: 'good', weatherNote: 'Comité jeudi', rev: saved.rev });
    await w.app.call('access.selectAccount', { accountId: camille });
    expect((await w.app.call('report.get', { id: w.point.id })).deck).toEqual(DECK);
  }, 120_000);
});
