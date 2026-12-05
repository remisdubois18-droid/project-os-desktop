// Recette Windows (D-227, point 3 ; D-228) : plan et contrôle de la seconde passe des parcours de bout en bout, jouée APRÈS
// l'installation de LibreOffice (la passe principale tourne sans lui). Bibliothèque sans effet à l'import ; la ligne de
// commande est scripts/windows/parcours-libreoffice.mjs.
//
// Pourquoi deux passes : sur l'application installée, PROJECT_OS_CONVERTER est ignoré (converter.ts, appIsPackaged) ;
// une fois LibreOffice installé, le produit le trouve toujours, et les parcours « sans LibreOffice » ne peuvent plus voir
// son absence. Ils sont donc joués par la passe principale, LibreOffice absent, comme au run 43643654092 ; les parcours
// qui exigent LibreOffice (test.skip(!hasSoffice()) ou branches if (hasSoffice())) le sont ici, avec lui, sous
// PROJECT_OS_REQUIRE_LIBREOFFICE=1 (tests/helpers/exigence-composants.mts : une garde hasSoffice() échoue au lieu de
// s'ignorer ou de prendre la branche « sans LibreOffice »).
//
// Fichiers retenus : ceux de tests/e2e dont le texte appelle hasSoffice() (repérés à chaque passe : un parcours ajouté y
// entre sans retouche). Parcours exclus : liste fermée ci-dessous, chacun avec son motif écrit au journal ; chaque titre
// doit exister exactement une fois, sinon la passe est refusée (liste périmée), jamais réduite en silence.
//
// Après la passe (D-228), le rapport JSON de Playwright (fichier) est relu : chaque parcours du plan doit y figurer une
// fois et avoir été joué ; un parcours ignoré n'est admis que s'il est dans la liste fermée AUTO_IGNORES, avec le motif
// exact de son test.skip et dans la situation dite (application installée) ; tout autre ignoré, tout parcours manquant
// ou en trop, un nombre joué différent du plan est un refus. Sans ce contrôle, un faux soffice en tête du PATH donnait
// « 7 passed, 4 skipped » et un code 0 (constaté le 2026-11-15 sous Linux). Revue de D-228 (preuve-D228-R2) : un parcours
// à branche (`if (hasSoffice())`, liste fermée A_BRANCHE) joué n'est admis que s'il porte l'annotation « libreoffice »,
// posée par hasSoffice() quand il trouve LibreOffice : la branche « sans LibreOffice » ne passe plus pour une preuve.
//
// Témoins de la suite Vitest (revue de D-228, preuve-D228-R1) : la tâche « tests » écrit le rapport JSON de Vitest, puis
// controlerTemoinsVitest le relit. Un composant exigé (variable d'exigence à « 1 », posée par l'étape qui l'a installé et
// contrôlé) doit avoir été éprouvé : chaque fichier témoin joué doit compter au moins un essai réussi et, hors répartition
// en parts, au moins un fichier témoin doit avoir été joué (une recette ciblée sans fichier témoin est refusée). Sans ce
// contrôle, une recette ciblée sur des fichiers « Linux seulement » était verte avec LibreOffice installé, exigé et jamais
// éprouvé.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ABSENCE = 'exige l’ABSENCE de LibreOffice (PROJECT_OS_CONVERTER=none, ignoré par l’application installée) : joué sans LibreOffice par la passe principale de cette tâche';

export const EXCLUS = Object.freeze([
  { titre: 'sans LibreOffice : présentation, Word et Excel disent quoi faire ; le PDF et l’image s’affichent quand même', motif: ABSENCE },
  { titre: 'sans LibreOffice : le Word généré dit quoi faire ; le PDF et l’image s’affichent quand même', motif: ABSENCE },
  { titre: 'diapositives : sans convertisseur, message clair et « Ouvrir le .pptx »', motif: ABSENCE },
  {
    titre: 'cas réel sans la variable : LibreOffice absent de tous les dossiers cherchés (à lancer avec B1_SANS_LIBREOFFICE=1, soffice déplacé par le script)',
    motif: 'exige l’ABSENCE de LibreOffice de tous les dossiers cherchés et B1_SANS_LIBREOFFICE=1, posée par le script qui déplace soffice : ni l’une ni l’autre dans cette passe (LibreOffice installé) ; non joué ici, jamais compté comme réussi',
  },
]);

/**
 * Parcours du plan dont l'ignoré est admis, liste fermée : titre exact, motif exact de son `test.skip` (annotation du
 * rapport) et situation où il l'est. `installee` : seulement sur l'application installée (PROJECT_OS_E2E_EXECUTABLE posée).
 */
export const AUTO_IGNORES = Object.freeze([
  {
    titre: 'LibreOffice installé pendant que l’application tourne : « Vérifier de nouveau » et la visionneuse reprend, sans redémarrer',
    annotation: 'application installée : PROJECT_OS_CONVERTER y est ignoré (SEC-A-2), le départ « LibreOffice pas encore installé » ne peut pas y être posé',
    situation: 'installee',
    motif: 'part d’un PROJECT_OS_CONVERTER que l’application installée ignore : joué et exigé sur les sources (tâche e2e-sources), ignoré avec ce motif sur l’application installée seulement',
  },
]);

/** Annotation posée par hasSoffice() des parcours quand LibreOffice est trouvé (type de l'annotation Playwright). */
export const ANNOTATION_LIBREOFFICE = 'libreoffice';

/**
 * Parcours du plan à branche : `if (hasSoffice())` choisit entre la branche LibreOffice et la branche « sans LibreOffice »,
 * et le statut du parcours ne dit pas laquelle a été prise. Liste fermée : chaque titre doit figurer une fois au plan
 * (sinon liste périmée, refus), et chacun, joué, doit porter l'annotation ANNOTATION_LIBREOFFICE.
 */
export const A_BRANCHE = Object.freeze([
  { titre: 'modèle d’exemple : carte, ajout en un geste, génération, « Voir », la carte disparaît une fois le modèle publié' },
  { titre: 'parcours complet d’une personne seule : espace → projet → PDF → « Voir » → modèle d’exemple → document → « Voir » → relance' },
]);

const LOCATION = /^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*\.spec\.ts:[1-9][0-9]*$/;

/** Fichiers de tests/e2e (noms relatifs, triés) qui appellent hasSoffice(). */
export function fichiersLibreOffice(racine) {
  const dossier = join(racine, 'tests/e2e');
  return readdirSync(dossier).filter((nom) => nom.endsWith('.spec.ts') && /\bhasSoffice\(\)/.test(readFileSync(join(dossier, nom), 'utf8'))).sort();
}

/** Toutes les fiches (spec) d'une liste ou d'un rapport JSON de Playwright, dans l'ordre. */
function fiches(liste) {
  const specs = [];
  const parcourir = (suite) => { for (const spec of suite?.specs ?? []) specs.push(spec); for (const s of suite?.suites ?? []) parcourir(s); };
  for (const suite of liste?.suites ?? []) parcourir(suite);
  return specs;
}
const emplacement = (spec) => `${String(spec.file).replace(/\\/g, '/')}:${spec.line}`;
const borne = (texte) => String(texte).slice(0, 200);
const premiereLigne = (e) => String(e?.message ?? e).split('\n')[0].slice(0, 200);

/**
 * Plan à partir de la liste JSON de Playwright (`playwright test <fichiers> --list --reporter=json`) : emplacements
 * `fichier:ligne` à jouer (sans doublon), parcours attendus (emplacement et titre, un par parcours), exclus trouvés,
 * exclus introuvables ou en double, anomalies. Le plan n'est valide que si `manquants` et `anomalies` sont vides et
 * `jouer` ne l'est pas. Un emplacement à jouer qui est aussi celui d'un exclu (deux parcours déclarés sur la même ligne)
 * est une anomalie : Playwright jouerait l'exclu avec lui. Un parcours joué par plusieurs projets Playwright aussi (le
 * contrôle du rapport compte un parcours par fiche).
 */
export function planParcours(liste, exclus = EXCLUS, aBranche = A_BRANCHE) {
  const specs = fiches(liste);
  const anomalies = (liste?.errors ?? []).map((e) => `erreur de chargement : ${premiereLigne(e)}`);
  const jouer = [], attendus = [], trouves = [], manquants = [];
  for (const { titre } of exclus) {
    const n = specs.filter((s) => s.title === titre).length;
    if (n !== 1) manquants.push(`${titre} (${n} trouvé(s), 1 attendu)`);
  }
  for (const { titre } of aBranche) {
    const n = specs.filter((s) => s.title === titre).length;
    if (n !== 1) manquants.push(`parcours à branche ${titre} (${n} trouvé(s), 1 attendu)`);
    if (exclus.some((e) => e.titre === titre)) anomalies.push(`parcours à branche aussi exclu : ${borne(titre)}`);
  }
  for (const spec of specs) {
    const location = emplacement(spec);
    if (Array.isArray(spec.tests) && spec.tests.length > 1) anomalies.push(`parcours joué par ${spec.tests.length} projets Playwright (un seul attendu) : ${borne(location)}`);
    const exclu = exclus.find((e) => e.titre === spec.title);
    if (exclu) { trouves.push({ location, titre: spec.title, motif: exclu.motif }); continue; }
    if (!LOCATION.test(location)) { anomalies.push(`emplacement inattendu : ${borne(location)}`); continue; }
    attendus.push({ location, titre: spec.title });
    if (!jouer.includes(location)) jouer.push(location);
  }
  for (const location of jouer) {
    for (const e of trouves.filter((t) => t.location === location)) anomalies.push(`emplacement à jouer partagé avec un parcours exclu : ${location} (« ${borne(e.titre)} » serait joué avec lui)`);
  }
  if (jouer.length === 0) anomalies.push('aucun parcours à jouer');
  return { jouer, attendus, exclus: trouves, manquants, anomalies };
}

/**
 * Contrôle du rapport JSON de Playwright écrit par la passe (PLAYWRIGHT_JSON_OUTPUT_FILE, `--add-reporter=json`) au regard
 * du plan. `installee` : la passe joue l'application installée (PROJECT_OS_E2E_EXECUTABLE). Rend les parcours joués (quelle
 * que soit leur issue : les échecs font déjà échouer Playwright), les ignorés admis (AUTO_IGNORES), les ignorés refusés et
 * les refus : ignoré hors liste, parcours du plan absent du rapport ou en double, parcours hors plan, nombre joué différent
 * du plan, erreur globale du rapport. La passe n'est acceptée que si `refus` est vide.
 */
export function controlerRapport(rapport, plan, { installee = false, autoIgnores = AUTO_IGNORES, aBranche = A_BRANCHE } = {}) {
  const refus = (rapport?.errors ?? []).map((e) => `erreur de la passe : ${premiereLigne(e)}`);
  const joues = [], admis = [], ignores = [];
  const vus = new Map();
  const annotations = (test) => [...(test.annotations ?? []), ...(test.results ?? []).flatMap((r) => r.annotations ?? [])];
  for (const spec of fiches(rapport)) {
    const location = emplacement(spec);
    if (!plan.attendus.some((a) => a.location === location && a.titre === spec.title)) {
      refus.push(`parcours hors du plan dans le rapport : ${borne(location)} « ${borne(spec.title)} »`);
      continue;
    }
    const cle = `${location}\u0000${spec.title}`;
    vus.set(cle, (vus.get(cle) ?? 0) + 1);
    for (const test of spec.tests ?? []) {
      if (test.status !== 'skipped') {
        const vuLibreOffice = annotations(test).some((a) => a?.type === ANNOTATION_LIBREOFFICE);
        joues.push({ location, titre: spec.title, statut: test.status, libreoffice: vuLibreOffice });
        if (!vuLibreOffice && aBranche.some((b) => b.titre === spec.title)) refus.push(`parcours à branche joué sans l’annotation « ${ANNOTATION_LIBREOFFICE} » (branche « sans LibreOffice » prise, ou hasSoffice() réécrit sans elle) : ${location} « ${borne(spec.title)} »`);
        continue;
      }
      const motifs = annotations(test).filter((a) => a?.type === 'skip').map((a) => String(a.description ?? ''));
      const regle = autoIgnores.find((r) => r.titre === spec.title && motifs.includes(r.annotation) && (r.situation !== 'installee' || installee));
      if (regle) admis.push({ location, titre: spec.title, motif: regle.motif });
      else ignores.push({ location, titre: spec.title, motif: motifs[0] || '(aucun motif : parcours non lancé, arrêt global ou ignoré d’avance)' });
    }
  }
  for (const a of plan.attendus) {
    const n = vus.get(`${a.location}\u0000${a.titre}`) ?? 0;
    if (n !== 1) refus.push(`parcours du plan ${n === 0 ? 'absent du rapport' : `présent ${n} fois`} : ${a.location} « ${borne(a.titre)} »`);
  }
  for (const i of ignores) refus.push(`parcours ignoré hors de la liste fermée : ${i.location} « ${borne(i.titre)} » : ${borne(i.motif)}`);
  const attendusJoues = plan.attendus.length - admis.length;
  if (joues.length !== attendusJoues) refus.push(`nombre joué différent du plan : ${joues.length} joué(s), ${attendusJoues} attendu(s) (${plan.attendus.length} au plan, ${admis.length} ignoré(s) admis)`);
  return { joues, admis, ignores, refus };
}

/**
 * Fichiers témoins de la suite Vitest, par composant exigé (liste fermée, revue de D-228 preuve-D228-R1). Un témoin tourne
 * sur toute plate-forme et éprouve réellement le composant (conversion par LibreOffice, lecture par le module OneNote) ;
 * ses essais du composant ne peuvent pas s'ignorer sous l'exigence : gardés par l'aide `tests/helpers/exigence-composants.mts`
 * (échec au lieu d'ignoré), ou sans aucune garde (b1-visionneuse-api, essai (f) : échoue sans LibreOffice).
 * `tests/unit/d228-exigence-composants.test.ts` contrôle chaque témoin (existe, garde ou aucun saut, pas limité à Linux).
 * Hors liste à dessein : formats-libreoffice et b2-emplacements-accents (Linux seulement, motifs écrits dans leur en-tête).
 * Hors liste aussi : a2-ajout-document, dont l'essai réel accepte une conversion refusée (contre-vérification de D-228 :
 * un LibreOffice qui répond à --version sans rien convertir le passe) ; il garde l'aide mais ne compte pas comme preuve.
 */
export const TEMOINS_VITEST = Object.freeze([
  {
    variable: 'PROJECT_OS_REQUIRE_LIBREOFFICE',
    composant: 'LibreOffice',
    fichiers: Object.freeze([
      'tests/integration/b1-visionneuse-api.test.ts',
      'tests/integration/cr-modele-rendu.test.ts',
      'tests/integration/documents-xlsb.test.ts',
      'tests/integration/formats-office-export.test.ts',
      'tests/integration/formats-publisher.test.ts',
      'tests/integration/meetings-slide-deck.test.ts',
      'tests/unit/formats-conversion.test.ts',
      'tests/unit/formats-plat.test.ts',
    ]),
  },
  {
    variable: 'PROJECT_OS_REQUIRE_ONE_WASM',
    composant: 'le composant OneNote WebAssembly',
    fichiers: Object.freeze(['tests/unit/one-wasm-component.test.ts']),
  },
]);

/**
 * Contrôle du rapport JSON de Vitest (`--reporter=json --outputFile.json=<fichier>`) au regard des composants exigés par
 * `env` (variable à « 1 » ; absente ou vide : non exigé, dit au journal, rien de prouvé ; autre valeur : refus). `enParts` :
 * la part ne joue qu'une partie de la suite complète (vitest --shard) : un témoin absent de la part y est éprouvé par une
 * autre part (la répartition de Vitest distribue tous les fichiers) ; sinon (une seule part, recette ciblée comprise) au
 * moins un témoin doit avoir été joué. Chaque témoin joué doit compter au moins un essai réussi. Rend les lignes du journal
 * et les refus ; la part n'est acceptée que si `refus` est vide.
 */
export function controlerTemoinsVitest(rapport, { racine, env = process.env, enParts = false, temoins = TEMOINS_VITEST } = {}) {
  const lignes = [], refus = [];
  const reussis = new Map();
  if (rapport !== undefined && rapport !== null) {
    for (const fichier of rapport.testResults ?? []) {
      const nom = relative(racine, String(fichier?.name ?? '')).replace(/\\/g, '/');
      const n = (fichier?.assertionResults ?? []).filter((a) => a?.status === 'passed').length;
      reussis.set(nom, (reussis.get(nom) ?? 0) + n);
    }
  }
  for (const { variable, composant, fichiers } of temoins) {
    const valeur = env[variable];
    if (valeur === undefined || valeur === '') {
      lignes.push(`${composant} non exigé (${variable} absente : composant non préparé ou en échec) : non éprouvé par cette part, jamais compté comme une preuve`);
      continue;
    }
    if (valeur !== '1') { refus.push(`${variable} vaut « 1 » ou est absente (reçu ${JSON.stringify(String(valeur).slice(0, 40))})`); continue; }
    if (rapport === undefined || rapport === null) { refus.push(`${composant} exigé (${variable}=1) : rapport JSON de Vitest absent ou illisible, rien n’est prouvé`); continue; }
    const joues = fichiers.filter((f) => reussis.has(f));
    for (const f of joues) if (reussis.get(f) === 0) refus.push(`${composant} exigé (${variable}=1) mais non éprouvé par ${f} : aucun essai réussi (tous ignorés, en échec ou non chargés)`);
    if (joues.length === 0) {
      if (enParts) lignes.push(`${composant} exigé : aucun fichier témoin dans cette part, éprouvé par une autre part de la suite complète (${fichiers.join(', ')})`);
      else refus.push(`${composant} exigé (${variable}=1 : installé et contrôlé) mais non éprouvé : aucun fichier témoin joué ; une recette ciblée (vitest_files) doit en contenir au moins un : ${fichiers.join(', ')}`);
      continue;
    }
    // Journal : seuls les témoins qui ont réussi au moins un essai sont dits « éprouvé » (un témoin refusé n'y figure pas).
    const eprouves = joues.filter((f) => reussis.get(f) > 0);
    if (eprouves.length > 0) lignes.push(`${composant} éprouvé : ${eprouves.map((f) => `${f} (${reussis.get(f)} essai(s) réussi(s))`).join(', ')}`);
  }
  return { lignes, refus };
}

/**
 * Ligne de commande de la tâche « tests » (pwsh, après Vitest) : `node --input-type=module -e "…temoinsVitestEnLigne()…"`.
 * Lit VITEST_RAPPORT (chemin du rapport JSON) et VITEST_PARTS ; écrit chaque ligne et chaque refus au journal ; rend 0 ou 1.
 */
export function temoinsVitestEnLigne({ env = process.env, racine = process.cwd(), ecrire = (l) => console.log(l) } = {}) {
  let rapport;
  try {
    rapport = JSON.parse(readFileSync(String(env.VITEST_RAPPORT ?? ''), 'utf8'));
  } catch (e) {
    ecrire(`[recette] rapport JSON de Vitest absent ou illisible (${String(e?.code ?? e?.message ?? e).slice(0, 120)})`);
  }
  const { lignes, refus } = controlerTemoinsVitest(rapport, { racine, env, enParts: String(env.VITEST_PARTS ?? '1') !== '1' });
  for (const l of lignes) ecrire(`[recette] ${l}`);
  for (const r of refus) ecrire(`[recette] REFUSÉ : ${r}`);
  ecrire(`[recette] témoins des composants exigés : ${refus.length === 0 ? 'accepté' : `${refus.length} refus`}`);
  return refus.length === 0 ? 0 : 1;
}
