/** D233-RECEPTION-SIGNAL (UC-42, UC-26) : phrases du bandeau des versions reçues non posées ou non vérifiées, et bilan sans les champs. */
import { describe, expect, it } from 'vitest';
import type { SyncFilesSummary } from '../../src/core/contracts/api/sync';
import { describeNotPlaced, summarizeFiles } from '../../src/core/sync/files-summary';
import { motsInterdits } from '../e2e/helpers/w4-3-mots';

const none: SyncFilesSummary = { at: '2026-11-16T10:00:00.000Z', deposited: 0, received: 0, materialized: 0, pending: 0, missing: 0, denied: 0, altered: 0 };
const empty = { deposited: 0, received: 0, materialized: 0, pending: new Set<string>(), missing: new Set<string>() };

describe('describeNotPlaced', () => {
  it('rien de compté : aucune ligne', () => {
    expect(describeNotPlaced(none)).toEqual([]);
    expect(describeNotPlaced({ ...none, notPlaced: 0, unverified: 0 })).toEqual([]);
  });

  it('une version non posée : le texte exact au singulier', () => {
    expect(describeNotPlaced({ ...none, notPlaced: 1 })).toEqual([
      '1 version reçue (document ou modèle) n’est pas posée à sa place : un dossier de son chemin est un lien ou n’est plus à sa place, ou la pose a échoué (dossier ou disque inaccessible). Si un dossier a été remplacé, remettez-le à sa place ; une nouvelle tentative a lieu à chaque synchronisation. Project OS n’a rien lu, écrit ni retiré à travers un lien, et la modification reçue est gardée : le point fait foi.',
    ]);
  });

  it('plusieurs versions non posées : le texte exact au pluriel', () => {
    expect(describeNotPlaced({ ...none, notPlaced: 2 })).toEqual([
      '2 versions reçues (document ou modèle) ne sont pas posées à leur place : un dossier de leur chemin est un lien ou n’est plus à sa place, ou la pose a échoué (dossier ou disque inaccessible). Si un dossier a été remplacé, remettez-le à sa place ; une nouvelle tentative a lieu à chaque synchronisation. Project OS n’a rien lu, écrit ni retiré à travers un lien, et les modifications reçues sont gardées : le point fait foi.',
    ]);
  });

  it('versions non vérifiées : singulier et pluriel', () => {
    expect(describeNotPlaced({ ...none, unverified: 1 })).toEqual([
      '1 version reçue n’a pas pu être vérifiée à sa place (fichier occupé ou illisible pour ce poste, par exemple ouvert dans une autre application) : rien n’a été écrasé ; nouvel essai à la prochaine synchronisation.',
    ]);
    expect(describeNotPlaced({ ...none, unverified: 3 })).toEqual([
      '3 versions reçues n’ont pas pu être vérifiées à leur place (fichiers occupés ou illisibles pour ce poste, par exemple ouverts dans une autre application) : rien n’a été écrasé ; nouvel essai à la prochaine synchronisation.',
    ]);
  });

  it('les deux compteurs : deux lignes, les non posées d’abord', () => {
    const lines = describeNotPlaced({ ...none, notPlaced: 1, unverified: 2 });
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^1 version reçue \(document ou modèle\) n’est pas posée/);
    expect(lines[1]).toMatch(/^2 versions reçues n’ont pas pu être vérifiées/);
  });

  it('jamais « (s) », jamais de mot proscrit, jamais de promesse de pose, jamais « d’un autre contenu »', () => {
    for (const s of [{ notPlaced: 1 }, { notPlaced: 5 }, { unverified: 1 }, { unverified: 4 }, { notPlaced: 2, unverified: 2 }]) {
      for (const line of describeNotPlaced({ ...none, ...s })) {
        expect(line).not.toMatch(/\(s\)/);
        expect(motsInterdits(line).map(([nom]) => nom)).toEqual([]);
        expect(line).not.toMatch(/sera posée|seront posées/);
        expect(line).not.toMatch(/d’un autre contenu/);
      }
    }
  });
});

describe('summarizeFiles : les deux champs', () => {
  it('rien de compté : les champs sont absents (jamais 0 écrit)', () => {
    const s = summarizeFiles({ ...empty, notPlaced: new Set(), unverified: new Set() }, none.at);
    expect('notPlaced' in s).toBe(false);
    expect('unverified' in s).toBe(false);
    expect(summarizeFiles(empty, none.at)).toEqual(s);
  });

  it('comptés : le nombre d’éléments de chaque ensemble', () => {
    const s = summarizeFiles({ ...empty, notPlaced: new Set(['/a', '/b']), unverified: new Set(['/c']) }, none.at);
    expect(s.notPlaced).toBe(2);
    expect(s.unverified).toBe(1);
  });
});
