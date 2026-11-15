/**
 * D229-COPIES-SANS-LIEN (UC-26, UC-42), point (2) — `makeWritable` (`util/files.ts`) ne suit jamais un lien. Avant le
 * correctif, il faisait `chmod 0644` sur le chemin donné : posé sur un lien, le système suivait le lien et levait la
 * protection en écriture du fichier visé (revue d'ORCH ; voisin du relevé des copies de travail). Désormais le chemin
 * est relevé sans suivre de lien (`lstat`) : un lien est refusé, sans rien toucher, ni le lien ni le fichier visé ;
 * `writeFileAtomic` avec `replaceReadOnly` rend ce refus tel quel et ne remplace rien. Un fichier ordinaire et un chemin
 * absent gardent le comportement d'avant.
 *
 * Joué avec le drapeau `O_NOFOLLOW` de ce poste puis en Windows simulé (`NO_FOLLOW_OPEN.flag = 0`, objet de réglage des
 * essais de `bounded-file.ts`) : le refus ne dépend pas de ce drapeau (relevé `lstat`, même règle sous Windows, où un
 * lien symbolique ou une jonction est relevé comme lien par Node). Sous Windows sans le droit de créer un lien (EPERM),
 * les essais qui en posent un s'ignorent et le disent.
 */
import { chmodSync, constants, existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { NO_FOLLOW_OPEN } from '../../src/backend/util/bounded-file';
import { makeWritable, TEMP_SUFFIX, writeFileAtomic } from '../../src/backend/util/files';

const REAL_FLAG = (constants.O_NOFOLLOW as number | undefined) ?? 0;
const PLATFORMS: [string, number][] = [
  [REAL_FLAG !== 0 ? 'avec O_NOFOLLOW (Linux, macOS)' : 'drapeau de ce poste (Windows : O_NOFOLLOW absent)', REAL_FLAG],
  ['Windows simulé (NO_FOLLOW_OPEN.flag = 0)', 0],
];
const refusal = (name: string) => ({
  name: 'PosError',
  code: 'VALIDATION',
  message: `Un lien a pris la place du fichier « ${name} » : Project OS ne le suit pas, ne change pas les droits du fichier visé et n’a rien remplacé. Remettez à cet emplacement le fichier lui-même, puis réessayez.`,
});

/** Sonde : sous Windows, créer un lien symbolique demande un droit ; sans lui, EPERM. */
const linkRefusal = ((): string | null => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-lien-sonde-'));
  try {
    writeFileSync(join(dir, 'cible'), '');
    symlinkSync(join(dir, 'cible'), join(dir, 'lien'));
    return null;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EPERM' || code === 'EACCES') return code;
    throw e;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
})();
const IGNORE = linkRefusal ? ` — ignoré : ce poste refuse de créer un lien symbolique (${linkRefusal})` : '';

let root = '';
/** Dossier neuf de l'essai. */
const dir = (): string => mkdtempSync(join(root, 'd-'));
/** Fichier visé protégé en écriture (0444) et lien `copie.docx` vers lui. */
function linkToReadOnly(d: string): { link: string; target: string } {
  const target = join(d, 'ailleurs.docx');
  writeFileSync(target, 'octets du fichier visé');
  chmodSync(target, 0o444);
  const link = join(d, 'copie.docx');
  symlinkSync(target, link);
  return { link, target };
}
function thrown(fn: () => unknown): unknown {
  try {
    fn();
  } catch (e) {
    return e;
  }
  throw new Error('L’appel devait être refusé.');
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'pos-d229-inscriptible-'));
});
afterAll(() => {
  if (root) rmSync(root, { recursive: true, force: true });
});
afterEach(() => {
  NO_FOLLOW_OPEN.flag = REAL_FLAG;
});

describe.each(PLATFORMS)('makeWritable et writeFileAtomic (replaceReadOnly) — %s', (_label, flag) => {
  it.skipIf(linkRefusal !== null)(`makeWritable sur un lien : refusé, le fichier visé reste en lecture seule, le lien reste${IGNORE}`, () => {
    NO_FOLLOW_OPEN.flag = flag;
    const { link, target } = linkToReadOnly(dir());
    expect(thrown(() => makeWritable(link))).toMatchObject({ ...refusal('copie.docx'), details: { path: link } });
    expect(statSync(target).mode & 0o777).toBe(0o444);
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
    expect(readlinkSync(link)).toBe(target);
  });

  it.skipIf(linkRefusal !== null)(`makeWritable sur un lien sans cible : refusé, aucun fichier créé${IGNORE}`, () => {
    NO_FOLLOW_OPEN.flag = flag;
    const d = dir();
    const link = join(d, 'copie.docx');
    symlinkSync(join(d, 'absent.docx'), link);
    expect(thrown(() => makeWritable(link))).toMatchObject(refusal('copie.docx'));
    expect(existsSync(join(d, 'absent.docx'))).toBe(false);
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
  });

  it.skipIf(linkRefusal !== null)(`writeFileAtomic avec replaceReadOnly sur un lien : même refus, rien remplacé, aucun temporaire${IGNORE}`, () => {
    NO_FOLLOW_OPEN.flag = flag;
    const d = dir();
    const { link, target } = linkToReadOnly(d);
    expect(thrown(() => writeFileAtomic(link, 'nouveaux octets', { readOnly: false, replaceReadOnly: true, failure: 'échec' }))).toMatchObject(refusal('copie.docx'));
    expect(readFileSync(target, 'utf8')).toBe('octets du fichier visé');
    expect(statSync(target).mode & 0o777).toBe(0o444);
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
    expect(readdirSync(d).filter((f) => f.endsWith(TEMP_SUFFIX))).toEqual([]);
  });

  it('fichier ordinaire protégé en écriture : rendu modifiable comme avant ; chemin absent : sans effet', () => {
    NO_FOLLOW_OPEN.flag = flag;
    const d = dir();
    const file = join(d, 'version.docx');
    writeFileSync(file, 'version');
    chmodSync(file, 0o444);
    makeWritable(file);
    // Sous Windows, seul l'attribut « lecture seule » existe : un fichier inscriptible est relevé 0o666.
    expect(statSync(file).mode & 0o777).toBe(process.platform === 'win32' ? 0o666 : 0o644);
    expect(() => makeWritable(join(d, 'absent.docx'))).not.toThrow();
    chmodSync(file, 0o444);
    writeFileAtomic(file, 'remplacée', { readOnly: false, replaceReadOnly: true, failure: 'échec' });
    expect(readFileSync(file, 'utf8')).toBe('remplacée');
  });
});
