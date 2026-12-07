/**
 * BAO-7, étape 2, résultat 10 (UC-15, UC-29 en partie) : `report.exportWord` sur une application réelle. Le fichier est relu
 * par le lecteur Word du produit (`docxAdapter.read`) : titres du texte fourni, météo, « fait depuis le dernier point »,
 * retards présents ; un élément que le compte ne lit pas est absent (essai deux comptes) ; paquet minimal sans métadonnées ;
 * destination R-41 (refus dans l'espace, pas de remplacement sans accord) ; aucun refus inscrit pour un lecteur partiel.
 * MANDAT-AUTONOMIE l3-1 (L3.8-g) : le fichier d'un point ancien est le même avant et après les points suivants.
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { docxAdapter } from '../../src/backend/modules/documents/docx';
import { ZipReader } from '../../src/backend/util/zip';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const p = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const late = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { echeance: '2020-01-06' } });
  const toFinish = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Rédiger la note' });
  await app.call('report.create', { projectId: p.id, reportDate: '2026-11-01', weather: 'good', weatherNote: '' });
  const cur = await app.call('items.get', { id: toFinish.id });
  await app.call('items.transition', { id: toFinish.id, rev: cur.rev, to: 'terminee' });
  await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Décision confidentielle' });
  const point = await app.call('report.create', { projectId: p.id, reportDate: '2026-11-19', weather: 'bad', weatherNote: 'Fournisseur absent' });
  const out = mkdtempSync(join(tmpdir(), 'bao7-word-'));
  return { app, p, late, toFinish, point, out };
}

const read = (path: string) => docxAdapter.read(path).text;

describe('BAO-7 — rapport en Word', () => {
  it('fichier relu par le lecteur Word du produit : titres, météo, fait depuis, retards, décisions ; paquet minimal', async () => {
    const w = await setup();
    const r = await w.app.call('report.exportWord', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'rapport') });
    expect(r.fileName).toBe('rapport.docx');
    expect(r.written.path).toBe(join(w.out, 'rapport.docx'));
    const text = read(r.written.path);
    for (const t of ['Alpha — Rapport d’avancement du', 'Météo', '⛈ En difficulté (point du 19/11/2026)', 'Fournisseur absent', 'Fait depuis le dernier point', 'Retards', 'Écarts', 'Décisions attendues', 'Prochaines échéances'])
      expect(text, t).toContain(t);
    expect(text).toContain(`Terminé : ${w.toFinish.ref} — Rédiger la note`);
    expect(text).toContain(`• ${w.late.ref} — Relancer le fournisseur`);
    expect(text).toContain('Décision confidentielle');
    const names = ZipReader.open(r.written.path).entries.map((e) => e.name).sort();
    expect(names).toEqual(['[Content_Types].xml', '_rels/.rels', 'word/document.xml']);
  });

  it('copie du projet du texte fourni : c’est elle qui est rendue', async () => {
    const w = await setup();
    const copy = await w.app.call('communications.copyStandard', { projectId: w.p.id, standardKey: 'rapport_comite' });
    await w.app.call('communications.update', { projectId: w.p.id, id: copy.id, title: copy.title, subject: 'Comité de pilotage {{projet}}', body: '## Notre météo\n{{meteo}}', rev: copy.rev });
    const r = await w.app.call('report.exportWord', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'copie.docx') });
    const text = read(r.written.path);
    expect(text).toContain('Comité de pilotage Alpha');
    expect(text).toContain('Notre météo');
    expect(text).not.toContain('Fait depuis le dernier point');
  });

  it('destination R-41 : refus dans l’espace ; fichier existant non remplacé sans accord, remplacé avec', async () => {
    const w = await setup();
    await expect(w.app.call('report.exportWord', { projectId: w.p.id, reportId: w.point.id, targetPath: join(env.workspacesDir, 'ws', 'r.docx') })).rejects.toMatchObject({ code: 'VALIDATION' });
    const existing = join(w.out, 'existant.docx');
    writeFileSync(existing, 'ancien');
    await expect(w.app.call('report.exportWord', { projectId: w.p.id, reportId: w.point.id, targetPath: existing })).rejects.toMatchObject({ code: 'CONFLICT' });
    const r = await w.app.call('report.exportWord', { projectId: w.p.id, reportId: w.point.id, targetPath: existing, overwrite: true });
    expect(r.written.replaced).toBe(true);
    expect(read(existing)).toContain('Rapport d’avancement');
  });

  it('MANDAT-AUTONOMIE l3-1 (L3.8-g) : point 1, modifications, point 2 — le Word du point 1 est identique avant et après, sans rien du point 2 ni du jour', async () => {
    const w = await setup();
    const points = await w.app.call('report.list', { projectId: w.p.id });
    const first = points.find((x) => x.reportDate === '2026-11-01')!;
    const before = read((await w.app.call('report.exportWord', { projectId: w.p.id, reportId: first.id, targetPath: join(w.out, 'p1-avant.docx') })).written.path);
    expect(before).toContain('☀ Bon (point du 01/11/2026)');
    expect(before).toContain('Relancer le fournisseur');
    // Après le point 2 (déjà fait par `setup`), le retard est levé et une décision est prise en compte : rien ne change pour le point 1.
    const late = await w.app.call('items.get', { id: w.late.id });
    await w.app.call('items.transition', { id: late.id, rev: late.rev, to: 'terminee' });
    await w.app.call('items.create', { projectId: w.p.id, typeKey: 'decision', title: 'Décision du jour' });
    await w.app.call('report.create', { projectId: w.p.id, reportDate: '2026-12-03', weather: 'good', weatherNote: 'Troisième comité' });
    const after = read((await w.app.call('report.exportWord', { projectId: w.p.id, reportId: first.id, targetPath: join(w.out, 'p1-apres.docx') })).written.path);
    expect(after).toBe(before);
    for (const t of ['Décision confidentielle', 'Décision du jour', 'Fournisseur absent', 'Troisième comité', 'En difficulté']) expect(after, t).not.toContain(t);
  });

  it('deux comptes : l’élément que B ne lit pas est absent de son fichier (cliché, fait depuis, décisions) ; aucun refus inscrit', async () => {
    const w = await setup();
    const camille = (await w.app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const bob = await w.app.call('access.createAccount', { name: 'Bob' });
    const perms: AccessPermission[] = [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'project', projectId: w.p.id } },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: w.p.id } },
    ];
    const role = await w.app.call('access.createRole', { name: 'Actions seulement', permissions: perms });
    await w.app.call('access.assign', { accountId: bob.id, roleId: role.id, scope: { kind: 'project', projectId: w.p.id } });
    const a = await w.app.call('report.exportWord', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'a.docx') });
    expect(read(a.written.path)).toContain('Décision confidentielle');
    await w.app.call('access.selectAccount', { accountId: bob.id });
    const denied = () => w.app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;
    const before = denied();
    const b = await w.app.call('report.exportWord', { projectId: w.p.id, reportId: w.point.id, targetPath: join(w.out, 'b.docx'), sections: ['risks', 'budget', 'baseline'] });
    const text = read(b.written.path);
    expect(text).not.toContain('Décision confidentielle');
    expect(text).toContain('Relancer le fournisseur');
    expect(text).toContain('En difficulté');
    expect(denied()).toBe(before);
    await w.app.call('access.selectAccount', { accountId: camille.id });
  });
});
