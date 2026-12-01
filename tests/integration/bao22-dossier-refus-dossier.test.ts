/**
 * BAO-22 (reprise) — `analysis.exportPdf` : une destination qui est un dossier existant est refusée tout de suite
 * (`VALIDATION`, « Le chemin indiqué est un dossier : ajoutez un nom de fichier. »), avant toute lecture et toute
 * impression, aussi pour un dossier nommé sans extension (« Exports », qui deviendrait « Exports.pdf »). Un nom neuf est permis.
 */
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

const PHRASE = 'Le chemin indiqué est un dossier : ajoutez un nom de fichier.';
let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let projectId: string;
let dossierId: string;
let calls: string[];

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
  dossierId = (await app.call('analysis.create', { projectId, kind: 'opportunity', title: 'Dossier' })).id;
  calls = [];
  const original = app.call.bind(app);
  vi.spyOn(app as unknown as { call: (m: string, p?: unknown) => Promise<unknown> }, 'call').mockImplementation((method: string, params?: unknown) => {
    calls.push(method);
    return (original as (m: string, p?: unknown) => Promise<unknown>)(method, params);
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  env.cleanup();
});

const exportTo = (targetPath: string) => app.call('analysis.exportPdf', { projectId, id: dossierId, targetPath });

describe('destination qui est un dossier', () => {
  it.each(['Exports.pdf', 'Exports'])('Hugo : le dossier existant « %s » est refusé, rien lu, rien imprimé, rien écrit', async (name) => {
    const dir = join(env.root, name);
    mkdirSync(dir);
    calls = [];
    await expect(exportTo(dir)).rejects.toMatchObject({ code: 'VALIDATION', message: PHRASE });
    expect(calls.filter((m) => m !== 'analysis.exportPdf')).toEqual([]);
    expect(printer.calls).toHaveLength(0);
    expect(readdirSync(dir)).toEqual([]);
    expect(existsSync(`${dir}.pdf`) && name === 'Exports').toBe(false);
  });

  it('Nadia : un nom neuf est permis (témoin)', async () => {
    const target = join(env.root, 'Neuf.pdf');
    const r = await exportTo(target);
    expect(r.path).toBe(target);
    expect(existsSync(target)).toBe(true);
    expect(printer.calls).toHaveLength(1);
  });
});
