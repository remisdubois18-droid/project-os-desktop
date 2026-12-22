/**
 * SM-13 (12) — un seul lecteur (ARB-I-14, ARB-R-06). Lecture des sources de `src` (commentaires retirés) :
 * - `MethodDefinitionSchema` et le schéma v2 ne sont NOMMÉS que dans les deux fichiers de contrat qui les définissent, dans le juge
 *   (`domain/method-validation.ts`) et dans le lecteur (`domain/method-reader.ts`) ;
 * - `.safeParse` ou `.parse` sur l'un d'eux : seulement dans le lecteur ;
 * - les 20 appels du schéma v1 relevés à l'étape 0 (12 fichiers) passent par le lecteur ou par l'un des deux juges.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const RACINE = join(__dirname, '..', '..');
function fichiers(dir: string): string[] {
  return readdirSync(dir).flatMap((nom) => {
    const chemin = join(dir, nom);
    return statSync(chemin).isDirectory() ? fichiers(chemin) : /\.(ts|tsx|mts)$/.test(nom) ? [chemin] : [];
  });
}
/** Retire les commentaires (blocs et fins de ligne) ; une chaîne qui contient « // » (URL) n'est pas un nom de schéma. */
const sansCommentaires = (t: string): string => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const SOURCES = new Map(fichiers(join(RACINE, 'src')).map((f) => [relative(RACINE, f).split(sep).join('/'), sansCommentaires(readFileSync(f, 'utf8'))]));
const lire = (f: string): string => {
  const t = SOURCES.get(f);
  if (t === undefined) throw new Error(`Source absente : ${f}`);
  return t;
};

const CONTRATS = ['src/core/contracts/method.ts', 'src/core/contracts/method-v2.ts'];
const JUGE = 'src/core/domain/method-validation.ts';
const LECTEUR = 'src/core/domain/method-reader.ts';
const SCHEMAS = /\bMethodDefinition(V2)?Schema\b/;

describe('SM-13 (12) : un seul lecteur', () => {
  it('les schémas de méthode ne sont nommés que dans les contrats, le juge et le lecteur', () => {
    const nomment = [...SOURCES].filter(([, t]) => SCHEMAS.test(t)).map(([f]) => f).sort();
    const admis = [...CONTRATS, LECTEUR, JUGE];
    expect(nomment.filter((f) => !admis.includes(f))).toEqual([]);
    for (const f of [...CONTRATS, LECTEUR]) expect(nomment).toContain(f);
  });

  it('`.safeParse` et `.parse` sur un schéma de méthode : seulement dans le lecteur', () => {
    const appel = /\bMethodDefinition(V2)?Schema\s*(\.\s*extend\s*\([\s\S]*?\)\s*)?\.\s*(safeParse|parse|safeParseAsync|parseAsync)\b/;
    const appellent = [...SOURCES].filter(([, t]) => appel.test(t)).map(([f]) => f);
    expect(appellent).toEqual([LECTEUR]);
    // Le juge ne juge aucune structure lui-même : aucun `safeParse` dans `method-validation.ts`.
    expect(lire(JUGE)).not.toMatch(/\.safeParse\b|\.parse\(/);
    expect(lire(JUGE)).toMatch(/from '\.\/method-reader'/);
  });

  it('les 20 appels relevés à l’étape 0 (12 fichiers) passent par le lecteur ou par l’un des deux juges', () => {
    const passe = (f: string, par: RegExp, n = 1) => expect((lire(f).match(new RegExp(par.source, 'g')) ?? []).length, `${f} : ${par.source}`).toBeGreaterThanOrEqual(n);
    // `core/methods.ts` : 7 appels (définition vide, méthodes fournies, validate, createDraft, updateDraft, importDefinition, publish).
    // Les deux lectures de structure (`createDraft`, `updateDraft`) passent par une même aide du service, qui appelle le lecteur.
    passe('src/backend/modules/core/methods.ts', /\breadDraft\(/);
    passe('src/backend/modules/core/methods.ts', /this\.draftStructure\(/, 2);
    passe('src/backend/modules/core/methods.ts', /\bvalidateMethodDraft\(/);
    passe('src/backend/modules/core/methods.ts', /\bvalidateMethodDefinition\(/, 3);
    // STU-05 : les écritures d'un brouillon et la publication passent par la conversion au format 2, qui appelle le lecteur.
    passe('src/backend/modules/core/methods.ts', /\btoFormat2\(/, 3);
    passe('src/core/domain/method-convert.ts', /\bminimalForm\(/);
    passe('src/core/domain/method-convert.ts', /\breadDeclared\(/);
    passe('src/backend/modules/core/methods.ts', /\bstoredFormatRefusal\(/);
    passe('src/backend/modules/core/methods.ts', /formatVersion: METHOD_FORMAT_VERSION\b/);
    // `core/projects.ts` : son appel lisait la méthode d'une copie partielle, retirée avec le mode équipe (D-313).
    passe('src/backend/modules/projectfile/verify.ts', /\bvalidateMethodDefinition\(/);
    passe('src/backend/modules/studio/packs.ts', /\bvalidateMethodDefinition\(/);
    passe('src/core/studio/pack.ts', /\bvalidateMethodDefinition\(/);
    passe('src/core/packs/insert.ts', /\bvalidateMethodDraft\(/);
    passe('src/core/packs/format.ts', /\bvalidateMethodDefinition\(/, 2);
    passe('src/core/packs/format.ts', /formatVersion: METHOD_FORMAT_VERSION\b/);
    passe('src/core/risks/config.ts', /\breadDeclared\(/);
    passe('src/core/finance/config.ts', /\breadDeclared\(/);
    passe('src/core/studio/guided.ts', /formatVersion: METHOD_FORMAT_VERSION\b/);
    // Formats déclarés et lus par les extensions : jusqu'au maximum lu, jamais un nombre écrit en dur.
    passe('src/core/extensions/manifest.ts', /METHOD_FORMAT_VERSION_MAX/);
    passe('src/core/extensions/manifest.ts', /METHOD_PACK_FORMAT_VERSION_MAX/);
    passe('src/backend/modules/extensions/service.ts', /METHOD_FORMAT_VERSION_MAX|METHOD_FORMAT_VERSION_V2/);
    for (const f of ['src/core/packs/insert.ts']) expect(lire(f)).not.toMatch(/\bvalidateMethodDefinition\(/);
  });

  it('`method.ts` n’importe de `method-v2.ts` que des types ; `METHOD_FORMAT_VERSION` reste 1', () => {
    const contrat = lire(CONTRATS[0]!);
    const imports = contrat.match(/^import[^;]*from '\.\/method-v2';/gm) ?? [];
    expect(imports.length).toBeGreaterThan(0);
    for (const i of imports) expect(i).toMatch(/^import type /);
    expect(contrat).toMatch(/export const METHOD_FORMAT_VERSION = 1 as const;/);
    expect(contrat).toMatch(/export const METHOD_FORMAT_VERSION_MAX = 2 as const;/);
  });
});
