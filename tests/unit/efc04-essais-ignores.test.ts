/**
 * EFC-04 (audit du 21/12/2026) : le contrôle bloquant essaie vraiment ce qui est livré.
 *   1. tableau des essais ignorés par composant et plafond par fichier (`scripts/ci/essais-ignores.mjs`) ;
 *   2. lecteur .mpp préparé sur le poste d'essai et exigé (`scripts/ci/preparer-linux.sh`, `verifications.yml`) ;
 *   3. Java livré, binaire d'essai OneNote et passerelle ODB joués aussi ; droits Windows comptés par la recette Windows ;
 *   4. plafond relu : chaque fichier listé existe (un fichier renommé ne garde pas un plafond fantôme).
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLAFOND, comparer, composant, ignoresParFichier, tableau } from '../../scripts/ci/essais-ignores.mjs';
import { AILLEURS, DUREES, deLaSuite, repartir, tousLesEssais } from '../../scripts/ci/repartir-essais.mjs';
import { JOUES_AU_MOINS, releverDroits } from '../../scripts/windows/essais-droits.mjs';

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
  const wf = readFileSync('.github/workflows/verifications.yml', 'utf8');
  const tache = (nom: string) => {
    const debut = wf.indexOf(`\n  ${nom}:\n`);
    expect(debut, nom).toBeGreaterThan(0);
    const fin = wf.indexOf('\n\n  ', debut + 1);
    return wf.slice(debut, fin < 0 ? wf.length : fin);
  };
  it('lecteur .mpp préparé sur le poste d’essai Linux, et exigé par chaque passage de Vitest', () => {
    expect(readFileSync('scripts/ci/preparer-linux.sh', 'utf8')).toMatch(/node scripts\/prepare-mpp\.mjs --echantillons/);
    // Les deux passages qui bloquent (« contrôles et tests unitaires », suite complète) ; la couverture n'est qu'un relevé.
    for (const nom of ['rapide', 'complet']) {
      const t = tache(nom);
      expect(t, nom).toMatch(/npx vitest run/);
      expect(t, nom).toContain("PROJECT_OS_REQUIRE_MPP: '1'");
      expect(t, nom).toContain('node scripts/ci/essais-ignores.mjs vitest-rapport.json');
    }
  });

  it('Java livré et lecteur OneNote natif : préparés, exigés, un seul essai OneNote propre à Windows reste ignoré', () => {
    expect(tache('complet')).toContain("PREPARER_JAVA_LIVRE: '1'");
    expect(tache('complet')).toContain("PROJECT_OS_REQUIRE_JAVA: '1'");
    for (const nom of ['rapide', 'complet']) expect(tache(nom), nom).toContain("PREPARER_ONE_ESSAI: '1'");
    expect(plafond['tests/integration/d341-java-embarque.test.ts']).toBeUndefined();
    expect(plafond['tests/unit/one-component.test.ts']).toBe(1);
  });

  it('passerelle ODB : retirée de la suite complète seulement parce que sa tâche la joue en entier, plafond nul', () => {
    const odb = 'tests/integration/imports-odb.test.ts';
    // Aucun autre fichier n'est écarté de la suite complète (`repartir-essais.mjs`, D-667).
    expect(AILLEURS).toEqual([odb]);
    expect(tache('complet')).not.toContain('--exclude');
    expect(tache('odb')).toContain('./scripts/ci/essais-odb.sh');
    expect(tache('odb')).not.toContain('continue-on-error');
    const essais = readFileSync('scripts/ci/essais-odb.sh', 'utf8');
    expect(essais).toContain(`vitest run ${odb}`);
    expect(essais).toContain('PROJECT_OS_ODB_TEST_RUNTIME=/');
    expect(essais).toContain('node scripts/ci/essais-ignores.mjs vitest-rapport.json');
    expect(plafond[odb]).toBeUndefined();
    // L'écran d'import est joué au même endroit : un parcours ignoré ou en échec y rend la tâche rouge.
    expect(essais).toContain('run-e2e.mjs tests/e2e/imports-odb.spec.ts');
    expect(essais).toContain("grep -Eq '^ *2 passed'");
  });

  it('droits Windows : chaque fichier ignoré par le contrôle Linux est compté, avec un minimum, par la recette Windows', () => {
    const windows = Object.keys(plafond).filter((f) => composant(f) === 'Windows (droits NTFS, disques, liens)');
    expect(Object.keys(JOUES_AU_MOINS).sort()).toEqual(windows.sort());
    expect(readFileSync('.github/workflows/recette-windows.yml', 'utf8')).toMatch(/node scripts\/windows\/essais-droits\.mjs \(Join-Path \$env:RUNNER_TEMP 'vitest-windows\.json'\)/);
  });
});

describe('parts de la suite complète (D-667)', () => {
  const tous = tousLesEssais();
  const durees = JSON.parse(readFileSync(DUREES, 'utf8')) as Record<string, unknown>;

  it('chaque fichier d’essais est joué : une part et une seule, la tâche des essais unitaires, ou la passerelle ODB', () => {
    const joues = repartir(deLaSuite(tous), durees, 5).flatMap((p) => p.fichiers);
    expect(new Set(joues).size).toBe(joues.length);
    const parts = new Set(joues);
    const oublies = tous.filter((f) => !parts.has(f) && !AILLEURS.includes(f) && !/^tests\/unit(-web)?\//.test(f));
    expect(oublies).toEqual([]);
    expect(joues.length).toBeGreaterThan(1000);
    const wf = readFileSync('.github/workflows/verifications.yml', 'utf8');
    expect(wf).toContain('npx vitest run tests/unit tests/unit-web --reporter=default');
    expect(wf).toContain('node scripts/ci/repartir-essais.mjs ${{ matrix.part }}/5 > "$RUNNER_TEMP/part.txt"');
    expect(wf).toMatch(/matrix:\n\s+part: \[1, 2, 3, 4, 5\]/);
  });

  it('mêmes parts quel que soit l’ordre des fichiers ; un fichier sans durée est joué ; les plus longs sont séparés', () => {
    const f = ['a', 'b', 'c', 'd', 'neuf'];
    const parts = repartir(f, { a: 100, b: 90, c: 20, d: 10 }, 2);
    expect(parts.map((p) => p.fichiers)).toEqual([['a', 'd', 'neuf'], ['b', 'c']]);
    expect(repartir([...f].reverse(), { a: 100, b: 90, c: 20, d: 10 }, 2)).toEqual(parts);
  });

  it('un essai unitaire qui cite LibreOffice ou le Java livré est rejoué par la suite complète, seule à les préparer', () => {
    const suite = deLaSuite(tous);
    // Sans le composant, ces fichiers ignorent des cas, ou réussissent sans rien jouer : aucun plafond ne le voit.
    for (const f of ['formats-conversion', 'formats-plat', 'formats-robustesse-7', 'formats-reels', 'check-package-extra-resources']) expect(suite).toContain(`tests/unit/${f}.test.ts`);
    const textes: Record<string, string> = { 'tests/unit/a.test.ts': 'locateConverter() // LibreOffice', 'tests/unit/b.test.ts': "join(root, 'build', 'java')", 'tests/unit/c.test.ts': 'rien' };
    expect(deLaSuite(Object.keys(textes), (f) => textes[f]!)).toEqual(['tests/unit/a.test.ts', 'tests/unit/b.test.ts']);
  });
});

describe('recette Windows : nombre d’essais des droits vraiment joués', () => {
  const f = 'tests/integration/workspace-acl.test.ts';
  const passage = (statuts: string[]) => ignoresParFichier(rapport({ [f]: statuts, 'tests/unit/rien.test.ts': ['passed'] }));
  const cinq = ['passed', 'passed', 'passed', 'passed', 'passed'];

  it('nombre écrit au compte rendu, refus sous le minimum', () => {
    const vert = releverDroits(passage(cinq), { [f]: 5 });
    expect(vert.refus).toEqual([]);
    expect(vert.texte).toContain('5 essais joués ici (dont 5 que le contrôle Linux ignore), 0 ignorés ici');
    expect(vert.texte).toContain('| integration/workspace-acl.test.ts | 5 | 5 | 0 | 5 |');
    expect(releverDroits(passage([...cinq.slice(1), 'skipped']), { [f]: 5 }).refus).toEqual([`${f} : 4 essai(s) joué(s), minimum 5`]);
  });

  it('aucun de ces essais dans le rapport : refusé, sauf pour une part ou une recette ciblée', () => {
    const vide = ignoresParFichier(rapport({ 'tests/unit/rien.test.ts': ['passed'] }));
    expect(releverDroits(vide, {}).refus).toEqual(['aucun essai des droits Windows dans ce rapport']);
    expect(releverDroits(vide, {}, { partielle: true }).refus).toEqual([]);
  });
});
