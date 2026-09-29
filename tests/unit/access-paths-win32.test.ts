/**
 * Mission 3 de K, point 5 (R2-K-3) : formes de chemin propres à Windows, essayées par `path.win32` sur ce conteneur
 * Linux. La règle commune `relativeWithin` (`src/backend/util/paths.ts`, coordination, lecture seule) calcule avec le
 * module `node:path` de la plateforme ; ce test refait **le même calcul** (repli de la casse, `relative`, `isAbsolute`)
 * avec `path.win32`, sans la résolution des liens (`realpath`, propre au système), puis applique la résolution de cible
 * de K (`resolveTarget`, règles `path`). Non vérifié sous Windows réel : liens, jonctions et lecteurs substitués
 * (`subst`) n'y sont pas résolus ici.
 */
import { win32 } from 'node:path';
import { describe, expect, it } from 'vitest';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { buildRules, resolveTarget, WORKSPACE_TARGET, type TargetLookup } from '../../src/core/access';

const RULES = buildRules(API_MODULE_PARAMS);
const DIR = 'C:\\Espaces\\Equipe';
const DOC = '01990000-0000-7000-8000-000000000001';
const PROJECT = '01990000-0000-7000-8000-0000000000a1';

/** Même calcul que `relativeWithin` sous Windows (casse repliée, séparateur `/`), sans résolution des liens. */
function win32RelativeWithin(directory: string, target: string): string | null {
  const fold = (p: string) => p.toLowerCase();
  const rel = win32.relative(fold(win32.resolve(directory)), fold(win32.resolve(target)));
  if (rel === '') return '';
  if (win32.isAbsolute(rel) || rel === '..' || rel.startsWith(`..${win32.sep}`)) return null;
  return rel.split(win32.sep).join('/');
}

const lookup: TargetLookup = {
  item: (id) => (id === DOC ? { projectId: PROJECT, typeKey: 'document', subject: { title: '', state: null, fields: {} } } : null),
  isProject: (id) => id === PROJECT,
  projectOfEntity: () => null,
  relativeFile: (path) => win32RelativeWithin(DIR, path),
};

describe('R2-K-3 : chemins Windows', () => {
  const inside = [`C:\\Espaces\\Equipe\\files\\documents\\${DOC}\\a.docx`, `c:\\espaces\\equipe\\FILES\\documents\\${DOC.toUpperCase()}\\a.docx`, `C:/Espaces/Equipe/files/documents/${DOC}/a.docx`];
  const outside = [
    `\\\\localhost\\C$\\Espaces\\Equipe\\files\\documents\\${DOC}\\a.docx`,
    `\\\\127.0.0.1\\c$\\Espaces\\Equipe\\files\\documents\\${DOC}\\a.docx`,
    `\\\\?\\C:\\Espaces\\Equipe\\files\\documents\\${DOC}\\a.docx`,
    `Z:\\files\\documents\\${DOC}\\a.docx`,
    `C:\\Espaces\\Equipe\\..\\Autre\\a.docx`,
  ];

  it('dans l’espace (casse ignorée, séparateur « / ») : projet de l’élément ; hors de l’espace : chemin réseau vers le poste, préfixe \\\\?\\, lecteur substitué', () => {
    for (const p of inside) {
      expect(win32RelativeWithin(DIR, p), p).toMatch(/^files\/documents\//);
      expect(resolveTarget(RULES.get('shell.openPath')!.target, { path: p }, lookup), p).toMatchObject({ projectId: PROJECT, objectId: DOC });
    }
    for (const p of outside) expect(win32RelativeWithin(DIR, p), p).toBeNull();
  });

  it('limite écrite : un fichier de l’espace désigné par une de ces formes est « hors de l’espace » — jamais ouvert (refus prudent), examiné avec une lecture sur n’importe quelle portée', () => {
    for (const p of outside) {
      // Ouvrir : cible non résolue, seule une permission sur tout l'espace s'applique (refus prudent).
      expect(resolveTarget(RULES.get('shell.openPath')!.target, { path: p }, lookup), p).toMatchObject({ projectId: null, unresolved: p });
      expect(resolveTarget(RULES.get('shell.showItemInFolder')!.target, { path: p }, lookup), p).toMatchObject({ projectId: null, unresolved: p });
      // Examiner un fichier choisi par l'utilisateur : fichier hors de l'espace, cible « espace ».
      expect(resolveTarget(RULES.get('documents.inspectFile')!.target, { sourcePath: p }, lookup), p).toEqual(WORKSPACE_TARGET);
    }
    // Témoin : le même fichier désigné par sa forme ordinaire est rattaché à son projet.
    for (const p of inside) {
      expect(resolveTarget(RULES.get('documents.inspectFile')!.target, { sourcePath: p }, lookup), p).toMatchObject({ projectId: PROJECT, objectId: DOC });
    }
  });
});
