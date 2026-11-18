/**
 * SAV-4 (UC-03 ; fiche SAV § 4.A 6 ; revue D-250, constat 1) — un compte sans le droit de sauvegarder qui clique « Annuler »
 * pendant un passage de la sauvegarde programmée reçoit un refus du noyau : ce refus lui est dit, et le bouton redevient
 * actif (il restait figé sur « Annulation… », le refus avalé). Sans jsdom : l'aide `askCancel` tourne contre un faux client ;
 * le rendu du refus est lu dans la source de `OperationProgress`.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import source from '../../src/renderer/features/backup/common.tsx?raw';

const S = vi.hoisted(() => ({ refuse: null as string | null, calls: [] as string[] }));

vi.mock('../../src/renderer/api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/renderer/api/client')>();
  return {
    ...real,
    call: async (method: string) => {
      S.calls.push(method);
      if (method === 'backup.cancel' && S.refuse !== null) throw new real.ApiError('FORBIDDEN', S.refuse);
      return { cancelled: true };
    },
  };
});

const { askCancel } = await import('../../src/renderer/features/backup/common');

const REFUS = 'La sauvegarde programmée en cours ne peut être annulée que par un compte qui a le droit de sauvegarder l’espace : attendez sa fin ou demandez à l’administrateur.';

beforeEach(() => {
  S.refuse = null;
  S.calls = [];
});

describe('« Annuler » refusé pendant une sauvegarde programmée', () => {
  it('le refus du noyau est rendu tel quel', async () => {
    S.refuse = REFUS;
    expect(await askCancel()).toBe(REFUS);
    expect(S.calls).toEqual(['backup.cancel']);
  });

  it('annulation acceptée : aucun message', async () => {
    expect(await askCancel()).toBeNull();
  });

  it('OperationProgress affiche le refus (role="alert") et rend le bouton actif', () => {
    const body = source.slice(source.indexOf('export function OperationProgress'));
    // Annulation acceptée : seule la barre de tête en est prévenue (`onCancelAccepted`, pour annoncer « annulée ») ; refus :
    // affiché, bouton de nouveau actif.
    expect(body).toMatch(/askCancel\(\)\.then\(\(refus\) => \{\s*if \(refus === null\) return onCancelAccepted\?\.\(\);\s*setAsked\(false\);\s*setRefusal\(refus\);/);
    expect(body).toMatch(/role="alert" data-testid="backup-cancel-refused">\s*\{refusal\}/);
    expect(body).not.toMatch(/void call\('backup\.cancel'\)/);
  });
});
