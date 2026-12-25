/**
 * Garde (D-538) : un écran qui enregistre à partir d'une version lue la désigne par son identifiant. Un numéro peut passer à la version d'un
 * collègue quand elle arrive ; il ne fait que la nommer. Un objet qui porte l'un de ces numéros porte donc l'identifiant qui va avec.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSync } from 'vite';
import { expect, it } from 'vitest';

const ROOT = join(__dirname, '../../src/renderer');
const PAIRS: Readonly<Record<string, string>> = { baseVersion: 'baseVersionId', sourceVersion: 'sourceVersionId', templateVersion: 'templateVersionId', other: 'otherId', common: 'commonId' };
/** Mots courants ailleurs : ils ne comptent que dans la fusion d'un enregistrement (`merge: { … }`). */
const MERGE_ONLY = new Set(['other', 'common']);

interface Node {
  type: string;
  [key: string]: unknown;
}
const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && typeof (v as Node).type === 'string';
const keysOf = (object: Node): string[] => (object.properties as Node[]).flatMap((p) => (isNode(p.key) && !p.computed ? [String(p.key.name ?? p.key.value)] : []));

/** Numéros envoyés sans leur identifiant. */
function lonely(text: string, file = 'x.tsx'): string[] {
  const out: string[] = [];
  const walk = (n: Node, merge: boolean): void => {
    if (n.type === 'ObjectExpression') {
      const keys = keysOf(n);
      // Copie d'une saisie (`ui.keepDraft`, `subjectId`) : le numéro sert à la nommer, l'identifiant est dans son contenu.
      const named = keys.includes('subjectId') ? new Set(['baseVersion']) : new Set<string>();
      out.push(...keys.filter((k) => PAIRS[k] && !named.has(k) && (merge || !MERGE_ONLY.has(k)) && !keys.includes(PAIRS[k])));
    }
    for (const [name, v] of Object.entries(n)) {
      if (name === 'typeAnnotation' || name === 'typeArguments') continue;
      const inMerge = n.type === 'Property' && isNode(n.key) && n.key.name === 'merge' && name === 'value';
      for (const child of Array.isArray(v) ? v : [v]) if (isNode(child)) walk(child, inMerge);
    }
  };
  walk(parseSync(file, text).program as unknown as Node, false);
  return out;
}

it('la garde voit un numéro envoyé seul, et lui seul', () => {
  expect(lonely("call('documents.saveNativeVersion', { documentId, baseVersion: 2, sourceVersion: 1, merge: { other: 2, common: 1, commonId } })")).toEqual(['baseVersion', 'sourceVersion', 'other']);
  expect(lonely('const p = { baseVersion, baseVersionId, sourceVersion, sourceVersionId, merge: { other, otherId, common, commonId } }; const q = { other: 1, common: 2 };')).toEqual([]);
  expect(lonely("call('documents.generate', { templateId, ...(v ? { templateVersion: 2 } : {}) })")).toEqual(['templateVersion']);
});

it('aucun écran n’envoie un numéro de version sans l’identifiant de la version lue', () => {
  const files = readdirSync(ROOT, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
  expect(files.length).toBeGreaterThan(500);
  const found = files.flatMap((f) => {
    const text = readFileSync(join(ROOT, f), 'utf8');
    return /\b(base|source|template)Version\b/.test(text) ? lonely(text, f).map((k) => `${f} : ${k}`) : [];
  });
  expect(found).toEqual([]);
});
