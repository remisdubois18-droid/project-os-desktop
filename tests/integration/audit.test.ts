/** Chantier A — journal d'audit de l'espace (UC-37) : filtres, pagination, export CSV, intégrité. */
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';

/** Mot de passe des fichiers chiffrés produits par les tests (SEC-01). */
const PW = 'mot-de-passe-de-test';
/** Texte en clair d'un export chiffré POSENC produit par le test. */
const decryptedText = async (path: string) => (await decryptPayload(path, { password: PW })).plain.toString('utf8');

let r: string;
const apps: BackendApp[] = [];
const make = (installation: string, userName: string) => {
  const app = new BackendApp({ rememberWithoutProtection: true,
    settingsDir: join(r, `reglages-${installation}`),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(r, 'espaces'),
    defaultUserName: userName,
  });
  apps.push(app);
  return app;
};

let app: BackendApp;
let p1: string;
let p2: string;
let camille: string;
let dominique: string;

beforeEach(async () => {
  r = mkdtempSync(join(tmpdir(), 'pos-audit-'));
  const dir = join(r, 'espaces', 'e');
  // Deux personnes travaillent tour à tour dans le même espace (deux postes).
  const a = make('poste1', 'Camille');
  await a.call('workspace.create', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir, name: 'Espace audité' });
  p1 = (await a.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
  const act = await a.call('items.create', { projectId: p1, typeKey: 'action', title: 'Rédiger la note', fields: { priorite: 'haute' } });
  await a.call('items.update', { id: act.id, rev: act.rev, title: 'Rédiger la note de cadrage' });
  camille = (await a.call('profile.get')).id;
  a.dispose();
  app = make('poste2', 'Dominique');
  await app.call('workspace.open', { password: 'essai-chiffrement', rememberOnStation: true, directory: dir });
  dominique = (await app.call('profile.get')).id;
  p2 = (await app.call('projects.create', { name: 'Déménagement', methodKey: 'builtin.simple' })).id;
  const dec = await app.call('items.create', { projectId: p2, typeKey: 'decision', title: 'Retenir le prestataire' });
  const act2 = await app.call('items.create', { projectId: p2, typeKey: 'action', title: 'Préparer les cartons' });
  await app.call('links.create', { projectId: p2, fromId: act2.id, toId: dec.id, kind: 'relates' });
});
afterEach(() => {
  for (const a of apps.splice(0)) a.dispose();
  rmSync(r, { recursive: true, force: true });
});

describe('journal de l’espace (UC-37)', () => {
  it('liste tous les événements, du plus récent au plus ancien, avec libellés lisibles', async () => {
    const page = await app.call('backup.auditQuery', {});
    const all = await app.call('history.list', { limit: 1000 });
    expect(page.total).toBe(all.length);
    expect(page.events.map((e) => e.seq)).toEqual(all.slice(0, 50).map((e) => e.seq));
    const link = page.events.find((e) => e.entityKind === 'link')!;
    expect(link.subject).toMatch(/^A-1 → D-1 \(lien\)$/);
    const upd = page.events.find((e) => e.action === 'updated')!;
    expect(upd).toMatchObject({ actorName: 'Camille', projectName: 'Refonte intranet', itemTypeKey: 'action', subject: 'A-1 « Rédiger la note de cadrage »' });
    expect(upd.changes).toEqual([{ field: 'title', before: 'Rédiger la note', after: 'Rédiger la note de cadrage' }]);
  });

  it('nomme une extrémité de remplacement (`link_ends`) dans le sujet d’un lien', async () => {
    // Lot L5 : la cible du lien n'est pas dans `items` sur ce poste (copie réduite) mais sa référence est
    // livrée par la ligne `link_ends` — l'audit la nomme au lieu d'un « ? » muet.
    const db = app.requireSession().db;
    const from = db.get<{ id: string; ref: string }>(`SELECT id, ref FROM items WHERE project_id = ? AND type_key = 'action'`, p2)!;
    db.run(`INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES ('l-posed', ?, ?, 'objet-de-b', 'depends_on', '2026-10-09T00:00:00Z', 'Point')`, p2, from.id);
    db.run(
      `INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at)
       VALUES ('l-posed', 'objet-de-b', ?, 'B-12', 'Fournir le réseau', 'En cours', 'active', 0, '2026-10-09T12:00:00Z')`,
      p2,
    );
    db.run(
      `INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, data)
       VALUES ('ev-link-posed', '2026-10-09T12:00:00Z', NULL, 'Point', ?, 'link', 'l-posed', 'created', ?)`,
      p2,
      JSON.stringify({ fromId: from.id, toId: 'objet-de-b', kind: 'depends_on' }),
    );
    const page = await app.call('backup.auditQuery', { elementTypes: ['link'] });
    const posed = page.events.find((e) => e.entityId === 'l-posed')!;
    expect(posed.subject).toBe(`${from.ref} → B-12 (dépendance)`);
  });

  it('filtre par projet, hors projet, type d’élément, auteur, période et texte', async () => {
    const byProject = await app.call('backup.auditQuery', { projectId: p1 });
    expect(byProject.total).toBeGreaterThan(0);
    expect(byProject.events.every((e) => e.projectId === p1)).toBe(true);

    const outside = await app.call('backup.auditQuery', { projectId: null });
    expect(outside.events.length).toBeGreaterThan(0);
    expect(outside.events.every((e) => e.projectId === null)).toBe(true);

    const decisions = await app.call('backup.auditQuery', { elementTypes: ['item:decision'] });
    expect(decisions.events.map((e) => e.subject)).toEqual(['D-1 « Retenir le prestataire »']);
    const projectsOrLinks = await app.call('backup.auditQuery', { elementTypes: ['project', 'link'] });
    expect(new Set(projectsOrLinks.events.map((e) => e.entityKind))).toEqual(new Set(['project', 'link']));

    const byDominique = await app.call('backup.auditQuery', { actorIds: [dominique] });
    expect(byDominique.events.every((e) => e.actorName === 'Dominique')).toBe(true);
    const byCamille = await app.call('backup.auditQuery', { actorIds: [camille], projectId: p1 });
    expect(byCamille.events.map((e) => e.action).sort()).toEqual(['created', 'created', 'updated']);
    expect(byCamille.total + (await app.call('backup.auditQuery', { actorIds: [dominique], projectId: p1 })).total).toBe(byProject.total);

    const future = await app.call('backup.auditQuery', { from: '2999-01-01T00:00:00.000Z' });
    expect(future.total).toBe(0);
    const past = await app.call('backup.auditQuery', { to: '2000-01-01T00:00:00.000Z' });
    expect(past.total).toBe(0);
    const now = await app.call('backup.auditQuery', { from: '2000-01-01T00:00:00.000Z', to: '2999-01-01T00:00:00.000Z' });
    expect(now.total).toBe((await app.call('backup.auditQuery', {})).total);

    const text = await app.call('backup.auditQuery', { text: 'cartons' });
    expect(text.events.map((e) => e.subject)).toEqual(['A-1 « Préparer les cartons »']);
    const accent = await app.call('backup.auditQuery', { text: 'Déménagement' });
    expect(accent.events.length).toBeGreaterThan(0);
    // Les jokers SQL sont traités comme du texte.
    expect((await app.call('backup.auditQuery', { text: '%' })).total).toBe(0);
  });

  it('pagine avec total, limite et décalage', async () => {
    const total = (await app.call('backup.auditQuery', {})).total;
    const first = await app.call('backup.auditQuery', { limit: 3, offset: 0 });
    const second = await app.call('backup.auditQuery', { limit: 3, offset: 3 });
    expect(first).toMatchObject({ total, limit: 3, offset: 0 });
    expect(first.events).toHaveLength(3);
    expect(second.events[0]!.seq).toBeLessThan(first.events[2]!.seq);
    const last = await app.call('backup.auditQuery', { limit: 3, offset: total - 1 });
    expect(last.events).toHaveLength(1);
    await expect(app.call('backup.auditQuery', { limit: 0 })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('fournit les valeurs de filtres (projets, auteurs, types avec libellés de la méthode)', async () => {
    const f = await app.call('backup.auditFacets');
    expect(f.projects.map((p) => p.name)).toEqual(['Déménagement', 'Refonte intranet']);
    expect(f.actors.map((a) => a.name)).toEqual(['Camille', 'Dominique']);
    expect(f.elementTypes).toEqual(
      expect.arrayContaining([
        { value: 'item:action', label: 'Élément — Action' },
        { value: 'item:decision', label: 'Élément — Décision' },
        { value: 'project', label: 'Projet' },
        { value: 'link', label: 'Lien' },
        { value: 'method', label: 'Méthode' },
      ]),
    );
    expect(f.hasWorkspaceEvents).toBe(true);
  });

  it('exporte en CSV tous les événements filtrés (formats:csv:export), fichier chiffré', async () => {
    const dest = join(r, 'journal.csv');
    const res = await app.call('backup.auditExportCsv', { projectId: p2, destination: dest, password: PW });
    const total = (await app.call('backup.auditQuery', { projectId: p2 })).total;
    expect(res.rows).toBe(total);
    expect(res.encrypted).toBe(true);
    // L'enveloppe POSENC n'est pas du CSV : le texte n'apparaît qu'au déchiffrement.
    expect(readFileSync(dest, 'utf8')).not.toContain('N°;Date');
    const text = await decryptedText(dest);
    expect(text.startsWith('﻿N°;Date (UTC);Auteur;Projet;')).toBe(true);
    const lines = text.trim().split('\r\n');
    expect(lines).toHaveLength(total + 1);
    expect(text).toContain('A-1 → D-1 (lien)');
    expect(text).toContain('Déménagement');
    await expect(app.call('backup.auditExportCsv', { destination: join(r, 'espaces', 'e', 'x.csv'), password: PW })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('export CSV : un fichier existant n’est remplacé que si la personne l’a confirmé (R-41, EC-51)', async () => {
    const dest = join(r, 'journal.csv');
    const first = await app.call('backup.auditExportCsv', { destination: dest, password: PW });
    expect(first).toMatchObject({ path: dest, replaced: false });
    // Sans confirmation : CONFLICT, fichier intact.
    const bytes = readFileSync(dest, 'utf8');
    for (const overwrite of [undefined, false]) {
      await expect(app.call('backup.auditExportCsv', { destination: dest, password: PW, ...(overwrite === undefined ? {} : { overwrite }) })).rejects.toMatchObject({ code: 'CONFLICT' });
      expect(readFileSync(dest, 'utf8')).toBe(bytes);
    }
    // Confirmé : remplacement atomique, contenu CSV lisible au déchiffrement, `replaced` rendu.
    const second = await app.call('backup.auditExportCsv', { destination: dest, password: PW, overwrite: true });
    expect(second).toMatchObject({ path: dest, replaced: true });
    const text = await decryptedText(dest);
    expect(text.startsWith('﻿N°;Date (UTC);Auteur;Projet;')).toBe(true);
    // Jamais dans l'espace, même confirmé ; dossier absent : refus lisible ; aucun temporaire laissé.
    await expect(app.call('backup.auditExportCsv', { destination: join(r, 'espaces', 'e', 'x.csv'), password: PW, overwrite: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('backup.auditExportCsv', { destination: join(r, 'absent', 'journal.csv'), password: PW })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(readdirSync(r).filter((n) => n.includes('project-os-tmp'))).toEqual([]);
  });

  it('contrôle l’intégrité : protections actives, numérotation continue ; détecte une altération hors application', async () => {
    const ok = await app.call('backup.auditIntegrity');
    expect(ok).toMatchObject({ ok: true, missing: 0, protections: { noUpdate: true, noDelete: true }, firstSeq: 1 });
    expect(ok.lastSeq).toBe(ok.events);
    // Le journal reste non modifiable par l'application.
    const db = app.currentSession!.db;
    expect(() => db.run('DELETE FROM events WHERE seq = 2')).toThrow(/IMMUTABLE/);
    // Altération délibérée hors application (suppression des protections puis d'un événement).
    db.exec('DROP TRIGGER events_no_delete');
    db.run('DELETE FROM events WHERE seq = 2');
    const ko = await app.call('backup.auditIntegrity');
    expect(ko).toMatchObject({ ok: false, missing: 1, protections: { noUpdate: true, noDelete: false } });
    expect(ko.messages.join(' ')).toMatch(/manquant/);
  });

  it('exige un espace ouvert', async () => {
    await app.call('workspace.close');
    await expect(app.call('backup.auditQuery', {})).rejects.toMatchObject({ code: 'WORKSPACE_NOT_OPEN' });
  });
});
