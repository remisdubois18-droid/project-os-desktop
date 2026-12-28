/**
 * D-228 — gardes des composants exigés par la recette Windows (`tests/helpers/exigence-composants.mts`) : sans la variable,
 * la présence est rendue telle quelle (essai ignoré avec motif, comme avant) ; variable à « 1 » et composant absent : erreur
 * explicite, jamais un essai ignoré ; toute autre valeur : erreur. Environnement passé en paramètre : aucune variable du
 * poste n'est lue ni changée.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fichiersLibreOffice, TEMOINS_VITEST } from '../../scripts/windows/parcours-libreoffice-plan.mjs';
import { composantExige, EXIGER_LIBREOFFICE, EXIGER_ONE, EXIGER_ONE_WASM, exigerComposantOne, exigerLecteurOne, exigerLibreOffice, lecteurOnePret } from '../helpers/exigence-composants.mjs';

describe('D-228 — composants exigés par la recette (LibreOffice, OneNote WebAssembly)', () => {
  it('noms des variables : ceux que le flux écrit dans GITHUB_ENV', () => {
    expect(EXIGER_LIBREOFFICE).toBe('PROJECT_OS_REQUIRE_LIBREOFFICE');
    expect(EXIGER_ONE_WASM).toBe('PROJECT_OS_REQUIRE_ONE_WASM');
  });

  it('sans la variable (absente ou vide) : présence rendue telle quelle, rien n’est levé', () => {
    for (const env of [{}, { [EXIGER_LIBREOFFICE]: '' , [EXIGER_ONE_WASM]: '' }]) {
      expect(exigerLibreOffice(false, 'soffice absent', env)).toBe(false);
      expect(exigerLibreOffice(true, 'soffice présent', env)).toBe(true);
      expect(exigerComposantOne(false, 'manifeste absent', env)).toBe(false);
      expect(exigerComposantOne(true, 'manifeste présent', env)).toBe(true);
    }
  });

  it('variable à 1 et composant présent : vrai, rien n’est levé', () => {
    expect(exigerLibreOffice(true, 'LibreOffice 24.2', { [EXIGER_LIBREOFFICE]: '1' })).toBe(true);
    expect(exigerComposantOne(true, 'composant vérifié', { [EXIGER_ONE_WASM]: '1' })).toBe(true);
  });

  it('variable à 1 et composant absent : erreur explicite qui nomme la variable, le composant et le constat', () => {
    expect(() => exigerLibreOffice(false, 'soffice --version : code 1', { [EXIGER_LIBREOFFICE]: '1' }))
      .toThrow(/^PROJECT_OS_REQUIRE_LIBREOFFICE=1 : LibreOffice exigé par la recette mais absent ou incomplet sur ce poste \(soffice --version : code 1\)\. L'essai échoue au lieu de s'ignorer/);
    expect(() => exigerComposantOne(false, 'manifest.json absent', { [EXIGER_ONE_WASM]: '1' }))
      .toThrow(/^PROJECT_OS_REQUIRE_ONE_WASM=1 : le composant OneNote WebAssembly \(build\/one\/win32-x64\) exigé par la recette mais absent ou incomplet sur ce poste \(manifest\.json absent\)/);
  });

  it('chaque variable n’exige que son composant', () => {
    expect(exigerLibreOffice(false, 'x', { [EXIGER_ONE_WASM]: '1' })).toBe(false);
    expect(exigerComposantOne(false, 'x', { [EXIGER_LIBREOFFICE]: '1' })).toBe(false);
  });

  it('US-025 — lecteur OneNote natif (PROJECT_OS_REQUIRE_ONE) : ignoré sans la variable, erreur sous elle, prêt dès qu’il est construit', () => {
    expect(EXIGER_ONE).toBe('PROJECT_OS_REQUIRE_ONE');
    expect(exigerLecteurOne(false, 'binaire absent', {})).toBe(false);
    expect(exigerLecteurOne(false, 'x', { [EXIGER_ONE_WASM]: '1', [EXIGER_LIBREOFFICE]: '1' })).toBe(false);
    expect(() => exigerLecteurOne(false, 'binaire absent', { [EXIGER_ONE]: '1' }))
      .toThrow(/^PROJECT_OS_REQUIRE_ONE=1 : le lecteur OneNote natif \(build\/one\/linux-x64, Bubblewrap\) exigé par la recette mais absent ou incomplet sur ce poste \(binaire absent\)/);
    const dossier = mkdtempSync(join(tmpdir(), 'lecteur-one-'));
    try {
      expect(lecteurOnePret({ PROJECT_OS_ONE_DIR: dossier })).toBe(false);
      expect(() => lecteurOnePret({ PROJECT_OS_ONE_DIR: dossier, [EXIGER_ONE]: '1' })).toThrow(/PROJECT_OS_REQUIRE_ONE=1/);
      writeFileSync(join(dossier, 'manifest.json'), '{}');
      expect(lecteurOnePret({ PROJECT_OS_ONE_DIR: dossier })).toBe(false);
      writeFileSync(join(dossier, 'project-os-one'), '');
      expect(lecteurOnePret({ PROJECT_OS_ONE_DIR: dossier })).toBe(true);
      expect(lecteurOnePret({ PROJECT_OS_ONE_DIR: dossier, [EXIGER_ONE]: '1' })).toBe(true);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  });

  it.each(['0', 'true', 'oui', '1 ', ' 1', '1\r', '2'])('valeur %j : refusée (une exigence mal écrite n’est jamais lue comme absente)', (valeur) => {
    expect(() => composantExige(EXIGER_LIBREOFFICE, { [EXIGER_LIBREOFFICE]: valeur })).toThrow(/PROJECT_OS_REQUIRE_LIBREOFFICE vaut « 1 » ou est absente/);
    expect(() => exigerLibreOffice(true, 'présent', { [EXIGER_LIBREOFFICE]: valeur })).not.toThrow();
    expect(() => exigerLibreOffice(false, 'absent', { [EXIGER_LIBREOFFICE]: valeur })).toThrow(/vaut « 1 » ou est absente/);
  });

  it('par défaut, l’environnement du processus est lu (même règle)', () => {
    const avant = process.env[EXIGER_LIBREOFFICE];
    try {
      process.env[EXIGER_LIBREOFFICE] = '1';
      expect(() => exigerLibreOffice(false, 'absent')).toThrow(/PROJECT_OS_REQUIRE_LIBREOFFICE=1/);
      delete process.env[EXIGER_LIBREOFFICE];
      expect(exigerLibreOffice(false, 'absent')).toBe(false);
    } finally {
      if (avant === undefined) delete process.env[EXIGER_LIBREOFFICE];
      else process.env[EXIGER_LIBREOFFICE] = avant;
    }
  });
});

/*
 * Revue de D-228 (preuve-D228-R2) : la garantie repose sur l'appel de l'aide dans chaque garde. Contrôle du texte des
 * essais (rien n'est lancé) : une garde LibreOffice écrite ou réécrite sans l'aide s'ignorerait en silence sous l'exigence
 * (mutation de la revue : `if (!(status.state === 'available' && !!status.path)) context.skip(…)` dans
 * formats-office-export, code 0). Règles :
 *   - fichier « à garde LibreOffice » de tests/unit et tests/integration : il sonde LibreOffice (converterStatus,
 *     locateConverter, hasSoffice, `--version` d'un programme lancé), le nomme, et contient une construction qui ignore un
 *     essai ; il importe l'aide, sauf exception de la liste fermée SANS_AIDE (motif écrit) ;
 *   - chaque construction qui ignore un essai dans un tel fichier : si sa condition, ou la définition d'un nom qu'elle lit,
 *     est une sonde brute de LibreOffice, elle passe par exigerLibreOffice ; un essai LibreOffice ignoré sans condition est
 *     refusé ;
 *   - les gardes « Linux seulement » (`onLinux && exigerLibreOffice(`) forment la liste fermée LINUX_SEULEMENT ;
 *   - fichiers à garde LibreOffice = témoins de la tâche « tests » (TEMOINS_VITEST) + LINUX_SEULEMENT + SANS_AIDE, exactement ;
 *   - parcours (tests/e2e) : chaque hasSoffice() rend `annoterLibreOffice(exigerLibreOffice(…))`, et n'a qu'un `return`.
 */
const RACINE = join(__dirname, '../..');
const lire = (chemin: string) => readFileSync(join(RACINE, chemin), 'utf8').replace(/\r\n/g, '\n');
const SONDE = /\b(?:converterStatus|locateConverter|hasSoffice)\s*\(|spawnSync\([^;]*['"`]--version['"`]/;
const NOMME = /soffice|LibreOffice/i;
/** Construction qui ignore un essai : skipIf, runIf, ou `<nom>.skip(` quel que soit le nom (it, test, describe, context, ctx…). */
const SAUT = /\b(?:skipIf|runIf)\(|(?<![\w$.])[A-Za-z_$][\w$]*\.skip\(/;
/** Sonde brute de LibreOffice dans une condition ou dans la définition d'un nom qu'elle lit. */
const BRUTE = /\bstatus\??\.(?:state|path|families)\b|\.families\b|soffice|SOFFICE|converterStatus\(|locateConverter\(|--version|LibreOffice/;
const AIDE = "from '../helpers/exigence-composants.mjs'";

/** Exceptions fermées : fichiers à sonde et à saut qui n'importent pas l'aide, avec leur motif. */
const SANS_AIDE: Record<string, string> = {
  'tests/unit/formats-reels.test.ts': 'modèles livrés avec LibreOffice (share/template du LibreOffice retenu par le produit) : robustesse hors matrice, non exigés tant qu’une recette n’a pas observé ce dossier sous Windows (proposition D-228)',
  'tests/unit/formats-robustesse-7.test.ts': 'même motif : modèle Candy.otp livré avec LibreOffice, non exigé',
  'tests/integration/d341-office-convertisseur.test.ts': 'convertisseur Microsoft Office par lanceur d’essai (D-341) ; aucune garde LibreOffice : la seule condition est la présence de PowerShell 7 (pwsh), le texte « LibreOffice » est celui des messages attendus',
  'tests/unit/recette-windows-flux.test.ts': 'gardes d’outils (bash et jq, chaîne Rust de Linux x64, création de lien) ; aucune garde LibreOffice : le texte cité est celui du flux et du script d’installation',
};
/** Gardes LibreOffice limitées à Linux par conception (ignorées sous Windows même sous l'exigence), avec leur motif. */
const LINUX_SEULEMENT: Record<string, string> = {
  'tests/integration/formats-libreoffice.test.ts': 'MC38-L-2 (en-tête : « Limité à Linux », choix réversible) ; essai réseau par groupe de processus POSIX (process.kill(-pid))',
  'tests/integration/b2-emplacements-accents-libreoffice.test.ts': 'en-tête « Linux seulement » : texte du PDF lu par pdftotext (poppler-utils), que la recette Windows n’installe pas',
  'tests/integration/fmt-pptx-libreoffice.test.ts': 'FMT-PPTX (D-253) : en-tête « Limité à Linux » ; présentation modifiée au clavier par le module Python uno de LibreOffice (UNO), que la recette Windows ne prépare pas',
  'tests/integration/fmt-pptx2-sortie.test.ts': 'FMT-PPTX2 (D-256) : en-tête « Linux seulement » ; texte du PDF lu par pdftotext (poppler-utils), que la recette Windows n’installe pas',
  'tests/integration/classeur-calculs-d711-libreoffice.test.ts': 'D-711 : en-tête « Linux seulement » pour la comparaison ; LibreOffice lancé directement en ligne de commande, sans les gardes propres à la recette Windows',
  'tests/integration/d756-editeur-fichiers.test.ts': 'D-756 : en-tête « Linux seulement » pour LibreOffice, lancé directement en ligne de commande, sans les gardes propres à la recette Windows',
  'tests/integration/nov01-repere-libreoffice.test.ts': 'NOV-01 : en-tête « Linux seulement » ; LibreOffice lancé directement en ligne de commande, sans les gardes propres à la recette Windows',
};

/**
 * Gardes LibreOffice par l'aide qui ne sont pas des témoins : leur essai LibreOffice réussit aussi quand la conversion est
 * refusée, il ne prouve donc pas qu'un LibreOffice convertit (contre-vérification de D-228). Liste fermée, motif écrit.
 */
const GARDES_NON_TEMOINS: Record<string, string> = {
  'tests/integration/a2-ajout-document.test.ts': 'son essai réel accepte « converti ou refusé proprement » : un LibreOffice qui répond à --version sans convertir le passe',
  // Retouche de la coordination (MANDAT-AUTONOMIE, CH-328) : classé témoin le 2026-12-05 (CH-322) sans la ligne correspondante du flux
  // .github/workflows/recette-windows.yml, que la coordination ne modifie pas sans accord du propriétaire ; recette-windows-flux rougissait.
  'tests/integration/cr-modele-rendu.test.ts': 'garde par l’aide, vrai témoin LibreOffice du compte rendu, mais absent de la liste du flux de recette Windows (fichier .github non modifié) : à reclasser en témoin avec le flux',
  // Retouche de la coordination (MANDAT-AUTONOMIE, vague 2, CH-331) : même raison que la ligne précédente.
  // MANDAT-AUTONOMIE, Doc-F (vague 9, relance 1) : classement attribué à la tranche par la coordination.
  'tests/integration/mandat-doc-f.test.ts': 'garde par l’aide ; vrai témoin LibreOffice (original d’un .doc converti gardé et exporté), absent du flux de recette Windows (fichier .github non modifié) : à reclasser en témoin avec le flux',
  'tests/integration/mandat-s06-versions.test.ts': 'garde par l’aide sur le seul cas des .doc convertis (versions d’un ancien format, original gardé) ; absent du flux de recette Windows (fichier .github non modifié)',
  'tests/integration/modeles-d675-d678.test.ts': 'garde par l’aide sur le seul cas des pages de l’aperçu d’un modèle (D-675) ; absent du flux de recette Windows (fichier .github non modifié)',
  'tests/integration/mandat-b4-dossier-seance.test.ts': 'garde par l’aide sur le seul cas de la présentation jointe (PDF dérivé par Impress) ; les pièces PDF et images se projettent sans LibreOffice ; absent du flux de recette Windows (fichier .github non modifié)',
};
/** Témoins sans l'aide (liste fermée) : sonde du composant et aucun saut ni `return` sur une sonde ; ils échouent sans lui. */
const TEMOINS_SANS_AIDE: Record<string, string> = {
  'tests/integration/b1-visionneuse-api.test.ts': 'essai (f) « LibreOffice est présent sur ce poste (sinon cet essai échoue, il ne se saute pas) »',
};

/** Ce fichier cite des gardes (exemples du contrôle) : il n'est pas lui-même contrôlé. */
const CE_FICHIER = 'tests/unit/d228-exigence-composants.test.ts';
const fichiersEssais = () => ['tests/unit', 'tests/integration'].flatMap((d) => readdirSync(join(RACINE, d)).filter((n) => n.endsWith('.test.ts')).map((n) => `${d}/${n}`)).filter((f) => f !== CE_FICHIER).sort();
const aGardeLibreOffice = (texte: string) => SONDE.test(texte) && NOMME.test(texte) && (SAUT.test(texte) || retoursSurSonde(texte).length > 0);

/** Texte entre la parenthèse ouvrante d'indice `debut` et sa fermante (parenthèses équilibrées, chaînes non analysées). */
function entreParentheses(ligne: string, debut: number): string {
  let profondeur = 0;
  for (let i = debut; i < ligne.length; i++) {
    if (ligne[i] === '(') profondeur++;
    else if (ligne[i] === ')' && --profondeur === 0) return ligne.slice(debut + 1, i);
  }
  return ligne.slice(debut + 1);
}

/** Condition conforme : passe par exigerLibreOffice, ou par un nom défini avec lui, ou ne sonde pas LibreOffice. */
function conditionConforme(condition: string, lignes: string[]): boolean {
  const definition = (nom: string) => lignes.find((l) => new RegExp(`^\\s*(?:export\\s+)?(?:const|let|var)\\s+${nom}\\b\\s*=`).test(l)) ?? '';
  if (condition.includes('exigerLibreOffice(')) return true;
  const definitions = [...new Set(condition.match(/[A-Za-z_$][\w$]*/g) ?? [])].map(definition).filter(Boolean);
  if (definitions.some((d) => d.includes('exigerLibreOffice('))) return true;
  return !(BRUTE.test(condition) || definitions.some((d) => BRUTE.test(d)));
}

const SI_BLOC = /\bif \((.*)\)\s*\{\s*$/;
const ligneSuivante = (lignes: string[], i: number) => lignes.slice(i + 1).find((l) => l.trim() !== '')?.trim() ?? '';
const lignePrecedente = (lignes: string[], i: number) => lignes.slice(0, i).reverse().find((l) => l.trim() !== '') ?? '';

/**
 * `return` qui abandonne un essai sur une sonde brute de LibreOffice sans l'aide : `if (…) return;` sur une ligne, ou
 * `if (…) {` suivi de `return;` (contre-vérification de D-228 : forme de meetings-slide-deck avant D-228). Seul le
 * `return` sans valeur (ou `return <nom>.skip(…)`) abandonne un essai ; `return false` d'une sonde rend une valeur.
 */
const RETOUR_VIDE = /^return\s*(?:;|$|\/\/|undefined\b|[A-Za-z_$][\w$]*\.skip\()/;
function retoursSurSonde(texte: string): string[] {
  const lignes = texte.split('\n');
  const constats: string[] = [];
  lignes.forEach((ligne, i) => {
    const retour = /\bif \((.*)\)\s*(return\b.*)$/.exec(ligne);
    const bloc = SI_BLOC.exec(ligne);
    const condition = retour && RETOUR_VIDE.test(retour[2]!) ? retour[1]! : bloc && RETOUR_VIDE.test(ligneSuivante(lignes, i)) ? bloc[1]! : null;
    if (condition !== null && !conditionConforme(condition, lignes)) constats.push(`${i + 1}: ${ligne.trim().slice(0, 160)}`);
  });
  return constats;
}

/** Constructions qui ignorent un essai dans `texte` et non conformes : condition brute de LibreOffice sans l'aide. */
function gardesSansAide(texte: string): string[] {
  const lignes = texte.split('\n');
  const constats: string[] = retoursSurSonde(texte);
  lignes.forEach((ligne, i) => {
    // Garde sur deux lignes : `if (…) {` puis un saut.
    const bloc = SI_BLOC.exec(ligne);
    if (bloc && SAUT.test(ligneSuivante(lignes, i))) {
      if (!conditionConforme(bloc[1]!, lignes)) constats.push(`${i + 1}: ${ligne.trim().slice(0, 160)}`);
      return;
    }
    if (!SAUT.test(ligne)) return;
    let condition: string | null = null;
    const conditionnel = /\b(?:skipIf|runIf)\(/.exec(ligne);
    const contexte = /if \((.*)\)\s*(?:return\s+)?[A-Za-z_$][\w$]*\.skip\(/.exec(ligne);
    if (conditionnel) condition = entreParentheses(ligne, conditionnel.index + conditionnel[0].length - 1);
    else if (contexte) {
      // `if (…) return ctx.skip(…)` : déjà vu par retoursSurSonde.
      if (/\)\s*return\s/.test(ligne)) return;
      condition = contexte[1]!;
    }
    if (condition === null) {
      // Saut dans un bloc `if (…) {` ouvert à la ligne précédente : vu sur cette ligne-là.
      if (SI_BLOC.test(lignePrecedente(lignes, i))) return;
      // it.skip(…) sans condition : un essai LibreOffice ignoré d'avance l'est aussi sous l'exigence.
      if (NOMME.test(ligne)) constats.push(`${i + 1}: ${ligne.trim().slice(0, 160)}`);
      return;
    }
    if (!conditionConforme(condition, lignes)) constats.push(`${i + 1}: ${ligne.trim().slice(0, 160)}`);
  });
  return constats;
}

describe('D-228 (revue preuve-D228-R2) — chaque garde LibreOffice des essais passe par l’aide (texte contrôlé, rien n’est lancé)', () => {
  const avecGarde = fichiersEssais().filter((f) => aGardeLibreOffice(lire(f)));

  it('fichiers à garde LibreOffice : importent l’aide, sauf la liste fermée SANS_AIDE (motif écrit, exception encore valable)', () => {
    for (const [f, motif] of Object.entries(SANS_AIDE)) {
      expect(motif.length, f).toBeGreaterThan(20);
      expect(avecGarde, `exception périmée : ${f}`).toContain(f);
    }
    expect(avecGarde.filter((f) => !(f in SANS_AIDE) && !lire(f).includes(AIDE))).toEqual([]);
  });

  it('aucune construction qui ignore un essai sur une sonde brute de LibreOffice sans exigerLibreOffice (condition ou définition lue)', () => {
    const constats = avecGarde.filter((f) => !(f in SANS_AIDE)).flatMap((f) => gardesSansAide(lire(f)).map((c) => `${f}:${c}`));
    expect(constats).toEqual([]);
  });

  it('le contrôle voit la réécriture de la revue (garde sans l’aide), une définition sans l’aide et un essai ignoré d’avance ; il laisse passer les gardes conformes', () => {
    expect(gardesSansAide("    if (!(status.state === 'available' && !!status.path)) context.skip(`LibreOffice complet absent : ${status.detail}`);")).toHaveLength(1);
    expect(gardesSansAide("const available = version.status === 0 && /LibreOffice/i.test(version.stdout);\n  it.skipIf(!available)('x', () => {});")).toHaveLength(1);
    expect(gardesSansAide("const real = locateConverter().path ? await converterStatus(true) : null;\n  it.runIf(real !== null)('x', () => {});")).toHaveLength(1);
    expect(gardesSansAide("  it.skip('LibreOffice réel : conversion', () => {});")).toHaveLength(1);
    // Contre-vérification de D-228 : formes qui échappaient au contrôle — saut par un contexte nommé autrement
    // (`ctx.skip(`, déjà employé dans le dépôt), `return` en tête d'essai (forme de meetings-slide-deck avant D-228), garde
    // écrite sur deux lignes.
    expect(gardesSansAide("    if (!(status.state === 'available' && !!status.path)) ctx.skip('LibreOffice absent');")).toHaveLength(1);
    expect(gardesSansAide("    if (!(status.state === 'available' && !!status.path)) return;")).toHaveLength(1);
    expect(gardesSansAide("    if (!(status.state === 'available' && !!status.path)) return ctx.skip('LibreOffice absent');")).toHaveLength(1);
    expect(gardesSansAide("    if (!locateConverter().path) {\n      ctx.skip('LibreOffice absent');\n    }")).toHaveLength(1);
    expect(gardesSansAide("    if (!locateConverter().path) {\n      return;\n    }")).toHaveLength(1);
    expect(gardesSansAide("    if (!exigerLibreOffice(status.state === 'available', status.detail)) return;")).toEqual([]);
    expect(gardesSansAide("    if (!exigerLibreOffice(!!locateConverter().path, 'x')) {\n      ctx.skip('LibreOffice absent');\n    }")).toEqual([]);
    expect(gardesSansAide("    if (!entree) return;\n    if (r.code !== 0) {\n      return null;\n    }")).toEqual([]);
    expect(gardesSansAide("  if (!SOFFICE) return false;\n  if (!status.path) return status.detail;")).toEqual([]);
    expect(gardesSansAide("    if (!exigerLibreOffice(status.state === 'available' && !!status.path, status.detail)) context.skip('LibreOffice absent');")).toEqual([]);
    expect(gardesSansAide("const available = exigerLibreOffice(version.status === 0, 'x');\n  it.skipIf(!available)('x', () => {});")).toEqual([]);
    expect(gardesSansAide("  it.skipIf(process.platform === 'win32')('modes POSIX', () => {});\n  it.skipIf(linkRefusal !== null)('lien', () => {});")).toEqual([]);
  });

  it('gardes « Linux seulement » : liste fermée LINUX_SEULEMENT, motif écrit dans l’en-tête du fichier', () => {
    const linux = fichiersEssais().filter((f) => /\bonLinux && exigerLibreOffice\(/.test(lire(f)));
    expect(linux).toEqual(Object.keys(LINUX_SEULEMENT).sort());
    for (const f of linux) expect(lire(f).slice(0, 1500), f).toMatch(/Limité à Linux|Linux seulement/);
  });

  it('fichiers à garde LibreOffice = témoins gardés de la tâche « tests » + Linux seulement + exceptions, exactement (un fichier nouveau doit être classé)', () => {
    const libreoffice = TEMOINS_VITEST.find((t) => t.variable === EXIGER_LIBREOFFICE)!;
    const gardes = libreoffice.fichiers.filter((f) => avecGarde.includes(f));
    expect([...gardes, ...Object.keys(LINUX_SEULEMENT), ...Object.keys(SANS_AIDE), ...Object.keys(GARDES_NON_TEMOINS)].sort()).toEqual(avecGarde);
    for (const [f, motif] of Object.entries(GARDES_NON_TEMOINS)) {
      expect(motif.length, f).toBeGreaterThan(20);
      expect(libreoffice.fichiers, `${f} : garde faible comptée comme témoin`).not.toContain(f);
      expect(lire(f), f).toContain(AIDE);
    }
  });

  it('témoins de la tâche « tests » : chaque fichier existe, éprouve son composant sans pouvoir l’ignorer (garde par l’aide, ou aucun saut), et n’est pas limité à Linux', () => {
    expect(TEMOINS_VITEST.map((t) => t.variable)).toEqual([EXIGER_LIBREOFFICE, EXIGER_ONE_WASM]);
    for (const { variable, fichiers } of TEMOINS_VITEST) {
      const garde = variable === EXIGER_LIBREOFFICE ? 'exigerLibreOffice(' : 'exigerComposantOne(';
      expect(fichiers.length, variable).toBeGreaterThan(0);
      for (const f of fichiers) {
        const texte = lire(f);
        expect(texte, f).not.toMatch(/\bonLinux && exiger/);
        expect(f in LINUX_SEULEMENT || f in SANS_AIDE, f).toBe(false);
        if (texte.includes(AIDE)) expect(texte, f).toContain(garde);
        // Témoin sans l'aide (liste fermée TEMOINS_SANS_AIDE) : il sonde le composant et n'ignore aucun essai, ni par un saut
        // (toute forme `<nom>.skip(`, skipIf, runIf) ni par un `return` sur une sonde (ses essais réels échouent sans lui).
        else {
          expect(f in TEMOINS_SANS_AIDE, `${f} : témoin sans l’aide hors de la liste fermée`).toBe(true);
          expect([variable, SONDE.test(texte) && NOMME.test(texte), SAUT.test(texte), retoursSurSonde(texte)], f).toEqual([EXIGER_LIBREOFFICE, true, false, []]);
        }
      }
    }
  });

  it('parcours (tests/e2e) : chaque hasSoffice() rend annoterLibreOffice(exigerLibreOffice(…)) par son seul return ; l’annotation est posée quand LibreOffice est trouvé', () => {
    const fichiers = fichiersLibreOffice(RACINE);
    expect(fichiers.length).toBeGreaterThan(0);
    for (const f of fichiers) {
      const texte = lire(`tests/e2e/${f}`);
      expect(texte, f).toContain(AIDE);
      const corps = /\nfunction hasSoffice\(\): boolean \{\n([\s\S]*?)\n\}\n/.exec(texte)?.[1];
      expect(corps, `${f} : function hasSoffice(): boolean introuvable`).toBeDefined();
      expect(corps!.match(/\breturn\b/g), f).toHaveLength(1);
      expect(corps!.trim().split('\n').at(-1)!.trim(), f).toMatch(/^return annoterLibreOffice\(exigerLibreOffice\(/);
      expect(texte, f).toContain("function annoterLibreOffice(present: boolean): boolean {\n  if (present) test.info().annotations.push({ type: 'libreoffice', ");
      // Aucune autre sonde de LibreOffice ne décide d'un saut dans un parcours : la condition d'un test.skip (son premier
      // argument) qui sonde LibreOffice est hasSoffice().
      const conditions = texte.split('\n').flatMap((l) => /test\.skip\((.*?),\s*['"`]/.exec(l)?.[1] ?? []);
      for (const condition of conditions.filter((c) => /soffice|locateConverter|converterStatus/.test(c))) expect(condition, f).toBe('!hasSoffice()');
    }
  });
});
