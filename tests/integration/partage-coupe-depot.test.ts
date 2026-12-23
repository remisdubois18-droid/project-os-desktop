/**
 * Dossier partagé de projets coupé pendant un dépôt (chantier `partage-coupe`, étape 3) : refus qui le dit, jamais un projet à moitié
 * écrit, et le même dépôt accepté au retour sans reste.
 */
import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:fs', async (o) => (await import('../helpers/partage-coupe')).partageFs(await o()));
vi.mock('node:fs/promises', async (o) => (await import('../helpers/partage-coupe')).partagePromesses(await o()));

import { readProjectFile } from '../../src/backend/modules/projectfile/read';
import { judgeOf } from './f1a-montage';
import { pendingWritesOf } from '../../src/backend/workspace/pending-writes';
import { call, depositKit, type DepositKit } from './f2-montage';
import { partage, retablirPartage } from '../helpers/partage-coupe';

let kit: DepositKit;
afterEach(() => {
  retablirPartage();
  kit?.env.cleanup();
});

describe('dossier partagé coupé pendant un dépôt', () => {
  it('à chaque étape : « injoignable », aucun projet à moitié écrit ; au retour le même dépôt réussit et il ne reste rien', async () => {
    kit = await depositKit();
    partage.racine = kit.shared;
    const messages: Record<number, string> = {};
    let n = 0;
    let depose = null;
    while (depose === null && n < 200) {
      n += 1;
      Object.assign(partage, { appels: [], coupeAu: n, coupe: false });
      depose = await kit.deposit().catch((e: Error) => void (messages[n] = e.message)) ?? null;
      Object.assign(partage, { coupeAu: 0, coupe: false });
      for (const f of readdirSync(kit.shared, { recursive: true }) as string[]) {
        if (String(f).endsWith('.posprojet')) await readProjectFile(join(kit.shared, f), judgeOf(kit.paul)); // présent : entier
      }
    }
    expect(n).toBeGreaterThan(5);
    expect(Object.fromEntries(Object.entries(messages).filter(([, m]) => !/injoignable/.test(m)))).toEqual({});
    const encore = await kit.deposit();
    expect(encore.unchanged).toBe(true);
    expect(kit.files()).toEqual([encore.fileName]);
    expect((readdirSync(kit.shared, { recursive: true }) as string[]).filter((f) => String(f).endsWith('.project-os-tmp'))).toEqual([]);
  });

  it('un don coupé à chaque étape : au retour, donné avec son fichier ou pas donné et sans fichier', async () => {
    kit = await depositKit();
    partage.racine = kit.shared;
    const session = kit.paul.app.requireSession();
    const writes = pendingWritesOf(session);
    let enAttente = 0;
    let refuses = 0;
    for (let n = 1, fini = false; !fini && n < 200; n++) {
      Object.assign(partage, { appels: [], coupeAu: n, coupe: false });
      const r = await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: null }).catch(() => null);
      fini = !partage.coupe;
      Object.assign(partage, { coupeAu: 0, coupe: false });
      if (r?.filePending) enAttente += 1;
      if (r === null) refuses += 1;
      await writes.settle(true);
      expect(writes.waiting(() => true), `étape ${n}`).toBe(false);
      const ligne = session.db.get<{ file_name: string | null }>("SELECT file_name FROM project_relays WHERE state = 'open'");
      expect(kit.files().filter((f) => f.endsWith('.posprojet')), `étape ${n}`).toEqual(r === null ? [] : [r.fileName]);
      expect(ligne?.file_name, `étape ${n}`).toEqual(r?.fileName);
      expect(kit.files().filter((f) => f.endsWith('.project-os-tmp')), `étape ${n}`).toEqual([]);
      if (r) {
        await readProjectFile(join(kit.reserved, r.fileName), judgeOf(kit.paul));
        await call(kit.paul.app, 'projectfile.reclaim', { projectId: kit.seed.projectId, motive: 'Essai suivant' });
        rmSync(join(kit.reserved, r.fileName));
      }
    }
    expect(refuses).toBeGreaterThan(2);
    expect(enAttente).toBeGreaterThan(5);
    expect(session.db.all("SELECT key FROM workspace_meta WHERE key LIKE 'ecriture_partagee:%'")).toEqual([]);
  });
});
