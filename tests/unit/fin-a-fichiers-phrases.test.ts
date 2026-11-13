/** FIN-A, critère F1 : phrases des fichiers joints du dernier cycle — pleines phrases, accords, jamais « (s) ». */
import { describe, expect, it } from 'vitest';
import type { SyncFilesSummary } from '../../src/core/contracts/api/sync';
import { describeFiles, summarizeFiles } from '../../src/core/sync/files-summary';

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

/** AUD-7 (constat 5 d'ORCH) : phrases complètes, singulier et pluriel de chaque compteur, comparées en entier. */
describe('describeFiles : phrases complètes (1 et 2 de chaque compteur)', () => {
  const one = (k: keyof SyncFilesSummary, n: number) => describeFiles({ ...none, [k]: n });
  it.each([
    ['deposited', 1, '1 fichier joint déposé au point.'],
    ['deposited', 2, '2 fichiers joints déposés au point.'],
    ['received', 1, '1 fichier joint reçu du point.'],
    ['received', 2, '2 fichiers joints reçus du point.'],
    ['materialized', 1, '1 pièce jointe posée dans l’espace.'],
    ['materialized', 2, '2 pièces jointes posées dans l’espace.'],
    ['pending', 1, '1 fichier joint en attente : nouvel essai à la prochaine synchronisation.'],
    ['pending', 2, '2 fichiers joints en attente : nouvel essai à la prochaine synchronisation.'],
    ['missing', 1, '1 fichier joint introuvable au point et sur ce poste : les écritures sont synchronisées sans le fichier.'],
    ['missing', 2, '2 fichiers joints introuvables au point et sur ce poste : les écritures sont synchronisées sans le fichier.'],
    ['denied', 1, '1 fichier joint refusé : le compte de ce poste n’écrit pas dans le projet au point.'],
    ['denied', 2, '2 fichiers joints refusés : le compte de ce poste n’écrit pas dans le projet au point.'],
    ['deniedTemplates', 1, '1 modèle de document refusé : le compte de ce poste ne peut pas déposer de modèle dans l’espace de l’équipe au point.'],
    ['deniedTemplates', 2, '2 modèles de document refusés : le compte de ce poste ne peut pas déposer de modèle dans l’espace de l’équipe au point.'],
    ['altered', 1, '1 fichier d’un autre contenu que la version reçue : gardé tel quel, jamais écrasé.'],
    ['altered', 2, '2 fichiers d’un autre contenu que la version reçue : gardés tels quels, jamais écrasés.'],
  ] as const)('%s = %i', (k, n, phrase) => {
    expect(one(k, n)).toEqual([phrase]);
  });
});

describe('summarizeFiles : un fichier refusé n’est compté qu’une fois, les modèles à part', () => {
  const base = { deposited: 0, received: 0, materialized: 0, pending: new Set<string>(), missing: new Set<string>() };
  it('refusé et aussi dans « en attente » : seulement refusé', () => {
    expect(summarizeFiles({ ...base, pending: new Set(['a', 'b']), denied: new Set(['a']) }, 'T')).toEqual({ at: 'T', deposited: 0, received: 0, materialized: 0, pending: 1, missing: 0, denied: 1, altered: 0, deniedTemplates: 0 });
  });
  it('modèle refusé : compté « modèle », pas « fichier joint refusé », pas « en attente »', () => {
    const r = summarizeFiles({ ...base, pending: new Set(['m', 'p']), denied: new Set(['m', 'q']), spaceDenied: new Set(['m']) }, 'T');
    expect(r).toMatchObject({ pending: 1, denied: 1, deniedTemplates: 1 });
  });
  it('compteurs transmis tels quels', () => {
    expect(summarizeFiles({ deposited: 3, received: 4, materialized: 5, pending: new Set(), missing: new Set(['x']), altered: new Set(['y', 'z']) }, 'T')).toEqual({ at: 'T', deposited: 3, received: 4, materialized: 5, pending: 0, missing: 1, denied: 0, altered: 2, deniedTemplates: 0 });
  });
});
