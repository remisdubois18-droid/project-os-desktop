/** D-1082 : page de suivi pour une personne sans Project OS, montrée puis récrite au même endroit. */
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { followHtml } from '../../src/backend/modules/reports/follow/page';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const OPTIONS = { message: 'Bonjour <b>à tous</b>', parts: ['weather', 'progress', 'milestones', 'deliverables', 'actions'] as ('weather' | 'note' | 'progress' | 'milestones' | 'deliverables' | 'actions')[], hidden: [] as string[] };

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Essai' });
  const p = await app.call('projects.create', { name: 'Alpha & Bêta', methodKey: 'builtin.simple' });
  const task = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Poser les prises', fields: { echeance: '2027-02-01', responsable: 'Camille Durand' } });
  const secret = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Renégocier <le prix>' });
  await app.call('report.create', { projectId: p.id, reportDate: '2026-12-20', weather: 'watch', weatherNote: 'Entre nous seulement' });
  const out = mkdtempSync(join(tmpdir(), 'suivi-'));
  /** Écrit la page telle qu'elle vient d'être montrée. */
  const write = async (options: typeof OPTIONS, extra: { targetPath?: string; overwrite?: boolean } = {}) =>
    app.call('report.followWrite', { projectId: p.id, options, seen: (await app.call('report.followPage', { projectId: p.id, options })).seen, ...extra });
  return { app, projectId: p.id, task, secret, path: join(out, 'Suivi.html'), out, write };
}

describe('Page de suivi (D-1082)', () => {
  it('montre avant d’écrire ; la page ne porte que les lignes gardées, sans nom, référence, commentaire ni script', async () => {
    const w = await setup();
    const seen = await w.app.call('report.followPage', { projectId: w.projectId, options: OPTIONS });
    expect(seen.place).toBeNull();
    expect(seen.content.lists.at(-1)!.lines.map((l) => l.title)).toEqual(['Poser les prises', 'Renégocier <le prix>']);
    expect(readdirSync(w.out)).toEqual([]);

    await w.write({ ...OPTIONS, hidden: [w.secret.id] }, { targetPath: w.path });
    const html = readFileSync(w.path, 'utf8');
    for (const t of ['Alpha &amp; Bêta', 'Bonjour &lt;b&gt;à tous&lt;/b&gt;', 'Poser les prises', '01/02/2027', 'À surveiller', '0 % terminé', "default-src 'none'"]) expect(html, t).toContain(t);
    for (const t of ['Renégocier', 'Camille', 'Entre nous', w.task.ref, '<script', 'http://', 'https://']) expect(html, t).not.toContain(t);
  });

  it('récrit au même endroit sans rien redemander ; dit les lignes nouvelles ; rien d’autre dans le dossier', async () => {
    const w = await setup();
    await w.write(OPTIONS, { targetPath: w.path });
    const late = await w.app.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Nettoyer le chantier' });
    const page = await w.app.call('report.followPage', { projectId: w.projectId });
    expect(page).toMatchObject({ place: { path: w.path }, options: OPTIONS, added: [late.id] });
    const again = await w.write(page.options as typeof OPTIONS);
    expect(again).toMatchObject({ path: w.path, replaced: true });
    expect(readFileSync(w.path, 'utf8')).toContain('Nettoyer le chantier');
    expect(readdirSync(w.out)).toEqual(['Suivi.html']);
    // Fichier effacé : la page est reposée.
    rmSync(w.path);
    expect((await w.write(OPTIONS)).replaced).toBe(false);
  });

  it('un titre ou un commentaire changé depuis se relit ; rien ne part qui n’ait été montré', async () => {
    const w = await setup();
    const options = { ...OPTIONS, parts: [...OPTIONS.parts, 'note' as const] };
    await w.write(options, { targetPath: w.path });
    const look = () => w.app.call('report.followPage', { projectId: w.projectId });
    const { seen } = await look();
    expect(await look()).toMatchObject({ added: [], noteChanged: false });
    await w.app.call('items.update', { id: w.task.id, rev: w.task.rev, title: 'Payer le prestataire en retard' });
    await expect(w.app.call('report.followWrite', { projectId: w.projectId, options, seen })).rejects.toMatchObject({ code: 'CONFLICT', details: { reason: 'followSeen' } });
    expect(readFileSync(w.path, 'utf8')).toContain('Poser les prises');
    expect(await look()).toMatchObject({ added: [w.task.id], noteChanged: false });
    await w.app.call('report.create', { projectId: w.projectId, reportDate: '2026-12-21', weather: 'watch', weatherNote: 'Autre confidence' });
    expect(await look()).toMatchObject({ added: [w.task.id], noteChanged: true });
    await w.write(options);
    expect(await look()).toMatchObject({ added: [], noteChanged: false });
  });

  it('« 100 % » seulement quand tout est fini', () => {
    const at = (progress: number) => followHtml({ title: 'P', message: '', weather: null, progress, lists: [] }, 'ce jour');
    expect(at(0.996)).toContain('99 % terminé');
    expect(at(1)).toContain('100 % terminé');
  });

  it('ne remplace jamais ce qu’elle n’a pas écrit', async () => {
    const w = await setup();
    const write = (extra: object = {}) => w.write(OPTIONS, extra);
    await expect(write()).rejects.toMatchObject({ code: 'VALIDATION' });
    writeFileSync(w.path, 'à quelqu’un d’autre');
    await expect(write({ targetPath: w.path })).rejects.toMatchObject({ code: 'CONFLICT' });
    // Nom complété : la confirmation ne portait pas sur ce fichier.
    await expect(write({ targetPath: join(w.out, 'Suivi'), overwrite: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    await write({ targetPath: w.path, overwrite: true });
    writeFileSync(w.path, 'retouché');
    await expect(write()).rejects.toMatchObject({ code: 'CONFLICT', details: { reason: 'followPageChanged' } });
    expect(readFileSync(w.path, 'utf8')).toBe('retouché');
    rmSync(w.out, { recursive: true });
    await expect(write()).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('jamais dans l’Espace de travail ; oubliée, elle reste sur le disque', async () => {
    const w = await setup();
    const inside = join(env.workspacesDir, 'ws', 'suivi');
    mkdirSync(inside);
    await expect(w.write(OPTIONS, { targetPath: join(inside, 'p.html') })).rejects.toMatchObject({ code: 'VALIDATION' });
    await w.write(OPTIONS, { targetPath: w.path });
    expect(await w.app.call('report.followForget', { projectId: w.projectId })).toEqual({ forgotten: true });
    expect((await w.app.call('report.followPage', { projectId: w.projectId })).place).toBeNull();
    expect(readFileSync(w.path, 'utf8')).toContain('Poser les prises');
  });
});
