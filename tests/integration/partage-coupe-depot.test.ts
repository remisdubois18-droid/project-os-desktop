/**
 * Dossier partagé de projets coupé pendant un dépôt (chantier `partage-coupe`, étape 3) : refus qui le dit, jamais un projet à moitié
 * écrit, et le même dépôt accepté au retour sans reste.
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:fs', async (o) => (await import('../helpers/partage-coupe')).partageFs(await o()));
vi.mock('node:fs/promises', async (o) => (await import('../helpers/partage-coupe')).partagePromesses(await o()));

import { readProjectFile } from '../../src/backend/modules/projectfile/read';
import { judgeOf } from './f1a-montage';
import { depositKit, type DepositKit } from './f2-montage';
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
});
