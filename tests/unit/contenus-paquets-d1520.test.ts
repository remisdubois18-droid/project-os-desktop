/** D-1520 : les logiciels contenus dans un paquet déjà assemblé (pdf.js) sont déclarés, avec leur avis de licence. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { componentsList, nativeNotices, type BundledPackage } from '../../scripts/composants-livres.mjs';
import { PACKAGE_CONTENTS, contentMark, contentsOf, undeclaredContents } from '../../scripts/contenus-paquets.mjs';
// @ts-expect-error script JavaScript de la coordination, sans déclaration de types
import { shippedClosure } from '../../scripts/licences-lib.mjs';

const root = join(__dirname, '..', '..');
const pdfjs = join(root, 'node_modules', 'pdfjs-dist');
const FILES = ['legacy/build/pdf.mjs', 'legacy/build/pdf.worker.mjs', 'build/pdf.mjs', 'build/pdf.worker.mjs'];
const sources = FILES.flatMap((f) => (JSON.parse(readFileSync(join(pdfjs, `${f}.map`), 'utf8')) as { sources: string[] }).sources);
const { parts, elsewhere } = PACKAGE_CONTENTS['pdfjs-dist']!;

describe('logiciels contenus dans pdf.js', () => {
  it('tout ce que ses cartes de sources citent est déclaré, et rien de plus', () => {
    const cited = new Set(sources.map(contentMark).filter((m) => m !== null));
    expect([...cited].sort()).toEqual([...parts.map((p) => p.mark), ...elsewhere].sort());
  });

  it('dagre contient graphlib, à la version déclarée ; la carte du paquet le dit, celle de l’interface non', () => {
    const map = JSON.parse(readFileSync(join(root, 'node_modules/@dagrejs/dagre/dist/dagre.esm.js.map'), 'utf8')) as { sources: string[]; sourcesContent: string[] };
    const [part] = PACKAGE_CONTENTS['@dagrejs/dagre']!.parts;
    expect([...new Set(map.sources.map(contentMark).filter((m) => m !== null))]).toEqual([part!.mark]);
    expect(map.sourcesContent[map.sources.findIndex((s) => s.endsWith('graphlib/lib/version.ts'))]).toContain(`'${part!.version}'`);
  });

  it('core-js : la version écrite dans le fichier livré', () => {
    const version = /version: '([^']+)',\n\s+mode: IS_PURE/.exec(readFileSync(join(pdfjs, 'legacy/build/pdf.worker.mjs'), 'utf8'))?.[1];
    expect(parts.find((p) => p.name === 'core-js')?.version).toBe(version);
  });

  it('dans la liste des composants et dans les avis de licence', () => {
    const closure = [...(shippedClosure(root) as Map<string, BundledPackage>).values()].filter((e) => e.dir);
    const { components } = componentsList({ version: '9.9.9', stamp: { commit: 'abcdef123', dirty: false, builtAt: '2027-01-02T10:00:00Z' }, bundled: closure });
    const inside = components.find((c) => c.name === 'pdfjs-dist')?.components;
    expect(inside?.map((c) => [c.name, c.licenses])).toEqual(['core-js', 'Brotli (décodeur)', 'qcms'].map((n) => [n, [{ expression: 'MIT' }]]));
    const text = nativeNotices();
    for (const t of ['core-js 3.51.0 — MIT', 'Denis Pushkarev', 'by the Brotli Authors', 'Marti Maria', '@dagrejs/graphlib 4.1.0 — MIT']) expect(text, t).toContain(t);
    for (const p of parts) expect(existsSync(join(root, 'scripts/components/notices', p.notice)), p.name).toBe(true);
  });

  it('une autre version de pdf.js demande un nouveau relevé', () => {
    expect(() => contentsOf('pdfjs-dist', '99.0.0')).toThrow(/ont été relevés pour 6\./);
    expect(contentsOf('react', '99.0.0')).toEqual([]);
  });
});

describe('contrôle de la construction', () => {
  it('un logiciel ni regroupé ni déclaré est nommé ; le reste passe', () => {
    const given = [
      '../../node_modules/react/index.js',
      '../../node_modules/@lexical/list/LexicalList.mjs',
      'webpack://pdf.js/node_modules/core-js/internals/a-string.js',
      'webpack://pdf.js/./external/brotli/decode.js',
      'webpack://pdf.js/./external/nouveau/lib.js',
      'webpack://autre/node_modules/@portee/inconnu/index.js',
      '../src/renderer/external/ecran.ts',
      '../src/core/domain/dates.ts',
    ];
    expect(undeclaredContents(given, ['react', '@lexical/list'])).toEqual(['external/nouveau', 'node_modules/@portee/inconnu']);
  });
});
