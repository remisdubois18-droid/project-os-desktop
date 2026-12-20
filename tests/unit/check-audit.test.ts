/**
 * Vulnérabilités connues (`scripts/check-audit.mjs`, SEC-N13, D-426) : rapport `npm audit --json` fabriqué, liste
 * d'exceptions fabriquée. Élevée ou critique : toujours refusée ; modérée : seulement si elle est listée ; une exception
 * que plus rien ne signale, ou dont la date « À revoir le » est absente, illisible ou dépassée : refusée.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { composants } from '../../scripts/composants-hors-npm.mjs';

const SCRIPT = resolve('scripts/check-audit.mjs');
let root: string | null = null;
afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
  root = null;
});

const avis = (id: string, severity: string) => ({ via: [{ url: `https://github.com/advisories/${id}`, severity, range: '<1.0.0' }], severity });
const ENTETE = '| Avis | Paquet | Inscrit le | À revoir le |\n| --- | --- | --- | --- |\n';
const liste = (revoir: string) => `${ENTETE}| GHSA-aaaa-bbbb-cccc | glob | 2026-12-17 | ${revoir} |\n`;
const LISTE = liste('2099-12-31');
/** Liste des composants hors npm conforme au code, revue du jour valable 30 jours (chantier S3) : ces essais ne dépendent pas de la date. */
const jourIso = (decalage: number) => {
  const d = new Date();
  d.setDate(d.getDate() + decalage);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
};
const composantsListe = (revu = jourIso(0), revoir = jourIso(30)) =>
  '| Composant | Version livrée | Revu le | À revoir le |\n| --- | --- | --- | --- |\n' +
  composants().map((c) => `| ${c.id} | ${c.version} | ${revu} | ${revoir} |`).join('\n') + '\n';

function check(vulnerabilities: Record<string, unknown>, liste = LISTE, composantsMd = composantsListe()): { status: number | null; out: string } {
  root = mkdtempSync(join(tmpdir(), 'audit-'));
  writeFileSync(join(root, 'rapport.json'), JSON.stringify({ vulnerabilities }));
  writeFileSync(join(root, 'liste.md'), liste);
  writeFileSync(join(root, 'composants.md'), composantsMd);
  const r = spawnSync(process.execPath, [SCRIPT, '--rapport', join(root, 'rapport.json'), '--liste', join(root, 'liste.md'), '--composants', join(root, 'composants.md')], { encoding: 'utf8' });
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

  it('date de revue dépassée : refusée', () => {
    const r = check({ glob: avis('GHSA-aaaa-bbbb-cccc', 'moderate') }, liste('2020-01-01'));
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/GHSA-aaaa-bbbb-cccc : date de revue dépassée \(2020-01-01\)/);
  });

  it('date de revue absente ou illisible : refusée', () => {
    for (const revoir of ['', 'fin janvier', '2027-02-30']) {
      const r = check({ glob: avis('GHSA-aaaa-bbbb-cccc', 'moderate') }, liste(revoir));
      expect(r.status, revoir).toBe(1);
      expect(r.out).toMatch(/GHSA-aaaa-bbbb-cccc : date « À revoir le » absente ou illisible/);
    }
  });

  it('date de revue du jour : encore acceptée', () => {
    const d = new Date();
    const jour = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    const r = check({ glob: avis('GHSA-aaaa-bbbb-cccc', 'moderate') }, liste(jour));
    expect(r.status).toBe(0);
  });

  it('composants hors npm (chantier S3) : revue dépassée ou composant manquant → refus, même sans avis npm', () => {
    const r = check({ glob: avis('GHSA-aaaa-bbbb-cccc', 'moderate') }, LISTE, composantsListe('2019-12-31', '2020-01-31'));
    expect(r.status).toBe(1);
    expect(r.out).toMatch(/composant hors npm — libreoffice : date de revue dépassée \(2020-01-31\)/);
    const sansJava = composantsListe().split('\n').filter((l) => !l.startsWith('| temurin ')).join('\n');
    const r2 = check({ glob: avis('GHSA-aaaa-bbbb-cccc', 'moderate') }, LISTE, sansJava);
    expect(r2.status).toBe(1);
    expect(r2.out).toMatch(/temurin 21\.0\.13\+9 : livré mais absent/);
  });

  it('la liste du dépôt a une date de revue lisible pour chaque ligne', () => {
    const r = check({ glob: avis('GHSA-c6wh-w8c3-cv3g', 'moderate'), semver: avis('GHSA-rfgr-cjwv-66j6', 'moderate') }, readFileSync(resolve('docs/exploitation/VULNERABILITES_EXCEPTIONS.md'), 'utf8'));
    expect(r.out).not.toMatch(/absente ou illisible/);
  });
});
