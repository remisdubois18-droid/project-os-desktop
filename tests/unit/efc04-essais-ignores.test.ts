/**
 * EFC-04 (audit du 21/12/2026) : le contrôle bloquant essaie vraiment ce qui est livré.
 *   1. tableau des essais ignorés par composant et plafond par fichier (`scripts/ci/essais-ignores.mjs`) ;
 *   2. lecteur .mpp préparé sur le poste d'essai et exigé (`scripts/ci/preparer-linux.sh`, `verifications.yml`) ;
 *   3. plafond relu : chaque fichier listé existe (un fichier renommé ne garde pas un plafond fantôme).
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLAFOND, comparer, composant, ignoresParFichier, tableau } from '../../scripts/ci/essais-ignores.mjs';

const rapport = (fichiers: Record<string, string[]>) => ({
  testResults: Object.entries(fichiers).map(([name, statuts]) => ({ name: resolve(name), assertionResults: statuts.map((status) => ({ status })) })),
});

describe('essais ignorés : tableau et plafond', () => {
  const parFichier = ignoresParFichier(rapport({
    'tests/integration/imp-mpp-lecteur.test.ts': ['passed', 'skipped', 'skipped'],
    'tests/unit/acl-ntfs.test.ts': ['skipped', 'passed'],
    'tests/unit/rien.test.ts': ['passed', 'todo'],
    'tests/unit/tout-bon.test.ts': ['passed'],
  }));

  it('compte par fichier (ignorés : skipped, pending, todo), chemins relatifs', () => {
    expect(parFichier.get('tests/integration/imp-mpp-lecteur.test.ts')).toEqual({ ignores: 2, total: 3 });
    expect(parFichier.get('tests/unit/rien.test.ts')).toEqual({ ignores: 1, total: 2 });
    expect(parFichier.get('tests/unit/tout-bon.test.ts')).toEqual({ ignores: 0, total: 1 });
  });

  it('composants reconnus par le nom du fichier', () => {
    expect(composant('tests/integration/imp-mpp-import.test.ts')).toBe('Lecteur .mpp (MPXJ)');
    expect(composant('tests/integration/imports-odb.test.ts')).toBe('Lecteur ODB (bases LibreOffice)');
    expect(composant('tests/unit/one-component.test.ts')).toBe('Lecteur OneNote');
    expect(composant('tests/unit/milestone-dates.test.ts')).toBe('autre');
    expect(composant('tests/unit/d234-changement-dossier-windows.test.ts')).toBe('Windows (droits NTFS, disques, liens)');
  });

  it('tableau par composant, fichiers sans essai ignoré absents', () => {
    const t = tableau(parFichier);
    expect(t).toContain('| Lecteur .mpp (MPXJ) | 2 | 3 | integration/imp-mpp-lecteur.test.ts (2) |');
    expect(t).not.toContain('tout-bon');
    expect(tableau(new Map())).toBe('Aucun essai ignoré.\n');
  });

  it('au-delà du plafond (0 pour un fichier non listé) : échec nommé ; en deçà : plafond à baisser', () => {
    const { trop, aBaisser } = comparer(parFichier, { 'tests/integration/imp-mpp-lecteur.test.ts': 0, 'tests/unit/acl-ntfs.test.ts': 17 });
    expect(trop).toEqual([
      'tests/integration/imp-mpp-lecteur.test.ts : 2 essai(s) ignoré(s), plafond 0 (Lecteur .mpp (MPXJ))',
      'tests/unit/rien.test.ts : 1 essai(s) ignoré(s), plafond 0 (autre)',
    ]);
    expect(aBaisser).toEqual(['tests/unit/acl-ntfs.test.ts : 1 ignoré(s), plafond 17']);
  });
});

describe('plafond du dépôt et poste d’essai', () => {
  const plafond = JSON.parse(readFileSync(PLAFOND, 'utf8')) as Record<string, unknown>;
  it('chaque fichier listé existe et porte un nombre entier positif ; aucun plafond pour le lecteur .mpp', () => {
    for (const [f, n] of Object.entries(plafond)) {
      if (f === '_lisez_moi') continue;
      expect(existsSync(f), f).toBe(true);
      expect(Number.isInteger(n) && (n as number) > 0, f).toBe(true);
      expect(composant(f), f).not.toBe('Lecteur .mpp (MPXJ)');
    }
  });
  it('lecteur .mpp préparé sur le poste d’essai Linux, et exigé par chaque passage de Vitest', () => {
    expect(readFileSync('scripts/ci/preparer-linux.sh', 'utf8')).toMatch(/node scripts\/prepare-mpp\.mjs --echantillons/);
    const wf = readFileSync('.github/workflows/verifications.yml', 'utf8');
    // Les deux passages qui bloquent (« contrôles et tests unitaires », suite complète) ; la couverture n'est qu'un relevé.
    const tache = (nom: string) => {
      const debut = wf.indexOf(`\n  ${nom}:\n`);
      const fin = wf.indexOf('\n\n  ', debut + 1);
      return wf.slice(debut, fin < 0 ? wf.length : fin);
    };
    for (const nom of ['rapide', 'complet']) {
      const t = tache(nom);
      expect(t, nom).toMatch(/npx vitest run/);
      expect(t, nom).toContain("PROJECT_OS_REQUIRE_MPP: '1'");
      expect(t, nom).toContain('node scripts/ci/essais-ignores.mjs vitest-rapport.json');
    }
  });
});
