/**
 * EC-51 (décision R-41, V7-08, LIV-20260930-1540-R ; lot R3 du chantier R) : choix de la destination d'un export.
 * Windows, macOS et Linux (`showOverwriteConfirmation`) : la fenêtre du système demande ; toute autre plateforme :
 * l'application demande avant de rendre un nom existant. Fenêtres simulées : le comportement réel des fenêtres
 * natives n'est pas vérifiable ici.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { chooseSaveTarget, type SaveDialogs } from '../../src/main/shell-handlers';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pos-save-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function fake(filePath: string | null, response = 0) {
  const calls: { save: unknown[]; box: { message?: string; buttons?: string[] }[] } = { save: [], box: [] };
  const dialogs = {
    showSaveDialog: async (...a: unknown[]) => {
      calls.save.push(a.at(-1));
      return { canceled: filePath === null, filePath: filePath ?? '' };
    },
    showMessageBox: async (...a: unknown[]) => {
      calls.box.push(a.at(-1) as { message?: string; buttons?: string[] });
      return { response, checkboxChecked: false };
    },
  } as unknown as SaveDialogs;
  return { dialogs, calls };
}

describe('shell.chooseSaveTarget (EC-51)', () => {
  it('annulé : null ; nouveau nom : aucune confirmation demandée', async () => {
    expect(await chooseSaveTarget(fake(null).dialogs, undefined, undefined, 'linux')).toBeNull();
    const f = fake(join(dir, 'nouveau.csv'));
    expect(await chooseSaveTarget(f.dialogs, undefined, { title: 'Exporter', filters: [{ name: 'CSV', extensions: ['csv'] }] }, 'linux')).toEqual({
      path: join(dir, 'nouveau.csv'),
      replaceConfirmed: false,
    });
    expect(f.calls.save[0]).toMatchObject({ title: 'Exporter', filters: [{ name: 'CSV', extensions: ['csv'] }], properties: ['showOverwriteConfirmation', 'createDirectory'] });
    expect(f.calls.box).toEqual([]);
  });

  it('nom existant sous Windows, macOS et Linux : confirmation de la fenêtre du système, pas de seconde question', async () => {
    writeFileSync(join(dir, 'a.csv'), 'x');
    for (const platform of ['win32', 'darwin', 'linux'] as const) {
      const f = fake(join(dir, 'a.csv'));
      expect(await chooseSaveTarget(f.dialogs, undefined, undefined, platform)).toEqual({ path: join(dir, 'a.csv'), replaceConfirmed: true });
      expect(f.calls.box).toEqual([]);
    }
  });

  it('nom existant sur une autre plateforme : l’application demande ; « Remplacer » confirme, « Annuler » renonce', async () => {
    writeFileSync(join(dir, 'a.csv'), 'x');
    const yes = fake(join(dir, 'a.csv'), 0);
    expect(await chooseSaveTarget(yes.dialogs, undefined, undefined, 'freebsd')).toEqual({ path: join(dir, 'a.csv'), replaceConfirmed: true });
    expect(yes.calls.box[0]).toMatchObject({ message: '« a.csv » existe déjà.', buttons: ['Remplacer', 'Annuler'] });
    const no = fake(join(dir, 'a.csv'), 1);
    expect(await chooseSaveTarget(no.dialogs, undefined, undefined, 'freebsd')).toBeNull();
  });
});
