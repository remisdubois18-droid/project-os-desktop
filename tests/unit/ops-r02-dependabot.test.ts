/**
 * OPS-R02 (audit du 2026-12-17, chantier F4, D-387) : les demandes de Dependabot doivent pouvoir passer au vert sans
 * retouche d'essai. Electron reste hors de Dependabot (sa montée exige une nouvelle publication des sources) et les
 * composants sont répartis en trois demandes pour qu'une montée bloquante n'arrête pas les autres.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const config = readFileSync('.github/dependabot.yml', 'utf8');
const npm = config.slice(config.indexOf('package-ecosystem: npm'), config.indexOf('package-ecosystem: github-actions'));

describe('Dependabot (OPS-R02)', () => {
  it('npm : Electron exclu, sauts majeurs exclus, trois groupes dont un dernier qui prend tout le reste', () => {
    expect(npm).toMatch(/ignore:\n(?:.*\n)*? {6}- dependency-name: electron\n/);
    expect(npm).toContain('update-types: ["version-update:semver-major"]');
    const groups = [...npm.matchAll(/^ {6}([a-z-]+):\n {8}patterns: \[(.*)\]$/gm)].map((m) => [m[1], m[2]]);
    expect(groups.map(([g]) => g)).toEqual(['outils', 'interface', 'autres']);
    expect(groups.at(-1)?.[1]).toBe('"*"');
    expect(npm).toMatch(/open-pull-requests-limit: 3\n/);
  });

  it('aucun essai unitaire ne recopie la version exacte d’un composant surveillé', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { devDependencies: Record<string, string> };
    const watched = ['@dagrejs/dagre', '@svar-ui/react-gantt', 'lexical', 'lucide-react', 'pdfjs-dist', 'imapflow'];
    const offenders: string[] = [];
    for (const f of readdirSync('tests/unit').filter((n) => n.endsWith('.ts'))) {
      const text = readFileSync(join('tests/unit', f), 'utf8');
      for (const name of watched) {
        const v = pkg.devDependencies[name];
        if (v && new RegExp(`['"\`]${v.replace(/\./g, '\\.')}['"\`]`).test(text)) offenders.push(`${f} : ${name} ${v}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
