/** D-538 : fiche d'un dossier tenu à plusieurs, nom lu dans le fichier que pose un éditeur, phrases « ouvert par ». */
import { describe, expect, it } from 'vitest';
import { lockOwner } from '../../src/backend/modules/projectfolder/together';
import { editorLocksOf, nameKey } from '../../src/backend/workspace/editor-locks';
import { markerTeam, parseProjectFolderMarker } from '../../src/core/contracts/project-folder';
import { openedLabel, openedNotice } from '../../src/renderer/features/documents/opened-texts';
import { bringBackLines, TEAM_BRING_BACK_KEEPER } from '../../src/renderer/features/projectfolder/texts';

const ID = '01a2a78b-5e17-72fb-9279-61ae20216ebb';
const seul = { format: 'project-os/project-folder', formatVersion: 1, folderId: ID, projectId: ID, projectName: 'Site', workspaceId: ID, createdAt: '2026-12-24T10:00:00.000Z' };
const lue = (fiche: object) => parseProjectFolderMarker(JSON.stringify(fiche));

/** Fichier « ~$ » de Word et Excel : le nom deux fois, sur un octet puis en UTF-16. */
function office(nom: string, large = true): Buffer {
  const b = Buffer.alloc(large ? 162 : 54);
  b.writeUInt8(nom.length, 0);
  b.write(nom, 1, 'latin1');
  if (large) {
    b.writeUInt16LE(nom.length, 55);
    b.write(nom, 57, 'utf16le');
  }
  return b;
}

describe('fiche du dossier', () => {
  it('format 1 : une personne seule ; format 2 : une équipe, toujours nommée', () => {
    const un = lue(seul);
    const deux = lue({ ...seul, formatVersion: 2, teamId: ID });
    expect('marker' in un && markerTeam(un.marker)).toBe(null);
    expect('marker' in deux && markerTeam(deux.marker)).toBe(ID);
    for (const fausse of [{ ...seul, teamId: ID }, { ...seul, formatVersion: 2 }, { ...seul, formatVersion: 2, teamId: 'equipe' }]) expect(lue(fausse)).not.toHaveProperty('marker');
  });
});

describe('fichier de verrou', () => {
  it.each([
    ['~$cahier.docx', office('Zoé Łukasz'), 'Zoé Łukasz'],
    ['~$cahier.docx', office('Zoé', false), 'Zoé'],
    ['.~lock.cahier.odt#', Buffer.from('Cléo Martin,cleo,poste,24.12.2026 10:00,file:///profil;'), 'Cléo Martin'],
    ['.~lock.cahier.odt#', Buffer.from(',cleo,poste,24.12.2026 10:00,file:///profil;'), 'cleo'],
    ['~$cahier.docx', Buffer.alloc(0), null],
    ['~$cahier.docx', Buffer.alloc(162), null],
    ['.~lock.cahier.odt#', Buffer.from('\u202e\u0007,\n,'), null],
  ])('%s', (fichier, octets, nom) => expect(lockOwner(fichier, octets)).toBe(nom));

  it('un nom fabriqué reste court et sans caractère caché', () => {
    const nom = lockOwner('.~lock.a.odt#', Buffer.from(`${'x'.repeat(4000)}\u202e,`))!;
    expect(nom).toBe('x'.repeat(80));
  });

  it('les noms de Word perdent leurs premiers signes, sans distinguer les majuscules', () => {
    expect(editorLocksOf('Cahier.docx')).toContain(nameKey('~$hier.docx'));
    expect(editorLocksOf('Cahier.docx')).toContain('.~lock.cahier.docx#');
  });
});

describe('« Ramener le projet » : ce que la fenêtre annonce du dossier', () => {
  const lignes = (shared: boolean, teamFolder: boolean, keeper = true) => bringBackLines({ shared, teamFolder, keeper });
  const VIDE = 'puis retirés du dossier';
  const ENTIER = 'Rien n’est retiré du dossier';

  it('vidé tant que sa fiche ne nomme pas d’équipe, entier ensuite, même après l’arrêt du partage', () => {
    for (const shared of [true, false]) {
      expect(lignes(shared, false).join(' ')).toContain(VIDE);
      expect(lignes(shared, false).join(' ')).not.toContain(ENTIER);
      expect(lignes(shared, true).join(' ')).toContain(ENTIER);
      expect(lignes(shared, true).join(' ')).not.toContain(VIDE);
    }
  });
  it('après l’arrêt du partage : qui lit encore les fichiers, et comment les effacer', () => {
    expect(lignes(false, true).join(' ')).toMatch(/lisibles par toute personne qui a accès au dossier\..*les effacer vous-même\./);
    expect(lignes(false, true)).not.toContain(TEAM_BRING_BACK_KEEPER);
    expect([lignes(true, true).at(-1), lignes(true, true, false).includes(TEAM_BRING_BACK_KEEPER)]).toEqual([TEAM_BRING_BACK_KEEPER, false]);
  });
  it('vingt-cinq mots au plus par phrase', () => {
    for (const phrase of [lignes(false, false), lignes(true, true), lignes(false, true)].flat().flatMap((l) => l.split(/(?<=[.:])\s/))) expect(phrase.split(/\s+/).length).toBeLessThanOrEqual(25);
  });
});

describe('phrases', () => {
  const o = (names: string[], where: 'program' | 'here' = 'program') => ({ documentId: ID, names, where });
  it('une personne, plusieurs, ou personne de connu', () => {
    expect(openedLabel(o(['Bo']))).toBe('Ouvert par Bo');
    expect(openedLabel(o(['Bo', 'Cléo', 'Dan']))).toBe('Ouvert par Bo, Cléo et Dan');
    expect(openedLabel(o(['Bo'], 'here'))).toBe('Modifié en ce moment par Bo');
    expect(openedNotice(o([]))).toContain('dans un autre logiciel, ici ou chez un collègue');
    expect(openedNotice(o(['Bo']))).toBe('Ce document est ouvert par Bo. Mieux vaut attendre qu’il soit libre avant de le modifier.');
  });
});
