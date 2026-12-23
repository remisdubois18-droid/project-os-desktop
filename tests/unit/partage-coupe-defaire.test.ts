/** Défaire une écriture partagée (D-490) : reconnaître le dossier, et ne jamais écraser ce que quelqu'un vient d'enregistrer. */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { fieldsOf, folderIdOf, sameFolder } from '../../src/backend/shared/inspect';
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
] as const)('%s', (_cas, [ino, born], [ino2, born2], attendu) => {
  expect(sameFolder({ ino, born }, { ino: ino2, born: born2 })).toBe(attendu);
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
