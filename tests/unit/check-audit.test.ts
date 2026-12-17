/**
 * Vulnérabilités connues (`scripts/check-audit.mjs`, SEC-N13, D-414) : rapport `npm audit --json` fabriqué, liste
 * d'exceptions fabriquée. Élevée ou critique : toujours refusée ; modérée : seulement si elle est listée ; une exception
 * que plus rien ne signale : refusée.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const SCRIPT = resolve('scripts/check-audit.mjs');
let root: string | null = null;
afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
  root = null;
});

const avis = (id: string, severity: string) => ({ via: [{ url: `https://github.com/advisories/${id}`, severity, range: '<1.0.0' }], severity });
const LISTE = '| Avis | Paquet |\n| --- | --- |\n| GHSA-aaaa-bbbb-cccc | glob |\n';

function check(vulnerabilities: Record<string, unknown>, liste = LISTE): { status: number | null; out: string } {
  root = mkdtempSync(join(tmpdir(), 'audit-'));
  writeFileSync(join(root, 'rapport.json'), JSON.stringify({ vulnerabilities }));
  writeFileSync(join(root, 'liste.md'), liste);
  const r = spawnSync(process.execPath, [SCRIPT, '--rapport', join(root, 'rapport.json'), '--liste', join(root, 'liste.md')], { encoding: 'utf8' });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

describe('vulnérabilités connues : exceptions datées', () => {
  it('modérée listée : acceptée (les paquets qui en dépendent ne comptent pas à part)', () => {
    const r = check({ glob: avis('GHSA-aaaa-bbbb-cccc', 'moderate'), rimraf: { via: ['glob'], severity: 'moderate' } });
    expect(r.out).toContain('1 avis signalé(s)');
    expect(r.status).toBe(0);
  });

  it('modérée non listée : refusée', () => {
    const r = check({ glob: avis('GHSA-aaaa-bbbb-cccc', 'moderate'), semver: avis('GHSA-zzzz-yyyy-xxxx', 'moderate') });
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/GHSA-zzzz-yyyy-xxxx .*absente de docs\/exploitation\/VULNERABILITES_EXCEPTIONS\.md/);
  });

  it('élevée : refusée même listée', () => {
    const r = check({ glob: avis('GHSA-aaaa-bbbb-cccc', 'high') });
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/gravité high, jamais acceptée/);
  });

  it('exception que plus rien ne signale : refusée', () => {
    const r = check({});
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/GHSA-aaaa-bbbb-cccc : plus signalée par npm audit/);
  });
});
