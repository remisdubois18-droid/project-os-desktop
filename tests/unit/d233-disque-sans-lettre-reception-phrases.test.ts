/**
 * D233-DISQUE-SANS-LETTRE, étape 2 (UC-42, UC-26) : phrase du bandeau pour les versions non posées parce qu'un dossier de leur chemin
 * est un disque monté sans lettre de lecteur, et bilan. `notPlacedUnlettered` est une **partie** de `notPlaced` (qui garde le total) :
 * la phrase générique ne compte que le reste, jamais de double compte. La fin de la phrase recopie `MOUNT_ADVICE`
 * (`src/backend/workspace/mount-port.ts`, que le noyau ne peut pas importer) : l'égalité des deux textes est gardée ici.
 */
import { describe, expect, it } from 'vitest';
import { MOUNT_ADVICE } from '../../src/backend/workspace/mount-port';
import type { SyncFilesSummary } from '../../src/core/contracts/api/sync';
import { describeNotPlaced, summarizeFiles } from '../../src/core/sync/files-summary';
import { motsInterdits } from '../e2e/helpers/w4-3-mots';

const none: SyncFilesSummary = { at: '2026-11-16T10:00:00.000Z', deposited: 0, received: 0, materialized: 0, pending: 0, missing: 0, denied: 0, altered: 0 };
const empty = { deposited: 0, received: 0, materialized: 0, pending: new Set<string>(), missing: new Set<string>() };

const SINGULIER =
  '1 version n’est pas posée : un dossier de son chemin est un disque monté sans lettre de lecteur, que Project OS ne peut pas vérifier. La modification est gardée. Retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier), puis synchronisez de nouveau.';
const PLURIEL =
  '2 versions ne sont pas posées : un dossier de leur chemin est un disque monté sans lettre de lecteur, que Project OS ne peut pas vérifier. Les modifications sont gardées. Retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier), puis synchronisez de nouveau.';
const GENERIQUE_2 =
  '2 versions (document ou modèle) ne sont pas posées à leur place : un dossier de leur chemin est un lien ou n’est plus à sa place, ou la pose a échoué (dossier ou disque inaccessible). Si un dossier a été remplacé, remettez-le à sa place ; une nouvelle tentative a lieu à chaque synchronisation. Project OS n’a rien lu, écrit ni retiré à travers un lien, et les modifications sont gardées : le point fait foi.';
const NON_VERIFIEE =
  '1 version n’a pas pu être vérifiée à sa place (fichier occupé ou illisible pour ce poste, par exemple ouvert dans une autre application) : rien n’a été écrasé ; nouvel essai à la prochaine synchronisation.';

describe('describeNotPlaced : la phrase du disque monté sans lettre', () => {
  it('une version, toutes sous un disque sans lettre : le texte exact au singulier, une seule ligne, sans la phrase générique', () => {
    expect(describeNotPlaced({ ...none, notPlaced: 1, notPlacedUnlettered: 1 })).toEqual([SINGULIER]);
  });

  it('deux versions, toutes sous un disque sans lettre : le texte exact au pluriel, une seule ligne, sans la phrase générique', () => {
    expect(describeNotPlaced({ ...none, notPlaced: 2, notPlacedUnlettered: 2 })).toEqual([PLURIEL]);
  });

  it('mélange (3 non posées dont 1 sous un disque sans lettre) : la phrase générique compte les 2 autres, puis la phrase du disque, puis « non vérifiée »', () => {
    expect(describeNotPlaced({ ...none, notPlaced: 3, notPlacedUnlettered: 1 })).toEqual([GENERIQUE_2, SINGULIER]);
    expect(describeNotPlaced({ ...none, notPlaced: 3, notPlacedUnlettered: 1, unverified: 1 })).toEqual([GENERIQUE_2, SINGULIER, NON_VERIFIEE]);
  });

  it('champ incohérent (plus de versions sous un disque sans lettre que de versions non posées) : borné au total, jamais un nombre négatif', () => {
    expect(describeNotPlaced({ ...none, notPlaced: 1, notPlacedUnlettered: 3 })).toEqual([SINGULIER]);
    expect(describeNotPlaced({ ...none, notPlaced: 2, notPlacedUnlettered: 5 })).toEqual([PLURIEL]);
    // Sans total, ou avec un nombre négatif : aucune phrase du disque, la phrase générique garde le total.
    expect(describeNotPlaced({ ...none, notPlacedUnlettered: 2 })).toEqual([]);
    expect(describeNotPlaced({ ...none, notPlaced: 2, notPlacedUnlettered: -1 })).toEqual([GENERIQUE_2]);
    for (const line of describeNotPlaced({ ...none, notPlaced: 1, notPlacedUnlettered: 3 })) expect(line).not.toMatch(/-\d/);
  });

  it('jamais « (s) », de mot proscrit, « reçue », « qui peut », ni le conseil de donner une lettre au disque ; chaque forme finit par le conseil commun', () => {
    const tail = `${MOUNT_ADVICE}, puis synchronisez de nouveau.`;
    for (const s of [{ notPlaced: 1, notPlacedUnlettered: 1 }, { notPlaced: 2, notPlacedUnlettered: 2 }, { notPlaced: 7, notPlacedUnlettered: 4 }, { notPlaced: 3, notPlacedUnlettered: 1, unverified: 2 }]) {
      const lines = describeNotPlaced({ ...none, ...s });
      for (const line of lines) {
        expect(line).not.toMatch(/\(s\)/);
        expect(motsInterdits(line).map(([nom]) => nom)).toEqual([]);
        expect(line).not.toMatch(/reçue/);
        expect(line).not.toMatch(/qui peut/);
        expect(line).not.toMatch(/sera posée|seront posées/);
        // Jamais la lettre seule : aucun conseil d'attribuer, de donner ou d'associer une lettre au disque.
        expect(line).not.toMatch(/(attribu|donne|associ|affect)\S* une lettre/i);
      }
      const disk = lines.filter((line) => line.includes('disque monté sans lettre de lecteur'));
      expect(disk).toHaveLength(1);
      expect(disk[0]!.endsWith(tail)).toBe(true);
    }
  });

  it('égalité avec `MOUNT_ADVICE` : la phrase contient ce texte exact, au caractère près', () => {
    expect(MOUNT_ADVICE).toBe('Retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier)');
    for (const [s, start] of [
      [{ notPlaced: 1, notPlacedUnlettered: 1 }, '1 version n’est pas posée : un dossier de son chemin est un disque monté sans lettre de lecteur, que Project OS ne peut pas vérifier. La modification est gardée. '],
      [{ notPlaced: 2, notPlacedUnlettered: 2 }, '2 versions ne sont pas posées : un dossier de leur chemin est un disque monté sans lettre de lecteur, que Project OS ne peut pas vérifier. Les modifications sont gardées. '],
    ] as const) {
      const [line] = describeNotPlaced({ ...none, ...s });
      expect(line).toBe(`${start}${MOUNT_ADVICE}, puis synchronisez de nouveau.`);
    }
  });

  it('(T) sans `notPlacedUnlettered` : les phrases d’avant sont inchangées', () => {
    expect(describeNotPlaced({ ...none, notPlaced: 2 })).toEqual([GENERIQUE_2]);
    expect(describeNotPlaced({ ...none, notPlaced: 2, notPlacedUnlettered: 0 })).toEqual([GENERIQUE_2]);
    expect(describeNotPlaced({ ...none, unverified: 1 })).toEqual([NON_VERIFIEE]);
    expect(describeNotPlaced(none)).toEqual([]);
  });
});

describe('summarizeFiles : `notPlacedUnlettered`, une partie de `notPlaced`', () => {
  it('rien de compté : le champ est absent (jamais 0 écrit)', () => {
    expect('notPlacedUnlettered' in summarizeFiles(empty, none.at)).toBe(false);
    expect('notPlacedUnlettered' in summarizeFiles({ ...empty, notPlaced: new Set(['/a']), notPlacedUnlettered: new Set() }, none.at)).toBe(false);
    // Un chemin qui n'est pas dans `notPlaced` n'est jamais compté : le champ reste absent, le total aussi.
    const alone = summarizeFiles({ ...empty, notPlacedUnlettered: new Set(['/c']) }, none.at);
    expect('notPlacedUnlettered' in alone).toBe(false);
    expect('notPlaced' in alone).toBe(false);
  });

  it('compte les seuls chemins présents aussi dans `notPlaced` ; `notPlaced` garde le total', () => {
    const s = summarizeFiles({ ...empty, notPlaced: new Set(['/a', '/b']), notPlacedUnlettered: new Set(['/b', '/c']) }, none.at);
    expect(s.notPlaced).toBe(2);
    expect(s.notPlacedUnlettered).toBe(1);
    const all = summarizeFiles({ ...empty, notPlaced: new Set(['/a', '/b']), notPlacedUnlettered: new Set(['/a', '/b']) }, none.at);
    expect(all.notPlaced).toBe(2);
    expect(all.notPlacedUnlettered).toBe(2);
  });

  it('(T) sans l’entrée : le bilan d’avant est inchangé', () => {
    const s = summarizeFiles({ ...empty, notPlaced: new Set(['/a', '/b']), unverified: new Set(['/c']) }, none.at);
    expect(s).toEqual({ ...none, deniedTemplates: 0, notPlaced: 2, unverified: 1 });
  });
});
