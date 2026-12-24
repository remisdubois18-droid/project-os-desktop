/**
 * D-543 — Registre des décisions exporté (UC-17) : hors équipe, il garde les décisions du portefeuille ; pour un projet partagé dans une
 * équipe, elles n'y sont pas, car il peut aller à un membre qui n'est pas administrateur. Il n'en dit rien : seul l'écran le dit.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv } from '../helpers/backend';
import { equipe, partout } from '../helpers/equipe-droits';
import { fermerPostes } from '../helpers/postes';
import { zipEntries } from '../fixtures/formats/odf-builder';

const fermer: (() => void)[] = [];
afterEach(() => {
  fermerPostes();
  fermer.splice(0).forEach((f) => f());
});

async function decisions(app: BackendApp, projectId: string): Promise<void> {
  const demande = await app.call('portfolio.createRequest', { title: 'Refaire la toiture' });
  const acceptee = await app.call('portfolio.decideRequest', { id: demande.id, rev: demande.rev, outcome: 'accepted', note: 'Urgent' });
  await app.call('portfolio.convertRequest', { id: demande.id, rev: acceptee.rev, projectId });
  await app.call('portfolio.recordArbitration', { title: 'Reporter la toiture', decidedOn: '2026-10-29', decision: 'Le budget va au gymnase.', projects: [{ projectId }] });
}
/** Tout le texte de la feuille écrite. */
async function exporter(app: BackendApp, projectId: string, dossier: string): Promise<{ rows: number; texte: string; leftOut?: string | undefined }> {
  const r = await app.call('documents.exportRegister', { projectId, register: 'decisions', today: '2026-11-01', format: 'xlsx', targetPath: join(dossier, 'decisions.xlsx') });
  return { rows: r.rows, leftOut: r.leftOut, texte: zipEntries(r.path).map((e) => e.data.toString('utf8')).join('\n') };
}

describe('registre des décisions exporté', () => {
  it('hors équipe : la demande et l’arbitrage y sont, comme à l’écran', async () => {
    const env = testEnv();
    fermer.push(() => env.cleanup());
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'espace'), name: 'Espace' });
    const { id } = await app.call('projects.create', { name: 'Site public', methodKey: 'builtin.simple' });
    await decisions(app, id);
    await app.call('items.create', { projectId: id, typeKey: 'decision', title: 'Choisir l’hébergeur' });
    const { rows, texte, leftOut } = await exporter(app, id, env.root);
    expect(rows).toBe(3);
    expect(leftOut).toBeUndefined();
    for (const mot of ['Refaire la toiture', 'Reporter la toiture', 'hébergeur', '3 décisions.']) expect(texte.includes(mot), mot).toBe(true);
  });

  it('projet partagé : elles n’y sont pas, seul l’écran le dit, et celui de l’administrateur les garde', async () => {
    const { a, b, projet } = await equipe(partout('edit'));
    await decisions(a.app, projet);
    // Rien d'autre à écrire : le refus dit pourquoi, au lieu de dire vide un registre que l'écran montre plein.
    await expect(exporter(a.app, projet, a.env.root)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('entre administrateurs') });
    await a.app.call('items.create', { projectId: projet, typeKey: 'decision', title: 'Choisir l’hébergeur' });
    const { rows, texte, leftOut } = await exporter(a.app, projet, a.env.root);
    expect(rows).toBe(1);
    expect(leftOut).toContain('entre administrateurs');
    for (const mot of ['hébergeur', '1 décision.']) expect(texte.includes(mot), mot).toBe(true);
    for (const mot of ['toiture', 'gymnase', 'Arbitr', 'DEM-', 'ortefeuille', 'administrateur']) expect(texte.includes(mot), mot).toBe(false);
    expect((await a.app.call('decisions.register', { projectId: projet })).entries).toHaveLength(3);
    // Chez un membre, rien n'a été laissé de côté : ni l'écran ni le fichier ne parlent du portefeuille.
    await b.app.call('items.create', { projectId: projet, typeKey: 'decision', title: 'Choisir le prestataire' });
    const chezB = await exporter(b.app, projet, b.env.root);
    expect(chezB.leftOut).toBeUndefined();
    expect(chezB.texte.includes('ortefeuille')).toBe(false);
  });
});

describe('dernières modifications du tableau de bord exporté', () => {
  it('projet partagé : celles du portefeuille n’y sont pas, et les plus récentes du projet prennent leur place', async () => {
    const { a, projet } = await equipe(partout('edit'));
    for (let i = 1; i <= 9; i++) await a.app.call('items.create', { projectId: projet, typeKey: 'decision', title: `Choix numéro ${i}` });
    await decisions(a.app, projet);
    for (let i = 0; i < 5; i++) await a.app.call('portfolio.recordArbitration', { title: 'Reporter la toiture', decidedOn: '2026-10-29', decision: 'Le budget va au gymnase.', projects: [{ projectId: projet }] });
    const r = await a.app.call('documents.exportDashboard', { projectId: projet, today: '2026-11-01', sections: ['activity'], format: 'xlsx', targetPath: join(a.env.root, 'tableau.xlsx') });
    const texte = zipEntries(r.path).map((e) => e.data.toString('utf8')).join('\n');
    for (const mot of ['Choix numéro 9', 'Choix numéro 2']) expect(texte.includes(mot), mot).toBe(true);
    for (const mot of ['toiture', 'rbitrage', 'ortefeuille', 'DEM-']) expect(texte.includes(mot), mot).toBe(false);
  });
});
