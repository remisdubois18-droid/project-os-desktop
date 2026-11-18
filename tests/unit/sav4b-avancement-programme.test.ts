/**
 * Fiche SAV § 4.A 6 (D-252, relecture constat 2) — `OperationTracker.progress().scheduled` : vrai pendant un passage de la
 * sauvegarde programmée (minuteur ou « Sauvegarder maintenant ») à toute étape, faux pour toute opération hors programmation
 * (Créer, Vérifier, Restaurer, Exporter), y compris une sauvegarde créée à la main.
 */
import { describe, expect, it } from 'vitest';
import type { BackupOperationKind } from '../../src/core/contracts/api/backup';
import { OperationTracker } from '../../src/backend/modules/backup/operation';

const KINDS: BackupOperationKind[] = ['create', 'inspect', 'restore', 'export'];

async function seenDuring(ops: OperationTracker, kind: BackupOperationKind, opts?: { scheduled?: boolean }) {
  const seen: (boolean | undefined)[] = [];
  await ops.run(
    kind,
    'Départ',
    async (ctl) => {
      seen.push(ops.progress()?.scheduled);
      ctl.onProgress?.({ phase: 'Copie et compression', doneBytes: 5, totalBytes: 10, currentEntry: 'files/a.txt' });
      expect(ops.progress()).toMatchObject({ phase: 'Copie et compression' });
      seen.push(ops.progress()?.scheduled);
    },
    opts,
  );
  return seen;
}

describe('avancement : opération programmée ou non', () => {
  it.each(KINDS)('« %s » hors programmation : jamais signalée comme programmée, à toute étape', async (kind) => {
    const ops = new OperationTracker();
    expect(await seenDuring(ops, kind)).toEqual([false, false]);
    expect(await seenDuring(ops, kind, { scheduled: false })).toEqual([false, false]);
    expect(ops.progress()).toBeNull();
  });

  it('passage programmé : signalé à toute étape, même après le changement de phase', async () => {
    const ops = new OperationTracker();
    expect(await seenDuring(ops, 'create', { scheduled: true })).toEqual([true, true]);
    expect(ops.progress()).toBeNull();
  });
});
