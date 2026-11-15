/**
 * D-231 (constat de la seconde recette Windows, run 43733136882) : sous le Node d'Electron (lié à libc++), `rmSync` refuse
 * de retirer un fichier en lecture seule (sonde du flux : `rmSync=EPERM resteApresRmSync=true`) et laisse un nom « en
 * attente de retrait » tant qu'un descripteur reste ouvert ; les retraits de libuv (`unlinkSync`, `removeTreeSync` du
 * produit) réussissent. Six essais des fichiers D-229 ajoutés au rejeu échouaient ainsi, dans leur préparation ou leur
 * nettoyage, jamais dans le produit.
 *
 * Garde : aucun fichier de la liste du rejeu (`$files` de l'étape « Read-only removals under Electron's Node ») n'appelle
 * `rmSync` lui-même ; seules les imitations du `rmSync` de libc++ (`real.rmSync(…)`) et les commentaires le citent.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const flow = readFileSync('.github/workflows/recette-windows.yml', 'utf8');

function replayFiles(): string[] {
  const step = flow.indexOf("- name: Read-only removals under Electron's Node");
  expect(step).toBeGreaterThan(0);
  const start = flow.indexOf('$files = @(', step);
  // Fin de la liste : la première ligne faite d'une seule parenthèse fermante (des commentaires de la liste en contiennent).
  const close = /\n\s*\)\s*\n/.exec(flow.slice(start));
  expect(close).not.toBeNull();
  const end = start + close!.index;
  expect(start).toBeGreaterThan(step);
  const files = [...flow.slice(start, end).matchAll(/'(tests\/[^']+\.test\.ts)'/g)].map((m) => m[1]!);
  expect(files.length).toBeGreaterThan(10);
  return files;
}

/** Appels directs : `rmSync(` qui n'est ni un membre (`real.rmSync(`, `fs.rmSync(`), ni dans un commentaire. */
function directCalls(source: string): string[] {
  const out: string[] = [];
  source.split('\n').forEach((line, i) => {
    // Chaînes retirées (un titre d'essai peut citer « rmSync (… »), puis le commentaire de fin de ligne.
    const code = line.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g, "''").replace(/\/\/.*$/, '');
    if (/^\s*(\*|\/\*)/.test(code)) return;
    if (/(?<![.\w])rmSync\s*\(/.test(code) && !/:\s*typeof\s+\w+\.rmSync\s*=/.test(code)) out.push(`${i + 1}: ${line.trim()}`);
  });
  return out;
}

describe('rejeu sous le Node d’Electron : aucun appel direct de rmSync dans ses fichiers (D-231)', () => {
  it.each(replayFiles())('%s', (file) => {
    expect(directCalls(readFileSync(file, 'utf8'))).toEqual([]);
  });

  it('la garde voit un appel direct et laisse passer une imitation et un commentaire', () => {
    expect(directCalls('    rmSync(dir, { recursive: true, force: true });')).toHaveLength(1);
    expect(directCalls('  if (root) rmSync(root);')).toHaveLength(1);
    expect(directCalls('    return real.rmSync(path, options);')).toEqual([]);
    expect(directCalls('  const rmSync: typeof real.rmSync = (path, options) => {')).toEqual([]);
    expect(directCalls(' * le `finally rmSync(workDir)` de la version précédente')).toEqual([]);
    expect(directCalls('  removeTreeSync(dir); // pas rmSync(dir)')).toEqual([]);
    expect(directCalls("describe('removeTreeSync — retrait sans rmSync (fichiers en lecture seule)', () => {")).toEqual([]);
  });
});
