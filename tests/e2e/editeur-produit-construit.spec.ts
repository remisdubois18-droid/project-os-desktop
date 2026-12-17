/**
 * EDITEUR, étape E0 — produit construit (`dist/`, après `node scripts/build.mjs`) : Lexical est regroupé dans sa version de
 * production, dans un morceau séparé ; ni `yjs`, ni convertisseur Markdown ; l'avis de licence MIT de Lexical est livré.
 */
import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}
const built = () => filesUnder('dist').filter((f) => !f.endsWith('.map') && /\.(js|mjs|cjs|html|css)$/.test(f));

test('produit construit : Lexical de production, dans un morceau séparé, sans yjs ni Markdown', () => {
  const files = built();
  const chunk = files.filter((f) => /RichEditorCore-[^/\\]*\.js$/.test(f));
  expect(chunk).toHaveLength(1);
  const withLexical: string[] = [];
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    // Version de développement de Lexical (messages d'erreur longs) et greffons interdits.
    expect(src, f).not.toContain('Lexical.dev');
    expect(src, f).not.toMatch(/\byjs\b|y-protocols|@lexical\/yjs|@lexical\/markdown|\$convertFromMarkdownString|\$convertToMarkdownString/);
    if (src.includes('data-lexical-editor')) withLexical.push(f);
  }
  // Lexical n'est que dans le morceau de l'éditeur (et ses dépendances partagées), jamais dans le premier chargement.
  expect(withLexical.length).toBeGreaterThan(0);
  for (const f of withLexical) expect(f).not.toMatch(/[/\\]index-[^/\\]*\.js$/);
  const index = readFileSync(join('dist', 'renderer', 'index.html'), 'utf8');
  for (const f of withLexical) expect(index).not.toContain(f.split(/[/\\]/).pop()!);
});

test('produit construit : avis de licence MIT de Lexical livré', () => {
  const notices = readFileSync(join('dist', 'THIRD_PARTY_NOTICES.txt'), 'utf8');
  // OPS-R02 : version lue dans package.json (commune aux quatre paquets), jamais recopiée ici.
  const lexicalVersion = (JSON.parse(readFileSync('package.json', 'utf8')) as { devDependencies: Record<string, string> }).devDependencies.lexical;
  for (const name of ['lexical', '@lexical/rich-text', '@lexical/list', '@lexical/history']) expect(notices).toContain(`${name}@${lexicalVersion}`);
  expect(notices).toContain('Copyright (c) Meta Platforms, Inc. and affiliates.');
  expect(notices).not.toMatch(/@lexical\/(yjs|markdown|react|link)@/);
});
