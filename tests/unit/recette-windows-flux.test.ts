/**
 * Recette Windows hébergée (`.github/workflows/recette-windows.yml`), décision D-227 du propriétaire (point 3 : « si c'est
 * une fonctionnalité disponible dans l'outil il faut bien la tester ») : LibreOffice installé sur les tâches Windows qui en
 * ont besoin, composant OneNote WebAssembly préparé sous Ubuntu et transmis aux parts Windows, suite unitaire répartie en
 * parts (`vitest_shards` de la demande). Gardes du flux lui-même, sans rien lancer sur GitHub :
 *   - le filtre réel de la tâche « demande » (bash et jq) est exécuté sur des demandes d'essai (hors Windows : `bash` y
 *     désigne souvent le lanceur WSL de System32, et jq n'y est pas garanti) ;
 *   - la structure des tâches et les protections (autorisation, révision, identifiants, artefacts) sont lues dans le texte ;
 *   - le contrôle du composant OneNote (`scripts/windows/composant-one.mjs`, ligne de commande
 *     `verifier-composant-one.mjs`) est exécuté sur un composant fabriqué ; l'épingle de son manifeste est recalculée à
 *     partir des entrées du dépôt ;
 *   - l'installateur de la chaîne Rust de l'ouvrier Ubuntu (`installer-chaine-rust.mjs`) est exécuté sur une archive
 *     altérée (refus avant extraction) ; le plan de la seconde passe des parcours (`parcours-libreoffice-plan.mjs`) est
 *     exécuté sur des listes fabriquées et sur la liste réelle de Playwright (aucun parcours lancé) ;
 *   - le script PowerShell d'installation de LibreOffice n'est PAS exécuté ici (ni PowerShell, ni réseau vers
 *     documentfoundation.org) : seule sa forme est gardée (ordre signature → propriétés de l'MSI → installation,
 *     emplacement du produit, version exigée).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import { verifierComposantOne } from '../../scripts/windows/composant-one.mjs';
import { EXCLUS, fichiersLibreOffice, planParcours } from '../../scripts/windows/parcours-libreoffice-plan.mjs';

const RACINE = join(__dirname, '../..');
const lire = (chemin: string) => readFileSync(join(RACINE, chemin), 'utf8').replace(/\r\n/g, '\n');
const FLUX = lire('.github/workflows/recette-windows.yml');
const LIGNES = FLUX.split('\n');
const sha = (octets: Buffer | string) => createHash('sha256').update(octets).digest('hex');

/** Bloc d'une tâche (`  <id>:` jusqu'à la tâche suivante). */
function tache(id: string): string {
  const debut = LIGNES.indexOf(`  ${id}:`);
  if (debut < 0) throw new Error(`Tâche « ${id} » introuvable dans recette-windows.yml.`);
  const suivante = LIGNES.findIndex((ligne, i) => i > debut && /^ {2}[A-Za-z0-9_-]+:\s*$/.test(ligne));
  return LIGNES.slice(debut, suivante < 0 ? LIGNES.length : suivante).join('\n');
}
/** Étapes d'une tâche, dans l'ordre : nom et bloc. */
function etapes(id: string): Array<{ nom: string; bloc: string }> {
  const lignes = tache(id).split('\n');
  const debuts = lignes.flatMap((ligne, i) => (/^ {6}- name: /.test(ligne) ? [i] : []));
  return debuts.map((debut, k) => {
    const bloc = lignes.slice(debut, debuts[k + 1] ?? lignes.length).join('\n');
    return { nom: lignes[debut]!.replace(/^ {6}- name: /, ''), bloc };
  });
}
function etape(id: string, prefixe: string): string {
  const trouvees = etapes(id).filter((e) => e.nom.startsWith(prefixe));
  if (trouvees.length !== 1) throw new Error(`Étape « ${prefixe} » de « ${id} » : ${trouvees.length} trouvée(s).`);
  return trouvees[0]!.bloc;
}
/** Script `run: |` d'un bloc d'étape, indentation retirée. */
function script(bloc: string): string {
  const lignes = bloc.split('\n');
  const debut = lignes.findIndex((ligne) => /^ {8}run: \|\s*$/.test(ligne));
  if (debut < 0) throw new Error('Étape sans script « run: | ».');
  const corps: string[] = [];
  for (const ligne of lignes.slice(debut + 1)) {
    if (ligne.trim() !== '' && !ligne.startsWith(' '.repeat(10))) break;
    corps.push(ligne.slice(10));
  }
  return `${corps.join('\n').trimEnd()}\n`;
}

/** Blocs qui suivent chaque occurrence de `marqueur`, jusqu'à l'étape ou la tâche suivante. */
const blocsApres = (marqueur: string) => FLUX.split(marqueur).slice(1).map((suite) => suite.split(/\n(?: {6}- name: | {2}[A-Za-z0-9_-]+:\n)/)[0]!);

const temporaires: string[] = [];
afterEach(() => { for (const dossier of temporaires.splice(0)) rmSync(dossier, { recursive: true, force: true }); });
const dossierTemporaire = (prefixe: string) => { const d = mkdtempSync(join(tmpdir(), prefixe)); temporaires.push(d); return d; };

const outils = process.platform !== 'win32' && spawnSync('bash', ['--version']).status === 0 && spawnSync('jq', ['--version']).status === 0;

describe.skipIf(!outils)(`demande : filtre réel de la tâche « demande », exécuté (bash et jq${outils ? '' : ' absents ou poste Windows : non exécuté'})`, () => {
  const lecture = script(etape('demande', 'Read the request'));
  function lireDemande(demande: unknown, evenement = 'push'): { code: number | null; sorties: Record<string, string>; journal: string } {
    const dossier = dossierTemporaire('recette-demande-');
    mkdirSync(join(dossier, '.github'));
    writeFileSync(join(dossier, '.github/recette-windows.demande.json'), typeof demande === 'string' ? demande : JSON.stringify(demande));
    writeFileSync(join(dossier, 'lire.sh'), lecture);
    const sortie = join(dossier, 'sortie');
    writeFileSync(sortie, '');
    const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', join(dossier, 'lire.sh')], {
      cwd: dossier, encoding: 'utf8',
      env: { PATH: process.env.PATH ?? '', EVENT: evenement, IN_AUTH: 'true', IN_SCOPE: 'tests', IN_SHA: 'a'.repeat(40), REF_SHA: 'a'.repeat(40), GITHUB_OUTPUT: sortie },
    });
    const sorties = Object.fromEntries(readFileSync(sortie, 'utf8').split('\n').filter(Boolean).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
    return { code: r.status, sorties, journal: `${r.stdout}${r.stderr}` };
  }
  const fichiers = ['tests/unit/one-wasm-component.test.ts', 'tests/integration/b1-visionneuse-api.test.ts'];

  // Demande de la recette D-226 (2026-11-14), FIGÉE ici : la demande versionnée change à chaque recette (parts, fichiers,
  // autorisation retirée après l'exécution) ; l'essai ne doit jamais en dépendre.
  const DEMANDE_D226 = { cost_authorized: true, scope: 'tout', note: 'Accord du propriétaire du 2026-11-13 : une seule exécution.',
    demande: '2026-11-14 : recette complète (portée « tout ») de la version finale.' };

  it('vitest_shards absent : une part, comme avant ; une demande de la forme de D-226 reste lue à l’identique', () => {
    for (const demande of [DEMANDE_D226, { cost_authorized: true, scope: 'tests' }]) {
      const r = lireDemande(demande);
      expect(r.code, r.journal).toBe(0);
      expect(r.sorties).toMatchObject({ autorise: 'true', nb_parts: '1', parts: '[1]', vitest_files: '' });
    }
  });
  it('demande versionnée actuelle : bien formée (lue sans erreur, jamais refusée pour un champ invalide), quelle que soit sa valeur', () => {
    // Contrôle sous Linux avant l'envoi : une demande refusée pour un champ invalide ne lancerait rien. Autorisée ou non,
    // une part ou plusieurs, ciblée ou complète : seule la validité est exigée, jamais un contenu particulier.
    const r = lireDemande(lire('.github/recette-windows.demande.json'));
    expect(r.code, r.journal).toBe(0);
    expect(r.journal).not.toContain('demande refusée');
    expect(r.sorties.autorise).toMatch(/^(true|false)$/);
    expect(JSON.parse(r.sorties.parts!)).toEqual(Array.from({ length: Number(r.sorties.nb_parts) }, (_, i) => i + 1));
  });
  it.each([1, 4, 6, 8])('vitest_shards = %i : autant de parts, numérotées de 1 à N', (n) => {
    const r = lireDemande({ cost_authorized: true, scope: 'tout', vitest_shards: n });
    expect(r.sorties).toMatchObject({ autorise: 'true', nb_parts: String(n), parts: JSON.stringify(Array.from({ length: n }, (_, i) => i + 1)) });
  });
  it.each([['0', 0], ['9', 9], ['-1', -1], ['2.5', 2.5], ['texte « 4 »', '4'], ['null', null], ['booléen', true], ['tableau', [4]]] as const)('vitest_shards invalide (%s) : demande refusée, une seule part au plus', (_nom, valeur) => {
    const r = lireDemande({ cost_authorized: true, scope: 'tout', vitest_shards: valeur });
    expect(r.code, r.journal).toBe(0);
    expect(r.sorties).toMatchObject({ autorise: 'false', nb_parts: '1', parts: '[1]' });
    expect(r.journal).toContain('demande refusée : vitest_shards');
  });
  it('vitest_shards écrit 4.0 : refusé (le nombre est écrit tel quel, sans repli)', () => {
    const r = lireDemande('{"cost_authorized":true,"scope":"tout","vitest_shards":4.0}');
    expect(r.sorties.autorise).toBe('false');
  });
  it('recette ciblée : vitest_files impose une seule part ; vitest_shards > 1 avec elle refuse la demande', () => {
    expect(lireDemande({ cost_authorized: true, scope: 'tests', vitest_files: fichiers }).sorties).toMatchObject({ autorise: 'true', nb_parts: '1', vitest_files: fichiers.join(' ') });
    expect(lireDemande({ cost_authorized: true, scope: 'tests', vitest_files: fichiers, vitest_shards: 1 }).sorties).toMatchObject({ autorise: 'true', nb_parts: '1' });
    const r = lireDemande({ cost_authorized: true, scope: 'tests', vitest_files: fichiers, vitest_shards: 3 });
    expect(r.sorties).toMatchObject({ autorise: 'false', nb_parts: '1', parts: '[1]' });
    expect(r.journal).toContain('une seule part');
  });
  it('vitest_files invalide : demande refusée, avec ou sans parts (règle de D-226 inchangée)', () => {
    for (const demande of [{ vitest_files: ['tests/unit/../x.test.ts'] }, { vitest_files: ['x.ts'], vitest_shards: 2 }, { vitest_files: ['tests/unit/a.test.ts;rm'] }]) {
      const r = lireDemande({ cost_authorized: true, scope: 'tests', ...demande });
      expect(r.sorties.autorise, JSON.stringify(demande)).toBe('false');
    }
  });
  it('sans autorisation ou avec une portée inconnue, des parts valides ne lancent rien', () => {
    expect(lireDemande({ scope: 'tests', vitest_shards: 4 }).sorties.autorise).toBe('false');
    expect(lireDemande({ cost_authorized: false, scope: 'tests', vitest_shards: 4 }).sorties.autorise).toBe('false');
    expect(lireDemande({ cost_authorized: true, scope: 'autre', vitest_shards: 4 }).sorties.autorise).toBe('false');
  });
  it('demande mal formée (vitest_files en texte, racine non objet) : la tâche échoue, aucune sortie autorisée', () => {
    for (const demande of ['{"cost_authorized":true,"vitest_files":"tests/unit/a.test.ts"}', '[1]']) {
      const r = lireDemande(demande);
      expect(r.code).not.toBe(0);
      expect(r.sorties.autorise).toBeUndefined();
    }
  });
  it('lancement manuel : une part, révision vérifiée comme avant', () => {
    expect(lireDemande({}, 'workflow_dispatch').sorties).toMatchObject({ autorise: 'true', etendue: 'tests', nb_parts: '1', parts: '[1]' });
  });
});

const PORTE_TESTS = "needs.demande.outputs.autorise == 'true' && (needs.demande.outputs.etendue == 'tests' || needs.demande.outputs.etendue == 'tout')";

describe('tâches : composant OneNote, parts, LibreOffice', () => {
  it('composant-one : Ubuntu, même autorisation que les tests, révision vérifiée, outils du dépôt, artefact d’un jour', () => {
    const bloc = tache('composant-one');
    expect(bloc).toContain('runs-on: ubuntu-latest');
    expect(bloc).toContain(`if: \${{ ${PORTE_TESTS} }}`);
    expect(bloc).toMatch(/timeout-minutes: \d+/);
    expect(bloc).toContain('ref: ${{ github.sha }}');
    expect(bloc).toContain('persist-credentials: false');
    expect(etape('composant-one', 'Build the OneNote')).toContain('run: bash scripts/windows/preparer-composant-one.sh "$ONE_WASM_MANIFEST_SHA256" "$ONE_WASM_MODULE_SHA256"');
    const depot = etape('composant-one', 'Hand the component');
    expect(depot).toContain('path: build/one/win32-x64/');
    expect(depot).toContain('retention-days: 1');
    expect(depot).toContain('if-no-files-found: error');
    const preparation = lire('scripts/windows/preparer-composant-one.sh');
    expect(preparation).toContain('set -euo pipefail');
    // Chaîne hôte installée depuis les archives épinglées, SANS rustup (rustup exécute `rustc --version` pendant
    // `toolchain install`, donc avant tout contrôle du manifeste du canal : constaté le 2026-11-15).
    const ordre = ['node scripts/windows/installer-chaine-rust.mjs --prefix "$prefixe"', '"$rustc" --version', 'node scripts/one/prepare-wasm.mjs --rustc "$rustc"',
      'node scripts/one/build.mjs --target wasm --cargo "$cargo" --rustc "$rustc"', 'node scripts/windows/verifier-composant-one.mjs "$sortie" "$1" "$2"'];
    const positions = ordre.map((texte) => preparation.indexOf(texte));
    expect(positions.every((p) => p >= 0), JSON.stringify(positions)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(preparation).toContain("RUST_VERSION='1.90.0'");
    expect(preparation).toContain('rustc="$prefixe/bin/rustc"');
    expect(preparation).toContain('cargo="$prefixe/bin/cargo"');
    expect(preparation.split('\n').filter((ligne) => !ligne.startsWith('#')).join('\n')).not.toMatch(/\brustup\b/);
    expect(preparation).toContain("trap 'rm -rf \"$prefixe\"' EXIT");
  });

  it('chaîne Rust de l’ouvrier Ubuntu : archives officielles épinglées, rattachées au manifeste du canal épinglé par le dépôt', () => {
    const epingles = JSON.parse(lire('scripts/windows/chaine-rust-linux-x64.json')) as { channelSha256: string; rustc: string; cargo: string;
      archives: Array<{ name: string; url: string; sha256: string; bytes: number }> };
    expect(epingles.channelSha256).toBe((JSON.parse(lire('scripts/one/wasm-toolchain.json')) as { channelSha256: string }).channelSha256);
    expect(epingles.archives.map((a) => a.name)).toEqual(['rustc', 'cargo', 'rust-std']);
    for (const a of epingles.archives) {
      expect(a.url).toBe(`https://static.rust-lang.org/dist/2025-09-18/${a.name}-1.90.0-x86_64-unknown-linux-gnu.tar.gz`);
      expect(a.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(epingles.rustc).toBe('rustc 1.90.0 (1159e78c4 2025-09-14)');
    expect(epingles.cargo).toBe('cargo 1.90.0 (840b83a10 2025-07-30)');
    const installateur = lire('scripts/windows/installer-chaine-rust.mjs');
    // Contrôle de taille et d'empreinte avant l'extraction, extraction avant la première exécution.
    const controle = installateur.indexOf('if (octets.length !== archive.bytes || sha(octets) !== archive.sha256)');
    expect(controle).toBeGreaterThan(0);
    expect(controle).toBeLessThan(installateur.indexOf("spawnSync('tar'"));
    expect(installateur.indexOf("spawnSync('tar'")).toBeLessThan(installateur.indexOf("spawnSync(join(prefixe, 'bin', outil)"));
    expect(installateur).toContain("redirect: 'error'");
  });

  it.skipIf(process.platform !== 'linux' || process.arch !== 'x64')('installer-chaine-rust.mjs : une archive d’une autre empreinte est refusée avant extraction, rien n’est installé (Linux x64)', () => {
    const archives = dossierTemporaire('chaine-rust-archives-');
    writeFileSync(join(archives, 'rustc-1.90.0-x86_64-unknown-linux-gnu.tar.gz'), 'pas une archive');
    const prefixe = join(dossierTemporaire('chaine-rust-prefixe-'), 'rust');
    const r = spawnSync(process.execPath, [join(RACINE, 'scripts/windows/installer-chaine-rust.mjs'), '--prefix', prefixe, '--archives', archives], { encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(1);
    expect(r.stderr).toContain('[chaine-rust] REFUSÉ : rustc-1.90.0-x86_64-unknown-linux-gnu.tar.gz : taille ou SHA-256 différents de l\'épingle');
    expect(readdirSync(prefixe)).toEqual([]);
  });

  it('empreintes du composant OneNote épinglées une seule fois, au niveau du flux', () => {
    expect(FLUX).toMatch(/^ {2}ONE_WASM_MANIFEST_SHA256: [0-9a-f]{64}$/m);
    expect(FLUX).toMatch(/^ {2}ONE_WASM_MODULE_SHA256: [0-9a-f]{64}$/m);
    expect(FLUX.match(/ONE_WASM_MANIFEST_SHA256: [0-9a-f]{64}/g)).toHaveLength(1);
  });

  it('épingle du manifeste OneNote cohérente avec les entrées du dépôt (sources, README, sonde, licences) : un écart se voit sous Linux, avant toute recette payante', () => {
    // Reconstruction du manifest.json que scripts/one/build.mjs --target wasm écrit (mêmes copies, même ordre : parcours en
    // profondeur, noms triés dans chaque dossier ; mêmes rôles). Seuls deux fichiers produits ne sont pas recopiés du
    // dépôt : le module (épinglé par le flux ; taille relevée sur la construction reproductible du 2026-11-15) et
    // sources/build.json (version de rustc, limites rendues par le module : épinglé ici, même construction).
    const epingle = (nom: string) => new RegExp(`^ {2}${nom}: ([0-9a-f]{64})$`, 'm').exec(FLUX)?.[1];
    const produits: Record<string, { bytes: number; sha256: string }> = {
      'project-os-one.wasm': { bytes: 707_915, sha256: epingle('ONE_WASM_MODULE_SHA256')! },
      'sources/build.json': { bytes: 4_785, sha256: 'bb12f3d02814bcfac08b662b7a084e19f8ba75c02535259643ca31355fab8b1c' },
    };
    const contenus = new Map<string, Buffer>();
    const copier = (de: string, vers: string) => {
      const chemin = join(RACINE, de);
      if (statSync(chemin).isDirectory()) for (const nom of readdirSync(chemin)) copier(`${de}/${nom}`, `${vers}/${nom}`);
      else contenus.set(vers, readFileSync(chemin));
    };
    const composantSrc = 'scripts/components/one', outil = 'scripts/one';
    const meta = JSON.parse(lire(`${composantSrc}/manifest-source.json`)) as { engine: unknown; wasmQualifiedTargets: string[] };
    copier(`${composantSrc}/licenses`, 'licenses');
    copier(`${composantSrc}/sources`, 'sources');
    copier(`${composantSrc}/patches`, 'sources/patches');
    copier(`${composantSrc}/manifest-source.json`, 'sources/manifest-source.json');
    copier(`${composantSrc}/README.md`, 'sources/README.md');
    for (const nom of ['Cargo.toml', 'Cargo.lock', 'README.md']) if (existsSync(join(RACINE, outil, nom))) copier(`${outil}/${nom}`, `sources/project-os-one/${nom}`);
    copier(`${outil}/src`, 'sources/project-os-one/src');
    for (const nom of ['Cargo.toml', 'Cargo.lock']) copier(`${outil}/wasm/${nom}`, `sources/project-os-one-wasm/${nom}`);
    copier(`${outil}/wasm/wasm_lib.rs`, 'sources/project-os-one-wasm/src/wasm_lib.rs');
    copier(`${outil}/wasm-toolchain.json`, 'sources/wasm-toolchain.json');
    copier('tests/fixtures/formats/one/probe.one', 'probe.one');
    contenus.set('probe.expected.json', Buffer.from(`${JSON.stringify(JSON.parse(lire('tests/fixtures/formats/one/probe.expected.json')), null, 2)}\n`));
    type Noeud = { [nom: string]: Noeud | null };
    const arbre: Noeud = {};
    for (const chemin of [...contenus.keys(), ...Object.keys(produits)]) {
      const parties = chemin.split('/');
      let noeud = arbre;
      for (const partie of parties.slice(0, -1)) noeud = (noeud[partie] ??= {}) as Noeud;
      noeud[parties.at(-1)!] = null;
    }
    const ordre = (noeud: Noeud, prefixe: string): string[] => Object.keys(noeud).sort().flatMap((nom) => (noeud[nom] === null ? [prefixe + nom] : ordre(noeud[nom]!, `${prefixe}${nom}/`)));
    const role = (p: string) => (p === 'project-os-one.wasm' ? 'binary' : p === 'probe.one' ? 'probe' : p === 'probe.expected.json' ? 'probe-expected'
      : p.startsWith('licenses/') ? 'license' : p.startsWith('sources/patches/') ? 'patch' : 'source');
    const files = ordre(arbre, '').map((path) => {
      const octets = contenus.get(path);
      return { path, ...(octets ? { bytes: octets.length, sha256: sha(octets) } : produits[path]!), role: role(path) };
    });
    const manifeste = { schema: 'project-os-one-component/1', protocol: 'project-os-one/1', engine: meta.engine,
      target: { platform: 'win32', arch: 'x64', triple: 'wasm32-unknown-unknown', qualified: meta.wasmQualifiedTargets.includes('win32-x64') }, files };
    expect(files).toHaveLength(152);
    expect(sha(`${JSON.stringify(manifeste, null, 2)}\n`), 'entrées du composant OneNote modifiées : reconstruire (scripts/windows/preparer-composant-one.sh), puis revoir et mettre à jour ONE_WASM_MANIFEST_SHA256 (et, si le module change, ONE_WASM_MODULE_SHA256 et les deux produits ci-dessus)')
      .toBe(epingle('ONE_WASM_MANIFEST_SHA256'));
  });

  it('tests : une tâche par part (matrice de la demande), contrôles uniques sur la première part, Vitest --shard sous 110 min', () => {
    const bloc = tache('tests');
    expect(bloc).toContain('needs: [demande, composant-one]');
    expect(bloc).toContain(`if: \${{ !cancelled() && ${PORTE_TESTS} }}`);
    expect(bloc).toContain('part: ${{ fromJSON(needs.demande.outputs.parts) }}');
    expect(bloc).toContain('fail-fast: false');
    expect(etape('tests', 'Typecheck')).toContain('if: ${{ matrix.part == 1 }}');
    expect(etape('tests', 'Architecture boundaries')).toContain('if: ${{ always() && matrix.part == 1 }}');
    expect(etape('tests', 'Read-only removals under Electron')).toContain('if: ${{ always() && matrix.part == 1 }}');
    const vitest = etape('tests', 'Unit and integration tests');
    expect(vitest).toMatch(/^ {8}timeout-minutes: 110$/m);
    expect(vitest).toContain('VITEST_PART: ${{ matrix.part }}');
    expect(vitest).toContain('VITEST_PARTS: ${{ needs.demande.outputs.nb_parts }}');
    expect(script(vitest)).toContain('"--shard=$env:VITEST_PART/$env:VITEST_PARTS"');
    expect(script(vitest)).toContain('cmd /c "node node_modules/vitest/vitest.mjs run $shard $files 2>&1"');
    // Une recette ciblée ne se répartit jamais, même si une part était mal transmise.
    expect(script(vitest)).toContain("($files -and $env:VITEST_PARTS -ne '1')");
    expect(etape('tests', 'Preserve bounded logs')).toContain('name: recette-windows-tests-${{ github.sha }}-${{ github.run_id }}-part${{ matrix.part }}');
  });

  it('tests : composant OneNote téléchargé puis vérifié par les empreintes épinglées avant les essais ; retiré s’il est refusé', () => {
    const noms = etapes('tests').map((e) => e.nom);
    const telechargement = noms.findIndex((n) => n.startsWith('Optional OneNote component (WebAssembly'));
    const controle = noms.findIndex((n) => n.startsWith('Optional OneNote component check'));
    const essais = noms.indexOf('Unit and integration tests');
    expect(telechargement).toBeGreaterThanOrEqual(0);
    expect(telechargement < controle && controle < essais).toBe(true);
    const bloc = etape('tests', 'Optional OneNote component (WebAssembly');
    expect(bloc).toContain('uses: actions/download-artifact@d3f86a106a0bac45b974a628896c90dbdf5c8093');
    expect(bloc).toContain('name: composant-one-win32-x64-${{ github.sha }}-${{ github.run_id }}');
    const verification = script(etape('tests', 'Optional OneNote component check'));
    expect(verification).toContain('node scripts/windows/verifier-composant-one.mjs build/one/win32-x64 $env:ONE_WASM_MANIFEST_SHA256 $env:ONE_WASM_MODULE_SHA256');
    expect(verification).toContain("Remove-Item -LiteralPath 'build/one/win32-x64' -Recurse -Force");
    expect(verification.trim().endsWith('exit $code')).toBe(true);
    // Le composant n'entre pas dans l'installateur (W3d) : ni téléchargé par la tâche « installateur », ni par les parcours.
    expect(tache('installateur')).not.toContain('composant-one');
    expect(tache('e2e-sources')).not.toContain('composant-one');
  });

  it('LibreOffice : installé par le script épinglé sur les trois tâches Windows, plafonné ; verdict d’échec sur les parcours', () => {
    for (const id of ['tests', 'e2e-sources', 'installateur']) {
      const bloc = etape(id, 'Optional LibreOffice converter');
      expect(bloc, id).toContain('run: ./scripts/windows/installer-libreoffice.ps1');
      expect(bloc, id).toMatch(/timeout-minutes: 15/);
    }
    expect(etape('tests', 'Optional LibreOffice converter')).toContain('if: ${{ always() }}');
    for (const id of ['e2e-sources', 'installateur']) {
      expect(etape(id, 'Optional LibreOffice converter')).toContain('id: libreoffice');
      expect(etape(id, 'Optional LibreOffice converter')).toContain('continue-on-error: true');
      const verdict = etape(id, 'Optional LibreOffice verdict');
      expect(verdict).toContain("if: ${{ always() && steps.libreoffice.outcome == 'failure' }}");
      expect(script(verdict).trim().endsWith('exit 1')).toBe(true);
    }
  });

  it('parcours : passe principale SANS LibreOffice, installation après elle, seconde passe AVEC lui (exclusions motivées) ; deux journaux bornés', () => {
    // L'application installée ignore PROJECT_OS_CONVERTER (converter.ts) : LibreOffice installé avant la passe principale
    // rendrait rouges, à coup sûr, les parcours « sans LibreOffice » (flux-F1, realisme-R2).
    for (const [id, passe, journal] of [['e2e-sources', 'End-to-end journeys on the sources', 'e2e-sources'], ['installateur', 'End-to-end journeys on the installed application', 'e2e-installee']] as const) {
      const noms = etapes(id).map((e) => e.nom);
      const principale = noms.indexOf(passe);
      const installation = noms.findIndex((n) => n.startsWith('Optional LibreOffice converter'));
      const seconde = noms.findIndex((n) => n.startsWith('End-to-end journeys with LibreOffice'));
      expect(principale, id).toBeGreaterThanOrEqual(0);
      expect(principale < installation && installation < seconde, `${id} : ${noms.join(' | ')}`).toBe(true);
      expect(etape(id, passe)).toContain('id: parcours');
      expect(etape(id, 'Optional LibreOffice converter')).toContain("if: ${{ !cancelled() && (steps.parcours.outcome == 'success' || steps.parcours.outcome == 'failure') }}");
      const bloc = etape(id, 'End-to-end journeys with LibreOffice');
      expect(bloc).toContain("if: ${{ !cancelled() && steps.libreoffice.outcome == 'success' }}");
      expect(bloc).toMatch(/^ {8}timeout-minutes: 30$/m);
      expect(script(bloc)).toContain(`$log = Join-Path $env:RUNNER_TEMP '${journal}-libreoffice.log'`);
      expect(script(bloc)).toContain('cmd /c "node scripts/windows/parcours-libreoffice.mjs --global-timeout=1500000 2>&1" | Tee-Object -FilePath $log');
      expect(script(bloc).trim().endsWith('exit $code')).toBe(true);
      expect(script(etape(id, 'Failed journeys'))).toContain(`foreach ($nom in @('${journal}.log', '${journal}-libreoffice.log'))`);
      expect(etape(id, 'Preserve bounded logs')).toContain(`\${{ runner.temp }}/${journal}-libreoffice.log`);
      // Arrêt propre de Playwright (--global-timeout) au moins 5 min avant le plafond de l'étape.
      const arret = Number(/--global-timeout=(\d+)/.exec(script(bloc))?.[1]);
      const plafond = Number(/^ {8}timeout-minutes: (\d+)$/m.exec(bloc)?.[1]);
      expect(arret).toBeGreaterThan(0);
      expect(arret + 5 * 60_000).toBeLessThanOrEqual(plafond * 60_000);
    }
    // Plafonds des tâches : 180 et 210 min avant D-227, + 15 (LibreOffice) + 30 (seconde passe).
    expect(tache('e2e-sources')).toMatch(/^ {4}timeout-minutes: 225$/m);
    expect(tache('installateur')).toMatch(/^ {4}timeout-minutes: 255$/m);
    // La seconde passe de l'installateur tourne avant la désinstallation.
    const noms = etapes('installateur').map((e) => e.nom);
    expect(noms.findIndex((n) => n.startsWith('End-to-end journeys with LibreOffice'))).toBeLessThan(noms.indexOf('Silent uninstall and traces left behind'));
  });

  it('seconde passe : chaque exclusion existe exactement une fois comme titre de parcours, dans un fichier retenu ; motif écrit', () => {
    const fichiers = fichiersLibreOffice(RACINE);
    expect(fichiers).toEqual(expect.arrayContaining(['a2-documents-premier-projet.spec.ts', 'b1-visionneuse.spec.ts', 'meetings-slides.spec.ts']));
    const textes = fichiers.map((f) => lire(`tests/e2e/${f}`));
    expect(EXCLUS).toHaveLength(4);
    for (const { titre, motif } of EXCLUS) {
      const occurrences = textes.reduce((n, texte) => n + texte.split(`test('${titre}',`).length - 1, 0);
      expect(occurrences, titre).toBe(1);
      expect(motif.length).toBeGreaterThan(40);
    }
  });

  it('seconde passe : plan fermé (exclusion introuvable ou en double, emplacement inattendu, erreur de chargement, rien à jouer = refus)', () => {
    const spec = (title: string, file: string, line: number) => ({ title, file, line });
    const liste = (specs: Array<{ title: string; file: string; line: number }>, errors: unknown[] = []) => ({ suites: [{ specs: [], suites: [{ specs }] }], errors });
    const exclus = [{ titre: 'sans LibreOffice : a', motif: 'motif a' }];
    const bon = planParcours(liste([spec('sans LibreOffice : a', 'a.spec.ts', 10), spec('avec LibreOffice', 'a.spec.ts', 20), spec('autre', 'sous\\b.spec.ts', 5)]), exclus);
    expect(bon).toEqual({ jouer: ['a.spec.ts:20', 'sous/b.spec.ts:5'], exclus: [{ location: 'a.spec.ts:10', titre: 'sans LibreOffice : a', motif: 'motif a' }], manquants: [], anomalies: [] });
    expect(planParcours(liste([spec('avec LibreOffice', 'a.spec.ts', 20)]), exclus).manquants).toHaveLength(1);
    expect(planParcours(liste([spec('sans LibreOffice : a', 'a.spec.ts', 10), spec('sans LibreOffice : a', 'b.spec.ts', 3), spec('x', 'a.spec.ts', 1)]), exclus).manquants).toHaveLength(1);
    expect(planParcours(liste([spec('sans LibreOffice : a', 'a.spec.ts', 10), spec('x', 'a b&c.spec.ts', 1)]), exclus).anomalies).toEqual(['emplacement inattendu : a b&c.spec.ts:1', 'aucun parcours à jouer']);
    expect(planParcours(liste([spec('sans LibreOffice : a', 'a.spec.ts', 10), spec('x', 'a.spec.ts', 1)], [{ message: 'SyntaxError\nstack' }]), exclus).anomalies).toEqual(['erreur de chargement : SyntaxError']);
  });

  it('seconde passe : plan réel de ce dépôt (liste de Playwright, rien n’est lancé) : 4 exclus avec motif, le reste à jouer', () => {
    const r = spawnSync(process.execPath, [join(RACINE, 'scripts/windows/parcours-libreoffice.mjs'), '--plan'], { cwd: RACINE, encoding: 'utf8', timeout: 120_000 });
    expect(r.status, `${r.stdout}${r.stderr}`).toBe(0);
    expect(r.stdout.match(/^\[parcours-libreoffice\] exclu /gm)).toHaveLength(4);
    expect(r.stdout).toMatch(/^\[parcours-libreoffice\] plan : \d+ parcours à jouer, 4 exclus avec motif$/m);
    expect(r.stdout).toContain('[parcours-libreoffice] à jouer avec LibreOffice : b1-visionneuse.spec.ts:');
    expect(spawnSync(process.execPath, [join(RACINE, 'scripts/windows/parcours-libreoffice.mjs'), '--global-timeout=10;x'], { cwd: RACINE, encoding: 'utf8' }).status).toBe(2);
  }, 120_000);
});

describe('protections conservées (D-225, D-226)', () => {
  it('chaque tâche autre que « demande » ne tourne que si la demande est autorisée', () => {
    for (const id of ['composant-one', 'tests', 'e2e-sources', 'installateur']) expect(tache(id), id).toMatch(/^ {4}if: \$\{\{ (!cancelled\(\) && )?needs\.demande\.outputs\.autorise == 'true' && /m);
    expect(FLUX).toContain('autorise=$(jq -r \'.cost_authorized // false\' .github/recette-windows.demande.json)');
    expect(FLUX).toContain('[ "$IN_SHA" = "$REF_SHA" ] || autorise=false');
  });
  it('actions épinglées par empreinte, révision vérifiée, aucun identifiant persisté, permissions en lecture, aucun secret', () => {
    const usages = [...FLUX.matchAll(/uses: (\S+)/g)].map((m) => m[1]!);
    expect(usages.length).toBeGreaterThan(0);
    for (const usage of usages) expect(usage, usage).toMatch(/^actions\/(checkout|setup-node|upload-artifact|download-artifact)@[0-9a-f]{40}$/);
    const checkouts = blocsApres('uses: actions/checkout@');
    expect(checkouts).toHaveLength(5);
    for (const bloc of checkouts) expect(bloc).toContain('persist-credentials: false');
    expect(FLUX.match(/ref: \$\{\{ github\.sha \}\}/g)).toHaveLength(4);
    expect(FLUX).toMatch(/^permissions:\n {2}contents: read$/m);
    expect(FLUX).not.toMatch(/secrets\.|id-token|contents:\s*write|persist-credentials: true/);
  });
  it('artefacts : journaux bornés et composant OneNote seulement, jamais un installateur ; conservation courte', () => {
    const depots = blocsApres('uses: actions/upload-artifact@');
    expect(depots).toHaveLength(4);
    for (const bloc of depots) {
      // Jamais un installateur : ni Project OS (release, .exe, Setup), ni LibreOffice (.msi, LibreOffice_…, son dossier).
      expect(bloc).not.toMatch(/release|\.exe|\.msi|Setup|LibreOffice_|project-os-libreoffice|Program Files/i);
      const jours = Number(/retention-days: (\d+)/.exec(bloc)?.[1]);
      expect(jours).toBeGreaterThanOrEqual(1);
      expect(jours).toBeLessThanOrEqual(3);
      expect(bloc).toContain('include-hidden-files: false');
    }
  });
});

describe('installer-libreoffice.ps1 : forme gardée (script non exécuté ici, faute de PowerShell et d’accès à documentfoundation.org)', () => {
  const ps = lire('scripts/windows/installer-libreoffice.ps1').replace(/^﻿/, '');
  const position = (texte: string) => { const p = ps.indexOf(texte); if (p < 0) throw new Error(`absent : ${texte}`); return p; };
  it('installateur officiel, version épinglée, adresse permanente de l’archive de The Document Foundation', () => {
    expect(ps).toMatch(/\[string\]\$Version = '\d+\.\d+\.\d+\.\d+'/);
    expect(ps).toContain('$nom = "LibreOffice_$($Version)_Win_x86-64.msi"');
    expect(ps).toContain('$url = "https://downloadarchive.documentfoundation.org/libreoffice/old/$Version/win/x86_64/$nom"');
  });
  it('signature Authenticode Valid au nom de The Document Foundation et SHA-256 au journal, avant toute installation', () => {
    const signature = position('Assert-SignatureTdf $msi');
    expect(position('Get-FileHash -LiteralPath $msi -Algorithm SHA256')).toBeLessThan(signature);
    expect(signature).toBeLessThan(position("System32\\msiexec.exe"));
    expect(ps).toContain('$signature.Status -ne [System.Management.Automation.SignatureStatus]::Valid');
    expect(ps).toContain("$signataire = 'The Document Foundation'");
    expect(ps).toContain('$cn -cne $signataire -or $organisations.Count -ne 1 -or $organisations[0] -cne $signataire');
    expect(ps).toContain("$ErrorActionPreference = 'Stop'");
    expect(ps).not.toMatch(/Invoke-Expression|\biex\b|-SkipCertificateCheck|AllowInsecureRedirect|Set-AuthenticodeSignature/);
  });
  it('soffice.exe contrôlé là où le produit le cherche sous Windows (converter.ts), puis ajouté au PATH des étapes suivantes', () => {
    expect(lire('src/backend/modules/documents/converter.ts')).toContain("join(r, 'LibreOffice', 'program', 'soffice.exe')");
    expect(ps).toContain("$soffice = Join-Path $env:ProgramFiles 'LibreOffice\\program\\soffice.exe'");
    expect(position('Assert-SignatureTdf $soffice')).toBeGreaterThan(position("System32\\msiexec.exe"));
    expect(ps).toContain('$programme | Out-File -FilePath $env:GITHUB_PATH -Append -Encoding utf8');
    expect(ps).toContain('installé ici sur une machine de test jetable');
    expect(ps).toContain('il n\'est ni redistribué, ni déposé en artefact, ni embarqué dans Project OS');
  });
  it('version et éditeur lus dans la base de l’MSI (lecture seule) et exigés AVANT msiexec ; après installation, soffice.com et sa version exigés', () => {
    const proprietes = position('Assert-ProprietesMsi $msi');
    expect(proprietes).toBeGreaterThan(position('Assert-SignatureTdf $msi'));
    expect(proprietes).toBeLessThan(position("System32\\msiexec.exe"));
    expect(ps).toContain("InvokeMember('OpenDatabase', 'InvokeMethod', $null, $installer, @($chemin, 0))");
    expect(ps).toContain("$proprietes['Manufacturer'] -cne $signataire");
    expect(ps).toContain("$proprietes['ProductVersion'] -cne $Version -and $proprietes['ProductVersion'] -cne $versionCourte");
    // Après l'installation : plus aucun repli silencieux (soffice.com absent ou sortie vide = refus).
    expect(position("throw \"SOFFICE_COM_MISSING")).toBeGreaterThan(position("System32\\msiexec.exe"));
    expect(position("throw \"SOFFICE_VERSION_UNREAD")).toBeLessThan(position('$programme | Out-File -FilePath $env:GITHUB_PATH'));
    expect(ps).not.toContain('version non lue');
  });
  it('certificat du signataire : émetteur et empreinte écrits au journal ; empreinte exigée quand elle est épinglée (-EmpreinteCertificat)', () => {
    expect(ps).toMatch(/\[ValidatePattern\('\^\(\[0-9a-fA-F\]\{40\}\)\?\$'\)\]\[string\]\$EmpreinteCertificat = ''/);
    expect(ps).toContain('$certificat.Issuer');
    expect(ps).toContain('if ($Epingle -and $EmpreinteCertificat -and $certificat.Thumbprint -cne $EmpreinteCertificat.ToUpperInvariant())');
    // L'épingle du certificat vaut pour l'MSI téléchargé (avant msiexec).
    expect(position('Assert-SignatureTdf $msi -Epingle')).toBeLessThan(position("System32\\msiexec.exe"));
  });
});

describe('verifierComposantOne : contrôle du composant transmis (exécuté sur un composant fabriqué)', () => {
  function composant(cible = { platform: 'win32', arch: 'x64', triple: 'wasm32-unknown-unknown', qualified: true }) {
    const dossier = dossierTemporaire('composant-one-');
    mkdirSync(join(dossier, 'licenses'));
    const fichiers: Record<string, string> = { 'project-os-one.wasm': 'module', 'probe.one': 'sonde', 'probe.expected.json': '{}', 'licenses/MPL-2.0.txt': 'licence' };
    const roles: Record<string, string> = { 'project-os-one.wasm': 'binary', 'probe.one': 'probe', 'probe.expected.json': 'probe-expected', 'licenses/MPL-2.0.txt': 'license' };
    for (const [chemin, contenu] of Object.entries(fichiers)) writeFileSync(join(dossier, chemin), contenu);
    const manifeste = { schema: 'project-os-one-component/1', protocol: 'project-os-one/1', target: cible,
      files: Object.entries(fichiers).map(([path, contenu]) => ({ path, bytes: Buffer.byteLength(contenu), sha256: sha(contenu), role: roles[path] })) };
    writeFileSync(join(dossier, 'manifest.json'), `${JSON.stringify(manifeste, null, 2)}\n`);
    return { dossier, manifeste: sha(readFileSync(join(dossier, 'manifest.json'))), module: sha('module') };
  }
  it('accepte le composant dont le manifeste et le module ont les empreintes attendues', () => {
    const c = composant();
    expect(verifierComposantOne(c.dossier, c.manifeste, c.module)).toEqual({ manifestSha256: c.manifeste, wasmSha256: c.module, files: 4 });
  });
  it('refuse une autre empreinte attendue, un fichier altéré, en trop ou manquant, une autre cible', () => {
    const c = composant();
    expect(() => verifierComposantOne(c.dossier, 'a'.repeat(64), c.module)).toThrow(/manifest\.json : empreinte/);
    expect(() => verifierComposantOne(c.dossier, c.manifeste, 'b'.repeat(64))).toThrow(/project-os-one\.wasm : empreinte/);
    expect(() => verifierComposantOne(c.dossier, 'court', c.module)).toThrow(/empreinte attendue invalide/);
    const altere = composant();
    writeFileSync(join(altere.dossier, 'probe.one'), 'sondE');
    expect(() => verifierComposantOne(altere.dossier, altere.manifeste, altere.module)).toThrow(/taille ou empreinte différente : probe\.one/);
    const enTrop = composant();
    writeFileSync(join(enTrop.dossier, 'licenses/ajout.txt'), 'x');
    expect(() => verifierComposantOne(enTrop.dossier, enTrop.manifeste, enTrop.module)).toThrow(/inventaire différent du manifeste/);
    const manquant = composant();
    rmSync(join(manquant.dossier, 'licenses/MPL-2.0.txt'));
    expect(() => verifierComposantOne(manquant.dossier, manquant.manifeste, manquant.module)).toThrow(/inventaire différent du manifeste/);
    const linux = composant({ platform: 'linux', arch: 'x64', triple: 'x86_64-unknown-linux-gnu', qualified: true });
    expect(() => verifierComposantOne(linux.dossier, linux.manifeste, linux.module)).toThrow(/cible inattendus/);
  });
  it('ligne de commande : refus et code 1, qu’elle soit lancée par son chemin réel ou par un chemin qui passe par un lien (jamais un code 0 muet)', () => {
    // Jonction sous Windows (sans privilège), lien symbolique ailleurs : le dossier de travail d'un ouvrier peut en être une.
    const lien = join(dossierTemporaire('composant-one-lien-'), 'depot');
    symlinkSync(RACINE, lien, 'junction');
    for (const racine of [RACINE, lien]) {
      const r = spawnSync(process.execPath, [join(racine, 'scripts/windows/verifier-composant-one.mjs'), join(racine, 'composant-absent'), 'a'.repeat(64), 'b'.repeat(64)], { encoding: 'utf8' });
      expect(r.status, `${racine} : ${r.stdout}${r.stderr}`).toBe(1);
      expect(r.stderr).toContain('[composant-one] REFUSÉ : composant absent ou incomplet');
    }
  });
  it.skipIf(process.platform === 'win32')('refuse un lien symbolique dans le composant (création de lien réservée sous Windows : non éprouvé là)', () => {
    const c = composant();
    symlinkSync(join(c.dossier, 'probe.one'), join(c.dossier, 'licenses/lien'));
    expect(() => verifierComposantOne(c.dossier, c.manifeste, c.module)).toThrow(/lien refusé/);
  });
});
