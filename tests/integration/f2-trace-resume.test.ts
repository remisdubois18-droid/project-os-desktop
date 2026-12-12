/**
 * F2 étape 3 — la trace du dépôt : texte fixe, aucun nom ; propre au poste (ni dans le fichier fabriqué ensuite, ni dans la tête
 * d'historique, ni dans la relation) ; un compte à lecture partielle n'en lit aucun texte ; le dépôt est la dernière activité du
 * projet au portefeuille (conséquence dite). Postes simulés.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { splitFile } from './f1a-montage';
import { call, depositKit, type DepositKit } from './f2-montage';

let kit: DepositKit;
afterEach(() => kit?.env.cleanup());

const today = '2026-10-29';
const FIXED = 'Projet enregistré dans le dossier partagé';

const lastActivity = async (app: BackendApp, projectId: string) => (await call(app, 'portfolio.overview', { today })).rows.find((r: any) => r.projectId === projectId)?.lastActivity;

describe('F2 — trace du dépôt', () => {
  it('l’événement est de genre project_file_out, au nom du profil, texte fixe sans nom (projet, fichier, personne)', async () => {
    kit = await depositKit();
    const r = await kit.deposit();
    const ev = kit.paul.app.requireSession().db.get<any>("SELECT * FROM events WHERE entity_kind = 'project_file_out'")!;
    expect(ev).toMatchObject({ action: 'deposited', actor_name: 'Paul', project_id: kit.seed.projectId });
    const data = JSON.parse(ev.data);
    expect(data.summary).toBe(FIXED);
    expect(Object.keys(data).sort()).toEqual(['bodySha256', 'counts', 'events', 'summary']);
    for (const text of [ev.data, ev.changes ?? '', ev.entity_id]) {
      expect(String(text)).not.toContain('Déménagement');
      expect(String(text)).not.toContain('Paul');
      expect(String(text)).not.toContain(r.fileName);
    }
  });

  it('le dépôt devient la dernière activité du projet au portefeuille, avec son libellé', async () => {
    kit = await depositKit();
    const before = await lastActivity(kit.paul.app, kit.seed.projectId);
    expect(before?.summary).not.toBe(FIXED);
    await kit.deposit();
    const after = await lastActivity(kit.paul.app, kit.seed.projectId);
    expect(after?.summary).toBe(FIXED);
  });

  it('l’événement n’est ni dans le fichier fabriqué ensuite, ni dans la tête d’historique, ni dans la relation', async () => {
    kit = await depositKit();
    const first = await kit.deposit();
    const own = join(kit.env.root, 'mon-propre-fichier.posprojet');
    await call(kit.paul.app, 'projectfile.build', { projectId: kit.seed.projectId, filePath: own, plain: true });
    const { header, body } = splitFile(readFileSync(own));
    const events = body.tables.find((t: any) => t.name === 'events');
    const kinds = events.rows.map((r: any[]) => r[events.columns.indexOf('entity_kind')]);
    expect(kinds).not.toContain('project_file_out');
    expect(header.history.events).toBe(events.rows.length);
    const depositedHeader = splitFile(readFileSync(join(kit.reserved, first.fileName))).header;
    expect(header.history).toEqual(depositedHeader.history); // la tête d'historique n'a pas bougé
    // Relation de la copie locale avec son propre fichier : identique (le dépôt ne fait pas croire que la copie est « plus récente »).
    expect((await call(kit.paul.app, 'projectfile.inspect', { filePath: own })).relation).toBe('identical');
    expect((await call(kit.paul.app, 'projectfile.inspect', { filePath: join(kit.reserved, first.fileName) })).relation).toBe('identical');
  });
});

