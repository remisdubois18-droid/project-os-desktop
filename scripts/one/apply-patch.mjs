// Applique un correctif unifié sans outil externe (`patch` n'existe pas sous Windows) : contexte exact, aucune tolérance
// de décalage, empreintes SHA-256 avant et après déclarées dans manifest-source.json. Outil de construction uniquement.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** Découpe un correctif unifié en fichiers et blocs ; refuse tout ce qui n'est pas une simple modification de fichier. */
export function parseUnifiedPatch(text) {
  const lines = text.split('\n');
  if (lines.at(-1) === '') lines.pop();
  const files = [];
  let file;
  let hunk;
  for (const line of lines) {
    if (line.startsWith('--- ')) {
      file = { path: line.slice(6), hunks: [] }; // « --- a/<chemin> »
      if (!line.startsWith('--- a/')) throw new Error('Correctif invalide : en-tête de fichier.');
      files.push(file); hunk = undefined;
    } else if (line.startsWith('+++ ')) {
      if (!file || line !== `+++ b/${file.path}`) throw new Error('Correctif invalide : en-tête « +++ » incohérent.');
    } else if (line.startsWith('@@ ')) {
      const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
      if (!file || !m) throw new Error('Correctif invalide : en-tête de bloc.');
      hunk = { oldStart: Number(m[1]), oldCount: m[2] === undefined ? 1 : Number(m[2]), newCount: m[4] === undefined ? 1 : Number(m[4]), lines: [] };
      file.hunks.push(hunk);
    } else if (hunk && (line[0] === ' ' || line[0] === '+' || line[0] === '-')) {
      hunk.lines.push(line);
    } else if (!(line.startsWith('\\ ') || line === '')) {
      throw new Error('Correctif invalide : ligne inattendue.');
    } else if (line === '' && hunk) {
      hunk.lines.push(' '); // ligne de contexte vide dont l'espace initial a été retiré
    }
  }
  return files;
}

/** Applique les blocs d'un fichier au texte donné ; lève une erreur au moindre écart de contexte. */
export function applyHunks(source, hunks) {
  const lines = source.split('\n');
  let offset = 0;
  for (const hunk of hunks) {
    const old = hunk.lines.filter((l) => l[0] !== '+').map((l) => l.slice(1));
    const next = hunk.lines.filter((l) => l[0] !== '-').map((l) => l.slice(1));
    if (old.length !== hunk.oldCount || next.length !== hunk.newCount) throw new Error('Correctif invalide : comptes de bloc.');
    const at = hunk.oldStart - 1 + offset;
    if (old.some((l, i) => lines[at + i] !== l)) throw new Error(`Contexte du correctif différent à la ligne ${hunk.oldStart}.`);
    lines.splice(at, old.length, ...next);
    offset += next.length - old.length;
  }
  return lines.join('\n');
}

/**
 * `entry` : élément de `patches` de manifest-source.json (`files` : chemin, beforeSha256, afterSha256). Chaque fichier du
 * correctif doit être déclaré, présent avec son empreinte d'origine, et finir avec l'empreinte attendue.
 */
export function applyPatchFile(patchText, entry, root) {
  const files = parseUnifiedPatch(patchText);
  if (files.length !== entry.files.length || files.some((f, i) => f.path !== entry.files[i].sourcePath)) {
    throw new Error('Le correctif ne touche pas exactement les fichiers déclarés.');
  }
  for (const [index, file] of files.entries()) {
    const declared = entry.files[index];
    const target = join(root, file.path);
    const before = readFileSync(target);
    if (sha(before) !== declared.beforeSha256) throw new Error(`Source avant correctif inattendue : ${file.path}`);
    const after = Buffer.from(applyHunks(before.toString('utf8'), file.hunks), 'utf8');
    if (sha(after) !== declared.afterSha256) throw new Error(`Source après correctif inattendue : ${file.path}`);
    writeFileSync(target, after);
  }
}
