/** Défaire une écriture partagée (D-490) : reconnaître le dossier, et ne jamais écraser ce que quelqu'un vient d'enregistrer. */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { fieldsOf, FOLDER_ID, folderIdOf, sameFolder, type FolderId } from '../../src/backend/shared/inspect';
import { undo, type ToUndo } from '../../src/backend/shared/publish';

let racine: string;
beforeEach(() => (racine = mkdtempSync(join(tmpdir(), 'defaire-'))));
afterEach(() => rmSync(racine, { recursive: true, force: true }));

it.each([
  ['même numéro, autre date : deux disques', ['5', '10'], ['5', '11'], false],
  ['même date, autre numéro : dossiers copiés ensemble', ['5', '10'], ['6', '10'], false],
  ['tout pareil', ['5', '10'], ['5', '10'], true],
  ['serveur sans date', ['5', '0'], ['5', '10'], true],
  ['serveur sans numéro', ['0', '10'], ['5', '10'], true],
  ['rien de comparable', ['5', '0'], ['0', '10'], false],
  ['Samba sans « store dos attributes » : la date a bougé, pas le partage ni le numéro', ['5', '10', '77'], ['5', '11', '77'], true],
  ['copie du disque branchée à sa place : même numéro, autre disque', ['5', '10', '77'], ['5', '10', '78'], false],
  ['autre dossier du même partage', ['5', '10', '77'], ['6', '10', '77'], false],
  ['même partage, serveur sans numéro : la date tranche', ['0', '10', '77'], ['0', '11', '77'], false],
  ['même partage, serveur sans numéro ni date : rien ne le dit', ['0', '0', '77'], ['0', '0', '77'], false],
  ['ligne notée sans le numéro du disque', ['5', '10'], ['5', '10', '77'], true],
] as const)('%s', (_cas, [ino, born, volume], [ino2, born2, volume2], attendu) => {
  const id = (i: string, b: string, v: string | undefined): FolderId => ({ ino: i, born: b, ...(v === undefined ? {} : { volume: v }) });
  expect(sameFolder(id(ino, born, volume), id(ino2, born2, volume2))).toBe(attendu);
});

it('le numéro du disque n’est retenu que là où c’est un numéro de série', () => {
  const releve = fieldsOf(statSync(racine, { bigint: true }));
  const avant = FOLDER_ID.hasSerial;
  try {
    FOLDER_ID.hasSerial = true;
    expect(folderIdOf(releve).volume).toBe(releve.dev);
    FOLDER_ID.hasSerial = false;
    expect(folderIdOf(releve).volume).toBe('0');
  } finally {
    FOLDER_ID.hasSerial = avant;
  }
});

it.each([['remettre l’ancien contenu', true], ['retirer notre fichier', false]] as const)('fichier enregistré par quelqu’un juste avant de %s : il est laissé', async (_cas, ancien) => {
  const dossier = join(racine, 'partage');
  mkdirSync(dossier);
  const [path, source] = [join(dossier, 'a.txt'), join(racine, 'ancien')];
  writeFileSync(path, 'nous');
  writeFileSync(source, 'avant');
  const sha = (t: string) => createHash('sha256').update(t).digest('hex');
  const demande: ToUndo = {
    op: 'put',
    path,
    temp: `${path}.project-os-tmp`,
    folder: dossier,
    id: folderIdOf(fieldsOf(statSync(dossier, { bigint: true }))),
    dirs: [],
    ours: { sha256: sha('nous'), mark: null },
    old: ancien ? { source, sha256: sha('avant'), mode: 0o644 } : null,
    made: null,
  };
  const pret = () => (ancien ? readdirSync(dossier).length === 2 : lu++ > 2);
  let lu = 0;
  let fait = false;
  const alive = () => {
    if (fait || !pret()) return;
    fait = true;
    writeFileSync(path, 'Marie');
  };
  expect((await undo(demande, { alive, late: () => false })).state).toBe('left');
  expect(fait).toBe(true);
  expect(readFileSync(path, 'utf8')).toBe('Marie');
  expect(readdirSync(dossier)).toEqual(['a.txt']);
});
