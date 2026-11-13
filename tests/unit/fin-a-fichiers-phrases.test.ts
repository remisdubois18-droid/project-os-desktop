/** FIN-A, critère F1 : phrases des fichiers joints du dernier cycle — pleines phrases, accords, jamais « (s) ». */
import { describe, expect, it } from 'vitest';
import type { SyncFilesSummary } from '../../src/core/contracts/api/sync';
import { describeFiles } from '../../src/core/sync/files-summary';

const none: SyncFilesSummary = { at: '2026-11-13T10:00:00.000Z', deposited: 0, received: 0, materialized: 0, pending: 0, missing: 0, denied: 0, altered: 0 };

describe('describeFiles', () => {
  it('aucun fichier échangé : une phrase', () => {
    expect(describeFiles(none)).toEqual(['Aucun fichier joint échangé au dernier cycle.']);
  });
  it('singulier et pluriel accordés', () => {
    expect(describeFiles({ ...none, deposited: 1 })).toEqual(['1 fichier joint déposé au point.']);
    expect(describeFiles({ ...none, deposited: 3 })).toEqual(['3 fichiers joints déposés au point.']);
    expect(describeFiles({ ...none, received: 1 })).toEqual(['1 fichier joint reçu du point.']);
    expect(describeFiles({ ...none, materialized: 2 })).toEqual(['2 pièces jointes posées dans l’espace.']);
  });
  it('en attente, introuvables, refusés, d’un autre contenu : dits, avec la suite', () => {
    const lines = describeFiles({ ...none, pending: 1, missing: 2, denied: 1, altered: 2 });
    expect(lines).toHaveLength(4);
    expect(lines[0]).toMatch(/^1 fichier joint en attente/);
    expect(lines[1]).toMatch(/^2 fichiers joints introuvables/);
    expect(lines[2]).toMatch(/^1 fichier joint refusé/);
    expect(lines[3]).toMatch(/^2 fichiers d’un autre contenu/);
  });
  it('jamais « (s) »', () => {
    const all = describeFiles({ ...none, deposited: 2, received: 2, materialized: 2, pending: 2, missing: 2, denied: 2, altered: 2 });
    expect(all.join(' ')).not.toMatch(/\(s\)/);
  });
});
