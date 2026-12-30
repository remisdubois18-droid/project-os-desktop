/**
 * ARCH-N05 (audit du 2026-12-16, chantier B8) : la racine du dépôt ne garde que ce qui sert aujourd'hui, et les consignes
 * lues par les agents ne se contredisent pas. Les fichiers de l'ancien outil Devin sont dans docs/archive/devin/.
 * Ajouter un fichier à la racine : l'inscrire ici, avec sa raison.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Entrées de la racine suivies par git (ou nouvelles, non ignorées). */
function rootEntries(): string[] {
  const r = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: resolve('.'), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  expect(r.status).toBe(0);
  return [...new Set(r.stdout.split('\n').filter(Boolean).map((p) => p.split('/')[0]!))].sort();
}

const ATTENDUES = [
  '.gitattributes',
  '.github', // vérifications automatiques, recette Windows, Dependabot
  '.gitignore',
  '.gitleaksignore', // fausses alertes de la recherche de secrets (mots de passe d'essai), par empreinte (D-467)
  '.oxlintrc.json', // analyse courte du code (oxlint, D-426)
  '.vitest', // réglages partagés de Vitest
  'AGENTS.md', // renvoi vers CLAUDE.md pour les autres outils d'agents
  'CLAUDE.md',
  'LICENSE', // tous droits réservés (D-1252)
  'README.md',
  'build', // ressources de l'installateur
  'deploy',
  'docs',
  'electron-builder.yml',
  'package-lock.json',
  'package.json',
  'playwright.config.ts',
  'resources',
  'scripts',
  'src',
  'tests',
  'tools',
  'tsconfig.base.json',
  'tsconfig.node.json',
  'tsconfig.web.json',
  'vite.config.mts',
  'vitest.config.mts',
];

describe('racine du dépôt et consignes des agents', () => {
  it('aucune entrée inattendue à la racine', () => {
    expect(rootEntries().filter((e) => !ATTENDUES.includes(e))).toEqual([]);
  });

  it('aucun fichier de la racine ne cite l’ancien outil Devin', () => {
    const files = rootEntries().filter((e) => /\.(md|cmd|ps1|json|ya?ml|mts|ts)$/.test(e));
    expect(files.filter((f) => /devin/i.test(f) || /devin/i.test(readFileSync(resolve(f), 'utf8')))).toEqual([]);
  });

  it('AGENTS.md renvoie à CLAUDE.md ; aucun des deux ne dit que main n’a pas de code', () => {
    const agents = readFileSync(resolve('AGENTS.md'), 'utf8');
    const claude = readFileSync(resolve('CLAUDE.md'), 'utf8');
    expect(agents).toContain('CLAUDE.md');
    expect(agents.split('\n').length).toBeLessThan(10);
    for (const text of [agents, claude]) {
      expect(text).not.toMatch(/sans code applicatif/);
      expect(text).not.toMatch(/Ne repartez pas de `?main`?/);
    }
  });
});
