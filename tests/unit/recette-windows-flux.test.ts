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
 *     emplacement du produit, version exigée, lignes exactes du contrôle de version : aucun repli).
 * D-228 : composants exigés après leur préparation (PROJECT_OS_REQUIRE_LIBREOFFICE, PROJECT_OS_REQUIRE_ONE_WASM écrits dans
 * GITHUB_ENV), refus écrits de la demande (portée inconnue, cost_authorized non booléen), contrôle du rapport JSON de la
 * seconde passe (`controlerRapport`, exécuté sur des rapports fabriqués ; passe réelle jouée à part, sous Linux).
 * Revue de D-228 : portée comparée exactement et fichiers Vitest ancrés par \A…\z (un retour à la ligne final n'est plus
 * admis) ; aucune étape tolérée en échec sur la tâche « tests » ; parcours à branche joués avec l'annotation « libreoffice »
 * (A_BRANCHE) ; témoins de la suite Vitest relus dans son rapport JSON (`controlerTemoinsVitest`) : un composant exigé mais
 * non éprouvé par la part la fait échouer.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import { verifierComposantOne } from '../../scripts/windows/composant-one.mjs';
import { A_BRANCHE, ANNOTATION_LIBREOFFICE, AUTO_IGNORES, controlerRapport, controlerTemoinsVitest, EXCLUS, fichiersLibreOffice, planParcours, TEMOINS_VITEST, temoinsVitestEnLigne } from '../../scripts/windows/parcours-libreoffice-plan.mjs';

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
  function lireDemande(demande: unknown, evenement = 'push', parts?: string, cibles = '', parcours: { parts?: string; fichiers?: string; etendue?: string } = {}): { code: number | null; sorties: Record<string, string>; lignes: string[]; journal: string } {
    const dossier = dossierTemporaire('recette-demande-');
    mkdirSync(join(dossier, '.github'));
    writeFileSync(join(dossier, '.github/recette-windows.demande.json'), typeof demande === 'string' ? demande : JSON.stringify(demande));
    writeFileSync(join(dossier, 'lire.sh'), lecture);
    const sortie = join(dossier, 'sortie');
    writeFileSync(sortie, '');
    const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', join(dossier, 'lire.sh')], {
      cwd: dossier, encoding: 'utf8',
      env: { PATH: process.env.PATH ?? '', EVENT: evenement, IN_AUTH: 'true', IN_SCOPE: parcours.etendue ?? 'tests', IN_SHA: 'a'.repeat(40), REF_SHA: 'a'.repeat(40), GITHUB_OUTPUT: sortie, IN_FILES: cibles, ...(parts !== undefined ? { IN_PARTS: parts } : {}), IN_E2E_FILES: parcours.fichiers ?? '', ...(parcours.parts !== undefined ? { IN_E2E_PARTS: parcours.parts } : {}) },
    });
    const lignes = readFileSync(sortie, 'utf8').split('\n').filter(Boolean);
    const sorties = Object.fromEntries(lignes.map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
    return { code: r.status, sorties, lignes, journal: `${r.stdout}${r.stderr}` };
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
  const temoins = [...new Set(TEMOINS_VITEST.flatMap((t) => t.fichiers))];
  it('recette ciblée : vitest_files impose une seule part ; vitest_shards > 1 avec elle refuse la demande', () => {
    expect(lireDemande({ cost_authorized: true, scope: 'tests', vitest_files: fichiers }).sorties).toMatchObject({ autorise: 'true', nb_parts: '1', vitest_files: [...fichiers, ...temoins.filter((t) => !fichiers.includes(t))].join(' ') });
    expect(lireDemande({ cost_authorized: true, scope: 'tests', vitest_files: fichiers, vitest_shards: 1 }).sorties).toMatchObject({ autorise: 'true', nb_parts: '1' });
    const r = lireDemande({ cost_authorized: true, scope: 'tests', vitest_files: fichiers, vitest_shards: 3 });
    expect(r.sorties).toMatchObject({ autorise: 'false', nb_parts: '1', parts: '[1]' });
    expect(r.journal).toContain('une seule part');
  });
  it('recette ciblée : les fichiers témoins des composants (TEMOINS_VITEST) sont ajoutés une fois chacun après la liste demandée ; recette complète ou liste refusée : rien d’ajouté (contre-vérification de D-228 : jamais une part payée puis rouge par construction)', () => {
    const cibles = ['tests/unit/f1a-lecture-lien-windows.test.ts', 'tests/unit/f2-liste-lien-windows.test.ts'];
    const r = lireDemande({ cost_authorized: true, scope: 'tests', vitest_files: cibles });
    expect(r.code, r.journal).toBe(0);
    expect(r.sorties.vitest_files!.split(' ')).toEqual([...cibles, ...temoins]);
    expect(r.journal).toContain(`témoins des composants ajoutés à la recette ciblée : ${temoins.join(' ')}`);
    const avec = lireDemande({ cost_authorized: true, scope: 'tests', vitest_files: [temoins[1]!, ...cibles] });
    expect(avec.sorties.vitest_files!.split(' ')).toEqual([temoins[1], ...cibles, ...temoins.filter((t) => t !== temoins[1])]);
    const tous = lireDemande({ cost_authorized: true, scope: 'tests', vitest_files: temoins });
    expect(tous.sorties.vitest_files).toBe(temoins.join(' '));
    expect(tous.journal).not.toContain('témoins des composants ajoutés');
    expect(lireDemande({ cost_authorized: true, scope: 'tests' }).sorties.vitest_files).toBe('');
    expect(lireDemande({ cost_authorized: true, scope: 'tests', vitest_files: [...cibles, 'tests/unit/x.test.ts\n'] }).sorties).toMatchObject({ autorise: 'false', vitest_files: '' });
  });
  it('vitest_files : les essais d’écran (tests/unit-web/) et d’équipe (tests/equipe/) sont admis dans une recette ciblée ; un autre dossier reste refusé', () => {
    const r = lireDemande({ cost_authorized: true, scope: 'tests', vitest_files: ['tests/unit-web/bao-6-graphiques.test.ts'] });
    expect(r.sorties.autorise, r.journal).toBe('true');
    expect(r.sorties.vitest_files!.split(' ')[0]).toBe('tests/unit-web/bao-6-graphiques.test.ts');
    expect(lireDemande({ cost_authorized: true, scope: 'tests', vitest_files: ['tests/equipe/parcours.test.ts'] }).sorties).toMatchObject({ autorise: 'true' });
    expect(lireDemande({ cost_authorized: true, scope: 'tests', vitest_files: ['tests/e2e/a.test.ts'] }).sorties.autorise).toBe('false');
  });
  it('vitest_files invalide : demande refusée, avec ou sans parts (règle de D-226 inchangée)', () => {
    for (const demande of [{ vitest_files: ['tests/unit/../x.test.ts'] }, { vitest_files: ['x.ts'], vitest_shards: 2 }, { vitest_files: ['tests/unit/a.test.ts;rm'] }]) {
      const r = lireDemande({ cost_authorized: true, scope: 'tests', ...demande });
      expect(r.sorties.autorise, JSON.stringify(demande)).toBe('false');
    }
  });
  it('vitest_files : une entrée terminée par un retour à la ligne est hors du motif (ancrage exact \\A…\\z, jamais « $ » qui l’admet) : demande refusée, aucune ligne injectée dans les sorties (D-228)', () => {
    for (const liste of [['tests/unit/a.test.ts\n'], ['tests/unit/a.test.ts\n', 'tests/unit/b.test.ts'], ['tests/unit/a.test.ts\nautorise=true']]) {
      const r = lireDemande({ cost_authorized: true, scope: 'tests', vitest_files: liste });
      expect(r.code, r.journal).toBe(0);
      expect(r.sorties, JSON.stringify(liste)).toMatchObject({ autorise: 'false', vitest_files: '' });
      expect(r.journal).toContain('entrée(s) de vitest_files hors du motif');
      // Chaque ligne écrite dans GITHUB_OUTPUT est une clé connue suivie de « = » : rien de la demande n'y ouvre une ligne.
      expect(r.lignes, JSON.stringify(liste)).toHaveLength(9);
      for (const ligne of r.lignes) expect(ligne).toMatch(/^(autorise|etendue|vitest_files|nb_parts|parts|e2e_files|e2e_nb_parts|e2e_parts|installateur_parts)=/);
    }
    // Contrôle : les mêmes fichiers bien écrits restent acceptés (témoins des composants ajoutés après eux).
    expect(lireDemande({ cost_authorized: true, scope: 'tests', vitest_files: ['tests/unit/a.test.ts', 'tests/unit/b.test.ts'] }).sorties).toMatchObject({ autorise: 'true', vitest_files: ['tests/unit/a.test.ts', 'tests/unit/b.test.ts', ...temoins].join(' ') });
  });
  it('sans autorisation ou avec une portée inconnue, des parts valides ne lancent rien', () => {
    expect(lireDemande({ scope: 'tests', vitest_shards: 4 }).sorties.autorise).toBe('false');
    expect(lireDemande({ cost_authorized: false, scope: 'tests', vitest_shards: 4 }).sorties.autorise).toBe('false');
    expect(lireDemande({ cost_authorized: true, scope: 'autre', vitest_shards: 4 }).sorties.autorise).toBe('false');
  });
  it.each([['texte « true »', 'true'], ['nombre 1', 1], ['null', null], ['tableau', [true]], ['objet', { oui: true }]] as const)('cost_authorized non booléen (%s) : demande refusée, et le journal le dit (D-228)', (_nom, valeur) => {
    const r = lireDemande({ cost_authorized: valeur, scope: 'tests' });
    expect(r.code, r.journal).toBe(0);
    expect(r.sorties).toMatchObject({ autorise: 'false', etendue: 'tests' });
    expect(r.journal).toContain('demande refusée : cost_authorized doit être un booléen (true ou false), reçu ');
  });
  it.each([['autre', 'autre'], ['majuscules', 'TESTS'], ['nombre', 4], ['null', null], ['tableau', ['tests']], ['retour à la ligne', 'tests\nautorise=true'], ['retour à la ligne final (tests)', 'tests\n'], ['retour à la ligne final (tout)', 'tout\n'], ['retour chariot final', 'installateur\r'], ['vide', '']] as const)('portée inconnue (%s) : demande refusée, le journal le dit, la valeur n’est jamais recopiée dans les sorties (D-228)', (_nom, valeur) => {
    const r = lireDemande({ cost_authorized: true, scope: valeur });
    expect(r.code, r.journal).toBe(0);
    expect(r.sorties).toMatchObject({ autorise: 'false', etendue: 'inconnue' });
    expect(r.journal).toContain('demande refusée : portée (scope) inconnue, reçu ');
    expect(r.journal).toContain('attendu tests, e2e-sources, installateur ou tout');
  });
  it('sans autorisation (cost_authorized absent ou false) : non lancée, sans refus écrit (choix légitime, pas une erreur)', () => {
    for (const demande of [{ scope: 'tout' }, { cost_authorized: false, scope: 'tout' }]) {
      const r = lireDemande(demande);
      expect(r.sorties).toMatchObject({ autorise: 'false', etendue: 'tout' });
      expect(r.journal).not.toContain('demande refusée');
    }
  });
  it('les quatre portées connues restent acceptées telles quelles', () => {
    for (const scope of ['tests', 'e2e-sources', 'installateur', 'tout']) {
      const r = lireDemande({ cost_authorized: true, scope });
      expect(r.sorties, scope).toMatchObject({ autorise: 'true', etendue: scope });
      expect(r.journal).not.toContain('demande refusée');
    }
  });
  it('demande mal formée (vitest_files en texte, racine non objet) : la tâche échoue, aucune sortie autorisée', () => {
    for (const demande of ['{"cost_authorized":true,"vitest_files":"tests/unit/a.test.ts"}', '[1]']) {
      const r = lireDemande(demande);
      expect(r.code).not.toBe(0);
      expect(r.sorties.autorise).toBeUndefined();
    }
  });
  it('lancement manuel (D-451) : 6 parts par défaut, nombre choisi de 1 à 8, toute autre valeur refusée', () => {
    expect(lireDemande({}, 'workflow_dispatch').sorties).toMatchObject({ autorise: 'true', etendue: 'tests', nb_parts: '6', parts: '[1,2,3,4,5,6]' });
    expect(lireDemande({}, 'workflow_dispatch', '1').sorties).toMatchObject({ autorise: 'true', nb_parts: '1', parts: '[1]' });
    expect(lireDemande({}, 'workflow_dispatch', '8').sorties).toMatchObject({ autorise: 'true', nb_parts: '8' });
    for (const mauvais of ['0', '9', '4.0', '1;x']) {
      const r = lireDemande({}, 'workflow_dispatch', mauvais);
      expect(r.sorties.autorise).toBe('false');
      expect(r.journal).toContain('demande refusée : vitest_shards');
    }
  });
  it('lancement manuel ciblé : une seule part, mêmes témoins et mêmes refus que par la demande versionnée', () => {
    const attendu = lireDemande({ cost_authorized: true, scope: 'tests', vitest_files: fichiers }).sorties;
    expect(lireDemande({}, 'workflow_dispatch', '6', ` ${fichiers.join('  ')} `, { parts: '1' }).sorties).toEqual({ ...attendu, installateur_parts: '[1,"equipe","mise-a-jour","installation"]' });
    for (const mauvais of ['tests/e2e/a.test.ts', `${fichiers[0]!}\nautorise=true`, `${fichiers[0]!} tests/unit/a.test.ts;rm`]) {
      const r = lireDemande({}, 'workflow_dispatch', '6', mauvais);
      expect(r.sorties).toMatchObject({ autorise: 'false', vitest_files: '' });
      expect(r.journal).toContain('hors du motif');
    }
  });
  it('parcours d’écran : une part par la demande versionnée, 4 au lancement manuel, nombre choisi de 1 à 8, toute autre valeur refusée', () => {
    expect(lireDemande({ cost_authorized: true, scope: 'tout' }).sorties).toMatchObject({ autorise: 'true', e2e_nb_parts: '1', e2e_parts: '[1]', e2e_files: '' });
    expect(lireDemande({}, 'workflow_dispatch').sorties).toMatchObject({ autorise: 'true', e2e_nb_parts: '4', e2e_parts: '[1,2,3,4]', e2e_files: '' });
    expect(lireDemande({}, 'workflow_dispatch', undefined, '', { parts: '8' }).sorties).toMatchObject({ autorise: 'true', e2e_nb_parts: '8' });
    for (const mauvais of ['0', '9', '4.0', '1;x']) {
      const r = lireDemande({}, 'workflow_dispatch', undefined, '', { parts: mauvais });
      expect(r.sorties).toMatchObject({ autorise: 'false', e2e_nb_parts: '1' });
      expect(r.journal).toContain('demande refusée : e2e_parts');
    }
  });
  it('recettes de l’équipe, de la mise à jour et de l’installation : une machine de plus chacune au lancement manuel de l’installateur, ou l’une seule ; jamais avec des parcours nommés ni une autre portée', () => {
    expect(lireDemande({ cost_authorized: true, scope: 'installateur' }).sorties.installateur_parts).toBe('[1]');
    expect(lireDemande({}, 'workflow_dispatch', undefined, '', { etendue: 'installateur', parts: '3' }).sorties).toMatchObject({ autorise: 'true', e2e_parts: '[1,2,3]', installateur_parts: '[1,2,3,"equipe","mise-a-jour","installation"]' });
    expect(lireDemande({}, 'workflow_dispatch', undefined, '', { etendue: 'installateur', fichiers: 'tests/e2e/a.spec.ts' }).sorties).toMatchObject({ autorise: 'true', installateur_parts: '[1]' });
    for (const parts of ['equipe', 'mise-a-jour', 'installation']) {
      expect(lireDemande({}, 'workflow_dispatch', undefined, '', { etendue: 'installateur', parts }).sorties).toMatchObject({ autorise: 'true', installateur_parts: `["${parts}"]` });
      for (const refuse of [{ etendue: 'e2e-sources', parts }, { etendue: 'tout', parts }, { etendue: 'installateur', parts, fichiers: 'tests/e2e/a.spec.ts' }]) {
        const r = lireDemande({}, 'workflow_dispatch', undefined, '', refuse);
        expect(r.sorties.autorise, JSON.stringify(refuse)).toBe('false');
        expect(r.journal).toContain('demande refusée : les recettes de l\'équipe, de la mise à jour et de l\'installation');
      }
    }
  });
  it('parcours d’écran nommés : une seule part ; un nom hors du motif refuse toute la demande sans être recopié', () => {
    const r = lireDemande({}, 'workflow_dispatch', undefined, '', { parts: '6', fichiers: ' tests/e2e/a1-x.spec.ts  tests/e2e/b.spec.ts ' });
    expect(r.sorties).toMatchObject({ autorise: 'true', e2e_nb_parts: '1', e2e_parts: '[1]', e2e_files: 'tests/e2e/a1-x.spec.ts tests/e2e/b.spec.ts' });
    for (const mauvais of ['tests/unit/a.test.ts', 'tests/e2e/a.spec.ts\nautorise=true', 'tests/e2e/a.spec.ts --update-snapshots', 'tests/e2e/a.spec.ts&dir', 'tests/e2e/../a.spec.ts']) {
      const refus = lireDemande({}, 'workflow_dispatch', undefined, '', { fichiers: mauvais });
      expect(refus.sorties, mauvais).toMatchObject({ autorise: 'false', e2e_files: '' });
      expect(refus.journal).toContain('hors du motif tests/e2e/<nom>.spec.ts');
      expect(refus.lignes.filter((l) => l.startsWith('autorise='))).toEqual(['autorise=false']);
    }
  });
});

const PORTE_TESTS = "needs.demande.outputs.autorise == 'true' && (needs.demande.outputs.etendue == 'tests' || needs.demande.outputs.etendue == 'tout')";
// Recette du 2026-12-16 : le composant OneNote sert aussi l'installateur, qui le livre depuis D-341.
const PORTE_COMPOSANT_ONE = "needs.demande.outputs.autorise == 'true' && needs.demande.outputs.etendue != 'e2e-sources'";

describe('tâches : composant OneNote, parts, LibreOffice', () => {
  it('composant-one : Ubuntu, même autorisation que les tests, révision vérifiée, outils du dépôt, cache propre au lancement', () => {
    const bloc = tache('composant-one');
    expect(bloc).toContain('runs-on: ubuntu-24.04');
    expect(bloc).toContain(`if: \${{ ${PORTE_COMPOSANT_ONE} }}`);
    expect(bloc).toMatch(/timeout-minutes: \d+/);
    expect(bloc).toContain('ref: ${{ github.sha }}');
    expect(bloc).toContain('persist-credentials: false');
    expect(etape('composant-one', 'Build the OneNote')).toContain('run: bash scripts/windows/preparer-composant-one.sh "$ONE_WASM_MANIFEST_SHA256" "$ONE_WASM_MODULE_SHA256"');
    const depot = etape('composant-one', 'Hand the component');
    expect(depot).toContain('path: build/one/win32-x64');
    expect(depot).toContain('key: composant-one-win32-x64-${{ github.sha }}-${{ github.run_id }}');
    expect(depot).toContain('enableCrossOsArchive: true');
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
      let noms: string[] | null = null;
      try {
        noms = readdirSync(chemin);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOTDIR') throw e;
      }
      if (noms) for (const nom of noms) copier(`${de}/${nom}`, `${vers}/${nom}`);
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
    expect(script(vitest)).toContain('cmd /c "node node_modules/vitest/vitest.mjs run --reporter=default --reporter=github-actions --reporter=json --outputFile.json=$env:VITEST_RAPPORT $shard $files 2>&1"');
    // Une recette ciblée ne se répartit jamais, même si une part était mal transmise.
    expect(script(vitest)).toContain("($files -and $env:VITEST_PARTS -ne '1')");
    expect(etape('tests', 'Preserve bounded logs')).toContain('name: recette-windows-tests-${{ github.sha }}-${{ github.run_id }}-part${{ matrix.part }}');
  });

  it('tests : rapport JSON de Vitest relu après la suite ; un composant exigé mais non éprouvé par la part la fait échouer (revue D-228, preuve-D228-R1)', () => {
    const vitest = script(etape('tests', 'Unit and integration tests'));
    const lignes = vitest.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    expect(lignes).toContain("$env:VITEST_RAPPORT = Join-Path $env:RUNNER_TEMP 'vitest-windows.json'");
    const suite = lignes.findIndex((l) => l.startsWith('cmd /c "node node_modules/vitest/vitest.mjs run '));
    // Les sept dernières lignes du script, dans cet ordre : suite, code, contrôle des témoins, code retenu.
    expect(lignes.slice(suite)).toEqual([
      'cmd /c "node node_modules/vitest/vitest.mjs run --reporter=default --reporter=github-actions --reporter=json --outputFile.json=$env:VITEST_RAPPORT $shard $files 2>&1" | Tee-Object -FilePath $log',
      '$code = $LASTEXITCODE',
      'Write-Host "[recette] vitest exit=$code"',
      `node --input-type=module -e "import { temoinsVitestEnLigne } from './scripts/windows/parcours-libreoffice-plan.mjs'; process.exitCode = temoinsVitestEnLigne();" | Tee-Object -FilePath $log -Append`,
      '$temoins = $LASTEXITCODE',
      'if ($code -eq 0 -and $temoins -ne 0) { $code = $temoins }',
      'exit $code',
    ]);
    // Les variables lues par le contrôle sont celles de l'étape et du flux (VITEST_PARTS de l'étape, exigences de GITHUB_ENV).
    expect(etape('tests', 'Unit and integration tests')).toContain('VITEST_PARTS: ${{ needs.demande.outputs.nb_parts }}');
  });

  it('témoins Vitest : composant exigé non éprouvé = refus ; part d’une suite répartie sans témoin = dit, pas refusé ; non exigé = dit, jamais une preuve', () => {
    const racine = join(tmpdir(), 'depot');
    const fichier = (nom: string, ...statuts: string[]) => ({ name: join(racine, nom), assertionResults: statuts.map((status) => ({ status })) });
    const rapport = (...fichiers: unknown[]) => ({ testResults: fichiers });
    const exige = { PROJECT_OS_REQUIRE_LIBREOFFICE: '1', PROJECT_OS_REQUIRE_ONE_WASM: '1' };
    const temoinLO = TEMOINS_VITEST[0]!.fichiers[0]!;
    const temoinONE = TEMOINS_VITEST[1]!.fichiers[0]!;
    // Scénario de la revue : recette ciblée sur des fichiers « Linux seulement », tout ignoré, Vitest en code 0.
    const cible = rapport(fichier('tests/integration/formats-libreoffice.test.ts', 'skipped', 'passed'), fichier('tests/integration/b2-emplacements-accents-libreoffice.test.ts', 'skipped'));
    const r1 = controlerTemoinsVitest(cible, { racine, env: exige });
    expect(r1.refus).toHaveLength(2);
    expect(r1.refus[0]).toMatch(/^LibreOffice exigé \(PROJECT_OS_REQUIRE_LIBREOFFICE=1 : installé et contrôlé\) mais non éprouvé : aucun fichier témoin joué ; une recette ciblée \(vitest_files\) doit en contenir au moins un : tests\/integration\/b1-visionneuse-api\.test\.ts, /);
    expect(r1.refus[1]).toMatch(/^le composant OneNote WebAssembly exigé .* tests\/unit\/one-wasm-component\.test\.ts$/);
    // Contre-vérification de D-228 : a2-ajout-document (essai réel qui accepte une conversion refusée) n'est pas un témoin ;
    // une part où il est le seul fichier LibreOffice joué n'éprouve pas LibreOffice.
    const faible = controlerTemoinsVitest(rapport(fichier('tests/integration/a2-ajout-document.test.ts', 'passed', 'passed'), fichier(temoinONE, 'passed')), { racine, env: exige });
    expect(faible.refus).toHaveLength(1);
    expect(faible.refus[0]).toMatch(/^LibreOffice exigé .* aucun fichier témoin joué/);
    // Journal : la ligne « éprouvé » ne nomme que les témoins qui ont réussi au moins un essai (jamais un témoin refusé).
    const temoinLO2 = TEMOINS_VITEST[0]!.fichiers[1]!;
    const mele = controlerTemoinsVitest(rapport(fichier(temoinLO, 'skipped'), fichier(temoinLO2, 'passed'), fichier(temoinONE, 'passed')), { racine, env: exige });
    expect(mele.refus).toEqual([`LibreOffice exigé (PROJECT_OS_REQUIRE_LIBREOFFICE=1) mais non éprouvé par ${temoinLO} : aucun essai réussi (tous ignorés, en échec ou non chargés)`]);
    expect(mele.lignes.filter((l) => l.includes(temoinLO))).toEqual([]);
    expect(mele.lignes[0]).toBe(`LibreOffice éprouvé : ${temoinLO2} (1 essai(s) réussi(s))`);
    // Témoins joués et réussis : accepté, et dit au journal.
    const bon = controlerTemoinsVitest(rapport(fichier(temoinLO, 'passed', 'skipped'), fichier(temoinONE, 'passed', 'passed')), { racine, env: exige });
    expect(bon).toEqual({ refus: [], lignes: [`LibreOffice éprouvé : ${temoinLO} (1 essai(s) réussi(s))`, `le composant OneNote WebAssembly éprouvé : ${temoinONE} (2 essai(s) réussi(s))`] });
    // Témoin joué sans aucun essai réussi (tous ignorés, ou fichier non chargé) : refus, même dans une part.
    for (const enParts of [false, true]) {
      expect(controlerTemoinsVitest(rapport(fichier(temoinLO, 'skipped'), fichier(temoinONE, 'passed')), { racine, env: exige, enParts }).refus)
        .toEqual([`LibreOffice exigé (PROJECT_OS_REQUIRE_LIBREOFFICE=1) mais non éprouvé par ${temoinLO} : aucun essai réussi (tous ignorés, en échec ou non chargés)`]);
      expect(controlerTemoinsVitest(rapport(fichier(temoinLO), fichier(temoinONE, 'passed')), { racine, env: exige, enParts }).refus).toHaveLength(1);
    }
    // Part d'une suite répartie : un témoin absent de la part l'est d'une autre part (Vitest distribue tous les fichiers).
    const part = controlerTemoinsVitest(rapport(fichier('tests/unit/autre.test.ts', 'passed')), { racine, env: exige, enParts: true });
    expect(part.refus).toEqual([]);
    expect(part.lignes[0]).toMatch(/^LibreOffice exigé : aucun fichier témoin dans cette part, éprouvé par une autre part de la suite complète/);
    // Non exigé (étape d'installation en échec, variable absente) : dit, rien de prouvé, pas de refus ici (l'étape a déjà échoué).
    const sans = controlerTemoinsVitest(cible, { racine, env: {} });
    expect(sans.refus).toEqual([]);
    expect(sans.lignes).toEqual([
      'LibreOffice non exigé (PROJECT_OS_REQUIRE_LIBREOFFICE absente : composant non préparé ou en échec) : non éprouvé par cette part, jamais compté comme une preuve',
      'le composant OneNote WebAssembly non exigé (PROJECT_OS_REQUIRE_ONE_WASM absente : composant non préparé ou en échec) : non éprouvé par cette part, jamais compté comme une preuve',
    ]);
    // Valeur illisible, rapport absent : refus.
    expect(controlerTemoinsVitest(cible, { racine, env: { PROJECT_OS_REQUIRE_LIBREOFFICE: 'true' } }).refus[0]).toMatch(/^PROJECT_OS_REQUIRE_LIBREOFFICE vaut « 1 » ou est absente/);
    expect(controlerTemoinsVitest(undefined, { racine, env: exige }).refus).toEqual([
      'LibreOffice exigé (PROJECT_OS_REQUIRE_LIBREOFFICE=1) : rapport JSON de Vitest absent ou illisible, rien n’est prouvé',
      'le composant OneNote WebAssembly exigé (PROJECT_OS_REQUIRE_ONE_WASM=1) : rapport JSON de Vitest absent ou illisible, rien n’est prouvé',
    ]);
    // Chemins du rapport écrits avec des barres obliques inverses (Windows) : relus comme ceux du dépôt.
    if (process.platform === 'win32') expect(controlerTemoinsVitest(rapport({ name: join(racine, temoinLO).replace(/\//g, '\\'), assertionResults: [{ status: 'passed' }] }), { racine, env: { PROJECT_OS_REQUIRE_LIBREOFFICE: '1' } }).refus).toEqual([]);
  });

  it('témoins Vitest : ligne de commande (rapport réel lu dans un fichier, code 0 ou 1, lignes « [recette] » au journal)', () => {
    const dossier = dossierTemporaire('recette-temoins-');
    const chemin = join(dossier, 'vitest.json');
    const temoin = TEMOINS_VITEST[1]!.fichiers[0]!;
    writeFileSync(chemin, JSON.stringify({ testResults: [{ name: join(RACINE, temoin), assertionResults: [{ status: 'passed' }] }] }));
    const journal: string[] = [];
    expect(temoinsVitestEnLigne({ env: { VITEST_RAPPORT: chemin, VITEST_PARTS: '1', PROJECT_OS_REQUIRE_ONE_WASM: '1' }, racine: RACINE, ecrire: (l) => journal.push(l) })).toBe(0);
    expect(journal.at(-1)).toBe('[recette] témoins des composants exigés : accepté');
    journal.length = 0;
    expect(temoinsVitestEnLigne({ env: { VITEST_RAPPORT: chemin, VITEST_PARTS: '1', PROJECT_OS_REQUIRE_LIBREOFFICE: '1', PROJECT_OS_REQUIRE_ONE_WASM: '1' }, racine: RACINE, ecrire: (l) => journal.push(l) })).toBe(1);
    expect(journal.filter((l) => l.startsWith('[recette] REFUSÉ : LibreOffice exigé'))).toHaveLength(1);
    journal.length = 0;
    expect(temoinsVitestEnLigne({ env: { VITEST_RAPPORT: join(dossier, 'absent.json'), PROJECT_OS_REQUIRE_ONE_WASM: '1' }, racine: RACINE, ecrire: (l) => journal.push(l) })).toBe(1);
    expect(journal[0]).toMatch(/^\[recette\] rapport JSON de Vitest absent ou illisible \(ENOENT\)/);
  });

  it('tests : composant OneNote téléchargé puis vérifié par les empreintes épinglées avant les essais ; retiré s’il est refusé', () => {
    const noms = etapes('tests').map((e) => e.nom);
    const telechargement = noms.findIndex((n) => n.startsWith('Optional OneNote component (WebAssembly'));
    const controle = noms.findIndex((n) => n.startsWith('Optional OneNote component check'));
    const essais = noms.indexOf('Unit and integration tests');
    expect(telechargement).toBeGreaterThanOrEqual(0);
    expect(telechargement < controle && controle < essais).toBe(true);
    const bloc = etape('tests', 'Optional OneNote component (WebAssembly');
    // Recette de décembre 2026 : cache d'Actions (le quota des artefacts du compte bloquait la transmission), clé propre au
    // lancement ; absence = échec de l'étape (fail-on-cache-miss), jamais un composant d'un autre lancement.
    // OPS-R02 : révision épinglée par empreinte complète (40 caractères), sans recopier laquelle : Dependabot la monte seul.
    const restaure = /uses: actions\/cache\/restore@([0-9a-f]{40})\b/.exec(bloc)?.[1];
    expect(restaure).toBeDefined();
    expect(bloc).toContain('key: composant-one-win32-x64-${{ github.sha }}-${{ github.run_id }}');
    expect(bloc).toContain('fail-on-cache-miss: true');
    // Même révision pour l'enregistrement et la reprise du cache (clé et format identiques).
    expect(etape('composant-one', 'Hand the component')).toContain(`uses: actions/cache/save@${restaure}`);
    const verification = script(etape('tests', 'Optional OneNote component check'));
    expect(verification).toContain('node scripts/windows/verifier-composant-one.mjs build/one/win32-x64 $env:ONE_WASM_MANIFEST_SHA256 $env:ONE_WASM_MODULE_SHA256');
    expect(verification).toContain("Remove-Item -LiteralPath 'build/one/win32-x64' -Recurse -Force");
    expect(verification.trim().endsWith('exit $code')).toBe(true);
    // D-228 : composant vérifié = exigé pour la suite de la part, et seulement alors (après le retrait d'un composant refusé).
    expect(verification).toContain("if ($code -eq 0) { 'PROJECT_OS_REQUIRE_ONE_WASM=1' | Out-File -FilePath $env:GITHUB_ENV -Append -Encoding utf8 }");
    expect(verification.indexOf('PROJECT_OS_REQUIRE_ONE_WASM=1')).toBeGreaterThan(verification.indexOf("Remove-Item -LiteralPath 'build/one/win32-x64'"));
    expect(FLUX.match(/PROJECT_OS_REQUIRE_ONE_WASM=1' \| Out-File/g)).toHaveLength(1);
    // D-341 : le composant entre dans l'installateur (relu puis vérifié par ses empreintes avant la construction) ; les
    // parcours sur les sources ne le reçoivent pas.
    expect(etape('installateur', 'OneNote component check')).toContain('node scripts/windows/verifier-composant-one.mjs build/one/win32-x64 $env:ONE_WASM_MANIFEST_SHA256 $env:ONE_WASM_MODULE_SHA256');
    expect(tache('e2e-sources')).not.toContain('composant-one');
  });

  it('LibreOffice : installé par le script épinglé sur les trois tâches Windows, plafonné ; verdict d’échec sur les parcours', () => {
    for (const id of ['e2e-sources', 'installateur']) expect(etape(id, 'Optional LibreOffice converter'), id).toContain('run: ./scripts/windows/installer-libreoffice.ps1');
    for (const id of ['tests', 'e2e-sources', 'installateur']) expect(etape(id, 'Optional LibreOffice converter'), id).toMatch(/timeout-minutes: 45/);
    expect(etape('tests', 'Optional LibreOffice converter')).toContain('if: ${{ always() }}');
    // D-228 : sur la tâche « tests », LibreOffice installé et contrôlé = exigé pour la suite de la part (Vitest et rejeu
    // Electron) ; la variable n'est écrite qu'après le script, qui s'arrête à la première exception, et seulement ici (les
    // parcours la posent pour leur seule seconde passe : la passe principale doit voir l'absence de LibreOffice).
    const installation = script(etape('tests', 'Optional LibreOffice converter'));
    expect(installation.split('\n').filter((l) => l && !l.trimStart().startsWith('#'))).toEqual([
      './scripts/windows/installer-libreoffice.ps1',
      'if (-not $?) { exit 1 }',
      "'PROJECT_OS_REQUIRE_LIBREOFFICE=1' | Out-File -FilePath $env:GITHUB_ENV -Append -Encoding utf8",
      "Write-Host '[recette] LibreOffice installé et contrôlé : PROJECT_OS_REQUIRE_LIBREOFFICE=1 pour la suite de la part'",
    ]);
    expect(FLUX.match(/PROJECT_OS_REQUIRE_LIBREOFFICE=1' \| Out-File/g)).toHaveLength(1);
    // D-228 (revue, flux-FLUX-2) : sur la tâche « tests », aucune étape n'est tolérée en échec. Une installation de LibreOffice
    // ou une vérification du composant OneNote ratée fait échouer la part : sans cela, la variable d'exigence n'est pas posée
    // et les essais du composant s'ignorent en silence (aucun verdict ne compense ici, à la différence des parcours).
    // Même règle pour la tâche qui construit le composant OneNote.
    // Seule exception (recette de décembre 2026) : le dépôt des journaux de confort, dont l'échec (quota d'artefacts) ne cache
    // aucun essai ; les extraits bornés restent au journal de la tâche.
    const sansJournaux = (bloc: string) => bloc.replace(etape('tests', 'Preserve bounded logs'), '');
    for (const id of ['tests', 'composant-one']) expect(sansJournaux(tache(id)).match(/continue-on-error.*/g) ?? [], id).toEqual([]);
    for (const prefixe of ['Optional LibreOffice converter', 'Optional OneNote component (WebAssembly', 'Optional OneNote component check', 'Unit and integration tests']) {
      expect(etape('tests', prefixe), prefixe).not.toContain('continue-on-error');
    }
    const noms = etapes('tests').map((e) => e.nom);
    expect(noms.findIndex((n) => n.startsWith('Optional LibreOffice converter'))).toBeLessThan(noms.indexOf('Unit and integration tests'));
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
      expect(etape(id, 'Optional LibreOffice converter')).toContain("if: ${{ !cancelled() && matrix.part == 1 && needs.demande.outputs.e2e_files == '' && (steps.parcours.outcome == 'success' || steps.parcours.outcome == 'failure') }}");
      // Parcours répartis : la part et les fichiers viennent de la tâche « demande », revérifiés avant de lancer quoi que ce soit.
      expect(tache(id)).toContain(`\n        part: \${{ fromJSON(needs.demande.outputs.${id === 'installateur' ? 'installateur_parts' : 'e2e_parts'}) }}\n`);
      const lancement = script(etape(id, passe));
      expect(lancement.indexOf('throw "PART_INVALIDE')).toBeGreaterThan(0);
      expect(lancement.indexOf('throw "PART_INVALIDE')).toBeLessThan(lancement.indexOf('cmd /c "node scripts/run-e2e.mjs $files $shard --global-timeout=8400000 2>&1"'));
      expect(etape(id, 'Preserve bounded logs')).toContain('${{ github.run_id }}-part${{ matrix.part }}');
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
    expect(tache('installateur')).toMatch(/^ {4}timeout-minutes: 270$/m);
    // Recette de décembre 2026 : parcours sur le paquet de recette (débogueur gardé), après le contrôle du paquet diffusé.
    // Équipe à trois sur un partage réseau : après l'installation du paquet de recette, partages et relais dans la même étape, et un parcours ignoré vaut un échec.
    const equipe = etape('installateur', 'Team of three installed applications');
    expect(equipe).toContain("if: ${{ matrix.part == 'equipe' }}");
    expect(etape('installateur', 'End-to-end journeys on the installed application')).toContain("if: ${{ matrix.part != 'equipe' && matrix.part != 'mise-a-jour' && matrix.part != 'installation' }}");
    expect(tache('installateur')).toContain("\n    runs-on: ${{ matrix.part == 'equipe' && 'windows-2025' || 'windows-2022' }}\n");
    expect(script(equipe).indexOf('./tests/reseau/preparer-windows.ps1')).toBeLessThan(script(equipe).indexOf('tests/e2e/equipe-partage-reseau.spec.ts'));
    expect(script(equipe)).toContain("throw 'EQUIPE_NON_JOUEE'");
    // Passage de la version principale à celle-ci : deux paquets de recette gardés sous deux noms, puis le parcours ; un parcours ignoré vaut un échec.
    const [principale, paquet, passage] = ['Last commit of the main version', 'Recette package of the main version', 'This version installed over the main version'].map((nom) => etape('installateur', nom));
    for (const e of [principale!, paquet!, passage!]) {
      expect(e).toContain("if: ${{ matrix.part == 'mise-a-jour' }}");
      expect(e).toMatch(/^ {8}timeout-minutes: \d+$/m);
    }
    expect(principale).toMatch(/uses: actions\/checkout@[0-9a-f]{40}\n/);
    expect(principale).toContain('persist-credentials: false');
    expect(principale).toContain('ref: main\n');
    expect(lire('.gitignore').split('\n')).toContain('.tmp/');
    const construire = script(paquet!);
    expect(construire.indexOf("'version-2.exe'")).toBeLessThan(construire.indexOf('Set-Location $principale'));
    expect(construire).toContain("$env:POS_DIST_RECETTE = '1'");
    // Chaque script nommé existe : un nom faux passerait pour « composant différent » et referait tout à chaque fois.
    for (const [, f] of construire.matchAll(/'(scripts\/[^']+)'/g)) expect(existsSync(join(RACINE, f!)), f).toBe(true);
    for (const nom of ['version-principale.exe', 'version-2.exe']) for (const s of [construire, script(passage!)]) expect(s).toContain(`Join-Path $env:RUNNER_TEMP '${nom}'`);
    expect(script(passage!)).toContain('tests/e2e/mise-a-jour-version.spec.ts');
    expect(script(passage!)).toContain("throw 'MISE_A_JOUR_NON_JOUEE'");
    // Essais de l'installateur (D-1428) : le paquet diffusé et le même sous le numéro suivant, AVANT que le paquet de recette ne le remplace ;
    // puis le vrai installateur pendant une saisie, sur le paquet de recette.
    const noms = etapes('installateur').map((e) => e.nom);
    const rang = (debut: string) => noms.findIndex((n) => n.startsWith(debut));
    const installation = ['Same application under the next version number', 'Installation trials', 'Recette package for the journeys', 'Real installer started while someone is typing', 'Silent uninstall'];
    expect(installation.map(rang)).toEqual(installation.map(rang).filter((r) => r >= 0).sort((a, b) => a - b));
    for (const nom of [installation[0]!, installation[1]!, installation[3]!]) expect(etape('installateur', nom)).toContain("if: ${{ matrix.part == 'installation' }}");
    const essais = script(etape('installateur', installation[1]!));
    expect(essais).toContain('./scripts/windows/essais-installation.ps1 -Installateur');
    expect(essais.trim().endsWith('exit $LASTEXITCODE')).toBe(true);
    expect(script(etape('installateur', installation[3]!))).toContain("throw 'FERMETURE_NON_JOUEE'");
    const recette = etape('installateur', 'Recette package for the journeys');
    expect(recette).toContain("$env:POS_DIST_RECETTE = '1'");
    expect(recette).toContain('node scripts/check-package.mjs release/win-unpacked');
    expect(etape('installateur', 'Silent per-user installation')).not.toContain('PROJECT_OS_E2E_EXECUTABLE');
    // La seconde passe de l'installateur tourne avant la désinstallation.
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
    // D-228 : le parcours « LibreOffice installé pendant que l’application tourne » n'est plus exclu (recherche portable).
    expect(EXCLUS.map((e) => e.titre).join('\n')).not.toContain('LibreOffice installé pendant que l’application tourne');
  });

  it('seconde passe : ignorés admis (liste fermée) : titre présent une fois, motif exact écrit dans le test.skip du parcours, situation dite', () => {
    const textes = fichiersLibreOffice(RACINE).map((f) => lire(`tests/e2e/${f}`));
    expect(AUTO_IGNORES).toHaveLength(1);
    for (const regle of AUTO_IGNORES) {
      const avec = textes.filter((t) => t.split(`test('${regle.titre}',`).length === 2);
      expect(avec, regle.titre).toHaveLength(1);
      const corps = avec[0]!.split(`test('${regle.titre}',`)[1]!.split(/\ntest\(/)[0]!;
      expect(corps).toContain(`test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, '${regle.annotation}');`);
      expect(regle.situation).toBe('installee');
      expect(EXCLUS.some((e) => e.titre === regle.titre), 'un ignoré admis n’est pas aussi exclu').toBe(false);
    }
  });

  it('seconde passe : plan fermé (exclusion introuvable ou en double, emplacement inattendu, erreur de chargement, rien à jouer = refus)', () => {
    const spec = (title: string, file: string, line: number) => ({ title, file, line });
    const liste = (specs: Array<{ title: string; file: string; line: number }>, errors: unknown[] = []) => ({ suites: [{ specs: [], suites: [{ specs }] }], errors });
    const exclus = [{ titre: 'sans LibreOffice : a', motif: 'motif a' }];
    const bon = planParcours(liste([spec('sans LibreOffice : a', 'a.spec.ts', 10), spec('avec LibreOffice', 'a.spec.ts', 20), spec('autre', 'sous\\b.spec.ts', 5)]), exclus, []);
    expect(bon).toEqual({ jouer: ['a.spec.ts:20', 'sous/b.spec.ts:5'], attendus: [{ location: 'a.spec.ts:20', titre: 'avec LibreOffice' }, { location: 'sous/b.spec.ts:5', titre: 'autre' }],
      exclus: [{ location: 'a.spec.ts:10', titre: 'sans LibreOffice : a', motif: 'motif a' }], manquants: [], anomalies: [] });
    // D-228 : un emplacement à jouer qui est aussi celui d'un exclu (deux parcours sur la même ligne) ferait jouer l'exclu.
    const partage = planParcours(liste([spec('sans LibreOffice : a', 'a.spec.ts', 10), spec('avec LibreOffice', 'a.spec.ts', 10), spec('autre', 'a.spec.ts', 30)]), exclus, []);
    expect(partage.anomalies).toEqual(['emplacement à jouer partagé avec un parcours exclu : a.spec.ts:10 (« sans LibreOffice : a » serait joué avec lui)']);
    // Deux parcours à jouer sur la même ligne : un seul emplacement transmis, deux parcours attendus au rapport.
    const meme = planParcours(liste([spec('sans LibreOffice : a', 'a.spec.ts', 10), spec('x', 'a.spec.ts', 20), spec('y', 'a.spec.ts', 20)]), exclus, []);
    expect(meme).toMatchObject({ jouer: ['a.spec.ts:20'], attendus: [{ location: 'a.spec.ts:20', titre: 'x' }, { location: 'a.spec.ts:20', titre: 'y' }], anomalies: [] });
    expect(planParcours(liste([spec('avec LibreOffice', 'a.spec.ts', 20)]), exclus, []).manquants).toHaveLength(1);
    expect(planParcours(liste([spec('sans LibreOffice : a', 'a.spec.ts', 10), spec('sans LibreOffice : a', 'b.spec.ts', 3), spec('x', 'a.spec.ts', 1)]), exclus, []).manquants).toHaveLength(1);
    expect(planParcours(liste([spec('sans LibreOffice : a', 'a.spec.ts', 10), spec('x', 'a b&c.spec.ts', 1)]), exclus, []).anomalies).toEqual(['emplacement inattendu : a b&c.spec.ts:1', 'aucun parcours à jouer']);
    expect(planParcours(liste([spec('sans LibreOffice : a', 'a.spec.ts', 10), spec('x', 'a.spec.ts', 1)], [{ message: 'SyntaxError\nstack' }]), exclus, []).anomalies).toEqual(['erreur de chargement : SyntaxError']);
    // Revue D-228 (preuve-D228-R2) : parcours à branche introuvable ou en double = liste périmée ; aussi exclu = anomalie.
    const branche = [{ titre: 'avec LibreOffice' }];
    expect(planParcours(liste([spec('sans LibreOffice : a', 'a.spec.ts', 10), spec('avec LibreOffice', 'a.spec.ts', 20)]), exclus, branche)).toMatchObject({ manquants: [], anomalies: [] });
    expect(planParcours(liste([spec('sans LibreOffice : a', 'a.spec.ts', 10), spec('x', 'a.spec.ts', 20)]), exclus, branche).manquants).toEqual(['parcours à branche avec LibreOffice (0 trouvé(s), 1 attendu)']);
    expect(planParcours(liste([spec('sans LibreOffice : a', 'a.spec.ts', 10), spec('x', 'a.spec.ts', 20)]), exclus, [{ titre: 'sans LibreOffice : a' }]).anomalies).toEqual(['parcours à branche aussi exclu : sans LibreOffice : a']);
  });

  it('seconde passe : rapport de Playwright relu (D-228) : ignoré hors liste fermée, parcours manquant, en trop ou en double, nombre joué : refus', () => {
    type Test = { status: string; annotations?: Array<{ type: string; description?: string }>; results?: Array<{ annotations?: Array<{ type: string; description?: string }> }> };
    const spec = (title: string, file: string, line: number, ...tests: Test[]) => ({ title, file, line, tests });
    const rapport = (specs: unknown[], errors: unknown[] = []) => ({ suites: [{ specs: [], suites: [{ specs }] }], errors });
    const plan = { attendus: [{ location: 'a.spec.ts:20', titre: 'avec LibreOffice' }, { location: 'b.spec.ts:5', titre: 'autre' }, { location: 'b.spec.ts:9', titre: 'admis' }] };
    const regles = [{ titre: 'admis', annotation: 'motif fermé', situation: 'installee' as const, motif: 'raison écrite' }];
    const joue = { status: 'expected' };
    const ignore = (description: string): Test => ({ status: 'skipped', annotations: [{ type: 'skip', description }] });
    const tous = (admis: Test) => [spec('avec LibreOffice', 'a.spec.ts', 20, joue), spec('autre', 'b.spec.ts', 5, { status: 'unexpected' }), spec('admis', 'b.spec.ts', 9, admis)];
    // Tout joué (l'échec d'un parcours fait déjà échouer Playwright : il est compté comme joué ici).
    expect(controlerRapport(rapport(tous(joue)), plan, { autoIgnores: regles })).toMatchObject({ refus: [], admis: [], ignores: [] });
    // Ignoré admis : motif exact, sur l'application installée seulement.
    expect(controlerRapport(rapport(tous(ignore('motif fermé'))), plan, { installee: true, autoIgnores: regles })).toMatchObject({ refus: [], admis: [{ location: 'b.spec.ts:9', motif: 'raison écrite' }] });
    const surSources = controlerRapport(rapport(tous(ignore('motif fermé'))), plan, { installee: false, autoIgnores: regles });
    expect(surSources.refus).toEqual(['parcours ignoré hors de la liste fermée : b.spec.ts:9 « admis » : motif fermé', 'nombre joué différent du plan : 2 joué(s), 3 attendu(s) (3 au plan, 0 ignoré(s) admis)']);
    // Même titre, autre motif (LibreOffice absent) : refus ; motif lu aussi dans les annotations du résultat.
    expect(controlerRapport(rapport(tous(ignore('LibreOffice (soffice) absent : pas de conversion réelle.'))), plan, { installee: true, autoIgnores: regles }).refus[0])
      .toBe('parcours ignoré hors de la liste fermée : b.spec.ts:9 « admis » : LibreOffice (soffice) absent : pas de conversion réelle.');
    expect(controlerRapport(rapport(tous({ status: 'skipped', results: [{ annotations: [{ type: 'skip', description: 'motif fermé' }] }] })), plan, { installee: true, autoIgnores: regles }).refus).toEqual([]);
    // Non lancé (arrêt global) : ignoré sans motif, refus.
    expect(controlerRapport(rapport(tous({ status: 'skipped' })), plan, { installee: true, autoIgnores: regles }).refus[0]).toMatch(/^parcours ignoré hors de la liste fermée : b\.spec\.ts:9 « admis » : \(aucun motif : parcours non lancé/);
    // Parcours manquant, en double, hors plan ; erreur globale.
    expect(controlerRapport(rapport(tous(joue).slice(0, 2)), plan, { autoIgnores: regles }).refus).toEqual(['parcours du plan absent du rapport : b.spec.ts:9 « admis »', 'nombre joué différent du plan : 2 joué(s), 3 attendu(s) (3 au plan, 0 ignoré(s) admis)']);
    expect(controlerRapport(rapport([...tous(joue), spec('autre', 'b.spec.ts', 5, joue)]), plan, { autoIgnores: regles }).refus).toEqual(['parcours du plan présent 2 fois : b.spec.ts:5 « autre »', 'nombre joué différent du plan : 4 joué(s), 3 attendu(s) (3 au plan, 0 ignoré(s) admis)']);
    expect(controlerRapport(rapport([...tous(joue), spec('sans LibreOffice : a', 'a.spec.ts', 10, joue)]), plan, { autoIgnores: regles }).refus[0]).toBe('parcours hors du plan dans le rapport : a.spec.ts:10 « sans LibreOffice : a »');
    expect(controlerRapport(rapport(tous(joue), [{ message: 'Timed out waiting 1500s for the test suite to run\nstack' }]), plan, { autoIgnores: regles }).refus).toEqual(['erreur de la passe : Timed out waiting 1500s for the test suite to run']);
    // Rapport vide (Playwright n'a rien écrit de lisible) : tout manque.
    expect(controlerRapport({}, plan, { autoIgnores: regles }).refus).toHaveLength(4);
    // Revue D-228 (preuve-D228-R2) : un parcours à branche joué n'est admis qu'avec l'annotation « libreoffice » posée par
    // hasSoffice() (dans les annotations du parcours ou de son résultat) ; sans elle, la branche « sans LibreOffice » a pu
    // être prise, ce que le statut ne dit pas.
    const aBranche = [{ titre: 'avec LibreOffice' }];
    const vu = { type: ANNOTATION_LIBREOFFICE, description: 'LibreOffice trouvé' };
    const avec = (test: Test) => [spec('avec LibreOffice', 'a.spec.ts', 20, test), spec('autre', 'b.spec.ts', 5, joue), spec('admis', 'b.spec.ts', 9, joue)];
    expect(controlerRapport(rapport(avec(joue)), plan, { autoIgnores: regles, aBranche }).refus).toEqual(['parcours à branche joué sans l’annotation « libreoffice » (branche « sans LibreOffice » prise, ou hasSoffice() réécrit sans elle) : a.spec.ts:20 « avec LibreOffice »']);
    expect(controlerRapport(rapport(avec({ status: 'expected', results: [{ annotations: [vu] }] })), plan, { autoIgnores: regles, aBranche }).refus).toEqual([]);
    expect(controlerRapport(rapport(avec({ status: 'expected', annotations: [vu] })), plan, { autoIgnores: regles, aBranche })).toMatchObject({ refus: [], joues: [{ titre: 'avec LibreOffice', libreoffice: true }, { titre: 'autre', libreoffice: false }, { titre: 'admis', libreoffice: false }] });
    // Une autre annotation (motif d'un ignoré, autre type) ne vaut pas preuve.
    expect(controlerRapport(rapport(avec({ status: 'expected', annotations: [{ type: 'skip', description: 'libreoffice' }] })), plan, { autoIgnores: regles, aBranche }).refus).toHaveLength(1);
    // Hors liste A_BRANCHE, aucune annotation exigée (statut seul, comme avant).
    expect(controlerRapport(rapport(avec(joue)), plan, { autoIgnores: regles, aBranche: [] }).refus).toEqual([]);
  });

  it('seconde passe : parcours à branche (liste fermée A_BRANCHE) : chaque titre existe une fois, appelle hasSoffice() en branche, et hasSoffice() pose l’annotation relue', () => {
    expect(A_BRANCHE).toHaveLength(2);
    const a2 = lire('tests/e2e/a2-documents-premier-projet.spec.ts');
    for (const { titre } of A_BRANCHE) {
      expect(a2.split(`test('${titre}',`).length - 1, titre).toBe(1);
      expect(EXCLUS.some((e) => e.titre === titre), titre).toBe(false);
    }
    // Les deux parcours de a2 passent par voirWordGenere(), seule branche « if (hasSoffice()) » (le premier s'en sert pour
    // décider de sa capture ; recette du PC du 18/12 : une page affichée sans LibreOffice du PATH est admise).
    expect(a2.match(/if \(hasSoffice\(\)\)/g)).toHaveLength(1);
    expect(a2).toContain('if (await voirWordGenere(page)) {');
    expect(a2).toContain('await voirWordGenere(page);');
    for (const fichier of fichiersLibreOffice(RACINE)) {
      expect(lire(`tests/e2e/${fichier}`), fichier).toContain(`test.info().annotations.push({ type: '${ANNOTATION_LIBREOFFICE}', `);
    }
  });

  it('seconde passe : lanceur (texte) : exigence posée, rapport JSON écrit dans un fichier puis relu, code 1 sur refus', () => {
    const lanceur = lire('scripts/windows/parcours-libreoffice.mjs');
    expect(lanceur).toContain("const env = { ...process.env, PROJECT_OS_REQUIRE_LIBREOFFICE: '1', PLAYWRIGHT_JSON_OUTPUT_FILE: fichierRapport };");
    expect(lanceur).toContain("[join(racine, 'scripts/run-e2e.mjs'), ...plan.jouer, '--add-reporter=json', `--global-timeout=${delai}`], { cwd: racine, stdio: 'inherit', env }");
    expect(lanceur).toContain('const bilan = controlerRapport(rapport, plan, { installee });');
    expect(lanceur).toContain('code = r.status === 0 && bilan.refus.length === 0 ? 0 : 1;');
    expect(lanceur).toContain('let code = 1;');
    expect(lanceur).toContain('const installee = !!process.env.PROJECT_OS_E2E_EXECUTABLE;');
  });

  it('seconde passe : plan réel de ce dépôt (liste de Playwright, rien n’est lancé) : 4 exclus avec motif, le reste à jouer', () => {
    const r = spawnSync(process.execPath, [join(RACINE, 'scripts/windows/parcours-libreoffice.mjs'), '--plan'], { cwd: RACINE, encoding: 'utf8', timeout: 120_000 });
    expect(r.status, `${r.stdout}${r.stderr}`).toBe(0);
    expect(r.stdout.match(/^\[parcours-libreoffice\] exclu /gm)).toHaveLength(4);
    expect(r.stdout).toMatch(/^\[parcours-libreoffice\] plan : \d+ parcours à jouer, 4 exclus avec motif$/m);
    expect(r.stdout).toContain('[parcours-libreoffice] à jouer avec LibreOffice : b1-visionneuse.spec.ts:');
    expect(r.stdout).not.toMatch(/^\[parcours-libreoffice\] REFUSÉ/m);
    // D-228 : « LibreOffice installé pendant que l’application tourne » est joué (recherche portable), plus exclu.
    const ligne = lire('tests/e2e/b1-visionneuse.spec.ts').split('\n').findIndex((l) => l.startsWith('test(\'LibreOffice installé pendant que l’application tourne')) + 1;
    expect(ligne).toBeGreaterThan(0);
    expect(r.stdout).toContain(`[parcours-libreoffice] à jouer avec LibreOffice : b1-visionneuse.spec.ts:${ligne}\n`);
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
    for (const usage of usages) expect(usage, usage).toMatch(/^actions\/(checkout|setup-node|upload-artifact|cache\/save|cache\/restore)@[0-9a-f]{40}$/);
    const checkouts = blocsApres('uses: actions/checkout@');
    expect(checkouts).toHaveLength(6);
    for (const bloc of checkouts) expect(bloc).toContain('persist-credentials: false');
    expect(FLUX.match(/ref: \$\{\{ github\.sha \}\}/g)).toHaveLength(4);
    // Seule autre révision : la version principale, posée puis mise à jour par la part `mise-a-jour`, dans un dossier à part.
    expect(checkouts.filter((bloc) => /ref: main\n/.test(bloc) && /path: \.tmp\/version-principale\n/.test(bloc))).toHaveLength(1);
    expect(FLUX).toMatch(/^permissions:\n {2}contents: read$/m);
    expect(FLUX).not.toMatch(/secrets\.|id-token|contents:\s*write|persist-credentials: true/);
  });
  it('artefacts : journaux bornés seulement (le composant OneNote passe par le cache), jamais un installateur ; conservation courte', () => {
    const depots = blocsApres('uses: actions/upload-artifact@');
    expect(depots).toHaveLength(3);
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
    // D-228 (CHAINE-1) : lignes exactes du contrôle de version, consécutives, avant l'ajout au PATH ; l'ancien repli
    // (« if ($lu -and $lu -notmatch … ») et toute condition qui l'imite sont refusés, quel que soit le message.
    const lignes = ps.replace(/\r\n/g, '\n').split('\n');
    const controle = [
      '$lu = (Get-Content -LiteralPath $sortie -Raw -ErrorAction SilentlyContinue)',
      "$lu = if ($lu) { $lu.Trim() } else { '' }",
      'Write-Recette "soffice.com --version : « $lu » (code $($sondeVersion.ExitCode))"',
      'if (-not $lu) { throw "SOFFICE_VERSION_UNREAD : sortie vide de soffice.com --version (code $($sondeVersion.ExitCode))" }',
      'if ($lu -notmatch "^LibreOffice $([regex]::Escape($Version))(\\s|$)") { throw "SOFFICE_VERSION_MISMATCH : « $lu », attendu LibreOffice $Version" }',
    ];
    const debut = lignes.indexOf(controle[0]!);
    expect(debut, 'contrôle de version introuvable').toBeGreaterThan(0);
    expect(lignes.slice(debut, debut + controle.length)).toEqual(controle);
    expect(lignes.findIndex((l) => l.includes('$programme | Out-File -FilePath $env:GITHUB_PATH'))).toBeGreaterThan(debut + controle.length - 1);
    expect(lignes.filter((l) => /\$lu\b/.test(l) && !l.trimStart().startsWith('#'))).toHaveLength(controle.length);
    expect(ps).not.toMatch(/\$lu\s+-and\b|-and\s+\$lu\b|-not\s+\$lu\s+-and\b/);
  });
  it('installateur épinglé par son SHA-256 (D-233, décision du propriétaire, point 11 b) : la version par défaut a son empreinte ; une version sans empreinte est refusée avant tout téléchargement', () => {
    expect(ps).toMatch(/\[string\]\$Version = '24\.2\.7\.2'/);
    // Empreinte relevée au run 43733136882 (365 019 136 octets) ; une seule entrée, celle de la version par défaut.
    const table = ps.match(/^\$empreintesEpinglees = @\{ (.*) \}$/m);
    expect(table?.[1]).toBe("'24.2.7.2' = 'cd7cc555ccafcf42d571662fdc29c37c68b49d32d3f8f5b2a113e782145d59e6'");
    expect(position('throw "MSI_SHA256_NOT_PINNED')).toBeLessThan(position('Invoke-WebRequest'));
    expect(position('$Sha256Attendu = $empreintesEpinglees[$Version]')).toBeLessThan(position('Invoke-WebRequest'));
    // Écart refusé avant la signature, les propriétés et msiexec ; plus aucun chemin « non épinglé » pour l'MSI.
    expect(ps).toContain('if ($empreinte -cne $Sha256Attendu.ToLowerInvariant()) { throw "MSI_SHA256_MISMATCH');
    expect(position('throw "MSI_SHA256_MISMATCH')).toBeLessThan(position('Assert-SignatureTdf $msi'));
    expect(ps).not.toContain('empreinte non épinglée à cette révision');
    expect(ps).not.toMatch(/if \(\$Sha256Attendu -and/);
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
