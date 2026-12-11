/**
 * ONGLETS-PLUS, étape 1 (D-260) — garde statique : un e2e n'ouvre ni ne liste un onglet de la barre du projet que par
 * l'aide commune `tests/e2e/helpers/onglets-projet.ts` (`ongletProjet`, `ongletsProjet`).
 *
 * Refusés dans `tests/e2e/**`, `tests/fixtures/**` et `tests/qualite/**` (tâche 79) hors de l'aide :
 *  - `getByRole('tablist', { name: 'Rubriques du projet' })` (accès direct à la barre, aide locale `tab(…)` comprise) ;
 *  - `.tab-group-label` (intitulés de famille lus directement) ;
 *  - `getByRole('tab', { name: <libellé d'un onglet du projet> })`, nom écrit en chaîne ou en expression régulière ;
 *  - `getByRole('tab', { name })` dont le nom est un identifiant, un abrégé ou un gabarit (« nom en variable ») : la garde
 *    ne peut pas lire le libellé, l'accès est refusé quelle que soit la barre (relance 1, bloquant B1) ;
 *  - une aide locale qui renvoie `getByRole('tab', …)` (fonction fléchée ou `function` sur la même ligne) ;
 *  - le sélecteur CSS `[role="tab"]` (ou `[role=tab]`) ;
 *  - les accès par position ou par attribut, qui contournent le nom lu (relance 2, important I1) : `[data-tab`,
 *    `[role="tablist"]` (ou `[role=tablist]`) et `getByRole('tablist')` sans nom ;
 *  - `ongletProjet(page, '<libellé>')` avec un libellé connu d'une autre barre (`LIBELLES_AUTRES_BARRES`, liste écrite et
 *    bornée) : l'aide ne cherche que dans « Rubriques du projet » (relance 2, bloquant B1).
 * Les formes « nom en variable », aide locale, `[role="tab"]`, `[data-tab`, `[role="tablist"]` et `tablist` sans nom visent
 * toute barre : un usage légitime ailleurs (Studio, clavier, relevé de page) passe par `EXCEPTIONS`, borné par son nombre
 * exact d'occurrences dans le fichier.
 * Admis : l'assertion de l'onglet **ouvert** (`selected: true` dans le même `getByRole`, ou
 * `toHaveAttribute('aria-selected', 'true')` sur la même ligne) — l'onglet ouvert reste toujours visible dans la barre,
 * menu « Plus » ou non (fiche ONGLETS-PLUS, étape 2, priorité 1), et un clic ôterait la preuve d'un lien direct.
 *
 * Les libellés suivent le code, sans liste recopiée : onglets de modules lus dans les déclarations `projectTabs` de
 * `src/renderer/features/<module>/index.tsx`, onglets propres à l'écran lus dans `projectNavAdapter.ts`, vues de toutes
 * les méthodes fournies (`BUILTIN_METHODS`, `METHOD_LIBRARY`). Un libellé pris dans une autre barre (réunion, Studio,
 * portefeuille…) passe par `EXCEPTIONS`, chaque entrée avec son fichier, son nombre exact d'occurrences et sa raison.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';

const RACINE = join(__dirname, '..', '..');
/** Dossiers lus (tâche 79) : les essais e2e, leurs données d'essai (aides de `tests/fixtures`) et la suite qualité. */
const DOSSIERS = ['e2e', 'fixtures', 'qualite'].map((d) => join(RACINE, 'tests', d));
const AIDE = 'tests/e2e/helpers/onglets-projet.ts';

/* ------------------------------------------------------------------ libellés des onglets du projet, lus dans le code */

/** Valeur d'une constante en chaîne déclarée dans un fichier du dossier du module ; erreur si introuvable. */
function constanteDuModule(dossier: string, nom: string): string {
  for (const f of readdirSync(dossier)) {
    if (!/\.tsx?$/.test(f)) continue;
    const m = new RegExp(`export const ${nom}\\s*=\\s*(['"])(.*?)\\1`).exec(readFileSync(join(dossier, f), 'utf8'));
    if (m) return m[2]!;
  }
  throw new Error(`Libellé d'onglet ${nom} introuvable dans ${dossier}`);
}

/** Libellés des onglets de modules : chaque `label: '…'` du tableau `projectTabs: [ … ]` d'un module d'interface. */
export function libellesModules(): { module: string; libelles: string[]; entrees: number }[] {
  const dossier = join(RACINE, 'src', 'renderer', 'features');
  const sortie: { module: string; libelles: string[]; entrees: number }[] = [];
  for (const module of readdirSync(dossier).sort()) {
    const fichier = join(dossier, module, 'index.tsx');
    let source: string;
    try {
      source = readFileSync(fichier, 'utf8');
    } catch {
      continue;
    }
    const debut = source.indexOf('projectTabs:');
    if (debut < 0) continue;
    const ouvre = source.indexOf('[', debut);
    let profondeur = 0;
    let fin = ouvre;
    for (; fin < source.length; fin++) {
      if (source[fin] === '[') profondeur++;
      if (source[fin] === ']' && --profondeur === 0) break;
    }
    const bloc = source.slice(ouvre, fin + 1);
    // Libellé en chaîne, ou constante `export const NOM = '…'` d'un fichier du même module (ex. `RESOURCES_TAB_LABEL`).
    const libelles = [...bloc.matchAll(/\blabel:\s*(?:(['"])(.*?)\1|([A-Z][A-Z0-9_]*)\b)/g)].map((m) => m[2] ?? constanteDuModule(join(dossier, module), m[3]!));
    // Une entrée d'onglet porte toujours une clé : sert à vérifier qu'aucun libellé n'échappe à la lecture.
    const entrees = [...bloc.matchAll(/\bkey:/g)].length;
    sortie.push({ module, libelles, entrees });
  }
  return sortie;
}

/** Libellés des onglets propres à l'écran (`push(famille, { key, label })` de `projectNavGroups`). */
export function libellesEcran(): string[] {
  const source = readFileSync(join(RACINE, 'src', 'renderer', 'features', 'projects', 'projectNavAdapter.ts'), 'utf8');
  return [...source.matchAll(/push\('[^']+',\s*\{\s*key:\s*'[^']+',\s*label:\s*'([^']+)'\s*\}\)/g)].map((m) => m[1]!);
}

/** Libellés des vues de toutes les méthodes fournies (une vue devient un onglet `view:<clé>` du projet). */
export function libellesVues(): string[] {
  return [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => e.definition)].flatMap((d) => d.views.map((v) => v.label));
}

export function libellesProjet(): Set<string> {
  return new Set([...libellesModules().flatMap((m) => m.libelles), ...libellesEcran(), ...libellesVues()]);
}

/* ------------------------------------------------------------------ libellés des autres barres (liste écrite) */

/**
 * Libellés d'onglets d'**autres** barres que celle du projet, relevés dans le code le 2026-11-20 (relance 2) : liste
 * écrite et bornée, chaque entrée avec le fichier où le libellé est écrit (un essai vérifie qu'il y est encore et qu'il
 * n'est pas devenu un onglet du projet). Passé à `ongletProjet`, un de ces libellés est refusé : l'aide ne trouverait
 * jamais l'onglet. Les libellés partagés avec la barre du projet (« Tableau de bord » du Studio, « Dépendances » du
 * portefeuille, « Cartes » de l'essai d'une méthode, « Propositions » de la réunion) ne sont pas dans la liste : la garde
 * ne peut pas les départager ; l'aide échoue alors vite et nommément (15 s, message « L'aide ne sert qu'à la barre du
 * projet »), et leurs clics directs passent par `EXCEPTIONS`.
 */
export const LIBELLES_AUTRES_BARRES: readonly { libelle: string; fichier: string; barre: string }[] = [
  // Studio, réglages détaillés de l'éditeur de méthode (`ONGLETS`, `DraftEditor.tsx` l. 54-65).
  ...['Général', 'Champs du projet', 'Vues', 'Étapes', 'Règles de la méthode', 'Modules', 'Simulation'].map((libelle) => ({ libelle, fichier: 'src/renderer/features/studio/DraftEditor.tsx', barre: 'Studio, réglages de l’éditeur de méthode' })),
  // Mêmes réglages, libellés pris dans `MOTS` (`MOTS.elementTypes`, `MOTS.steps`).
  ...['Types d’éléments', 'Statuts'].map((libelle) => ({ libelle, fichier: 'src/renderer/features/studio/mots-methodes.ts', barre: 'Studio, réglages de l’éditeur de méthode' })),
  { libelle: 'Scénarios', fichier: 'src/renderer/features/studio/TrialPanel.tsx', barre: 'Studio, essai d’une méthode' },
  ...['Indicateurs', 'Charge partagée', 'Feuille de route', 'Priorités'].map((libelle) => ({ libelle, fichier: 'src/renderer/features/portfolio/PortfolioPage.tsx', barre: 'Portefeuille' })),
  ...['Registre et carte', 'Matrice RACI', 'Plan de communication'].map((libelle) => ({ libelle, fichier: 'src/renderer/features/stakeholders/StakeholdersTab.tsx', barre: 'Sous-onglets de « Parties prenantes »' })),
  ...['Préparation', 'Tenue', 'Compte rendu'].map((libelle) => ({ libelle, fichier: 'src/renderer/features/meetings/MeetingView.tsx', barre: 'Réunion' })),
  ...['Mes permissions', 'Comptes', 'Rôles', 'Attributions', 'Aperçu des permissions'].map((libelle) => ({ libelle, fichier: 'src/renderer/features/access/MembersPage.tsx', barre: 'Comptes et droits' })),
  ...['Pour commencer', 'Les fonctions principales', 'Comprendre les champs', 'État de vérification'].map((libelle) => ({ libelle, fichier: 'src/renderer/features/help/HelpPage.tsx', barre: 'Aide' })),
  ...['Faire de cet espace un espace d’équipe', 'Rejoindre une équipe'].map((libelle) => ({ libelle, fichier: 'src/renderer/features/team-setup/TeamSetupPage.tsx', barre: 'Espace d’équipe' })),
];

const AUTRES_BARRES: ReadonlySet<string> = new Set(LIBELLES_AUTRES_BARRES.map((e) => e.libelle));

/* ------------------------------------------------------------------ exceptions écrites */

interface Exception {
  fichier: string;
  /** Libellé d'onglet (règle « tab ») ou motif refusé (`Rubriques du projet`, `.tab-group-label`). */
  motif: string;
  /** Nombre exact d'occurrences admises dans le fichier. */
  nombre: number;
  raison: string;
}

/** Libellés d'onglets du projet employés dans une autre barre : chaque entrée dit où, combien et pourquoi. */
export const EXCEPTIONS: readonly Exception[] = [
  { fichier: 'tests/e2e/dashboard.spec.ts', motif: 'Tableau de bord', nombre: 1, raison: 'Studio : onglet « Tableau de bord » de l’éditeur de méthode (`DraftEditor.tsx`, « Parties de la méthode »), pas la barre du projet.' },
  { fichier: 'tests/e2e/portfolio.spec.ts', motif: 'Dépendances', nombre: 1, raison: 'Portefeuille : onglet « Dépendances » de l’écran du portefeuille (`PortfolioPage.tsx`), juste après sa capture ; les autres « Dépendances » du fichier sont celles du projet, adaptées.' },
  { fichier: 'tests/e2e/meetings.spec.ts', motif: 'Propositions', nombre: 5, raison: 'Réunion : étape « Propositions (N en attente) » de la barre de la réunion (`MeetingView.tsx`, `TabGroups`), hors mission.' },
  { fichier: 'tests/e2e/w3-1-parcours-sans-ia.spec.ts', motif: 'Propositions', nombre: 1, raison: 'Réunion : étape « Propositions » de la barre de la réunion (`MeetingView.tsx`), hors mission.' },
  { fichier: 'tests/e2e/w3-3-reunion-assistee.spec.ts', motif: 'Propositions', nombre: 2, raison: 'Réunion : étape « Propositions (N en attente) » de la barre de la réunion (`MeetingView.tsx`), hors mission.' },
  { fichier: 'tests/e2e/sm23-essai-scenarios.spec.ts', motif: 'Cartes', nombre: 1, raison: 'Studio : onglet « Cartes » de l’essai d’une méthode (`TrialPanel.tsx`), pas la barre du projet.' },
  { fichier: 'tests/e2e/sm30-tests-a-e.spec.ts', motif: 'Cartes', nombre: 1, raison: 'Studio : onglet « Cartes » de l’essai d’une méthode (`TrialPanel.tsx`), pas la barre du projet.' },
  { fichier: 'tests/e2e/w3-2-methode-personnalisee.spec.ts', motif: 'Cartes', nombre: 1, raison: 'Studio : onglet « Cartes » de l’essai d’une méthode (`TrialPanel.tsx`), pas la barre du projet.' },
  { fichier: 'tests/e2e/ux-mon-travail-liste.spec.ts', motif: '.tab-group-label', nombre: 1, raison: 'Réunion : intitulés Avant / Pendant / Après de la barre de la réunion (`MeetingView.tsx`, `TabGroups`), fiche ONGLETS-PLUS « hors mission ».' },
  { fichier: 'tests/e2e/sm09-frise-etapes.spec.ts', motif: 'liste des onglets', nombre: 1, raison: 'Studio : liste « Parties de la méthode » de l’éditeur (`DraftEditor.tsx`), pas la barre du projet.' },
  { fichier: 'tests/e2e/bao17-feuille-de-route.spec.ts', motif: 'liste des onglets', nombre: 1, raison: 'Portefeuille : liste des onglets de l’écran du portefeuille (`PortfolioPage.tsx`), pas la barre du projet.' },
  { fichier: 'tests/e2e/portfolio-export-vsdx.spec.ts', motif: 'Dépendances', nombre: 1, raison: 'Portefeuille : onglet « Dépendances » de l’écran du portefeuille (`PortfolioPage.tsx`), après le bouton « Portefeuille » ; les deux autres « Dépendances » du fichier sont celles du projet, adaptées.' },
  { fichier: 'tests/e2e/ux-garde-sortie.spec.ts', motif: 'Actions', nombre: 2, raison: 'Garde UI-02 : le clic doit ouvrir la fenêtre « saisie non enregistrée » sans changer d’onglet ; `ongletProjet` attend l’onglet ouvert et ne convient pas. Étape 2 : « Actions » reste visible (vue de travail, priorité 3).' },
  { fichier: 'tests/e2e/sm29-accessibilite.spec.ts', motif: '[role="tab"]', nombre: 1, raison: 'Clavier (aide `onglet`, l. 72-80) : Tab doit arriver sur l’onglet actif (`[role="tab"][tabindex="0"]`) de `getByRole(\'tablist\').first()`, puis les flèches mènent à l’onglet ; c’est la navigation au clavier qui est essayée (UI-04), un clic par `ongletProjet` la retirerait.' },
  { fichier: 'tests/e2e/sm29-accessibilite.spec.ts', motif: 'nom en variable', nombre: 2, raison: 'Clavier (aide `onglet`, l. 76 : l’onglet visé a-t-il le focus ?) et Studio (l. 252 : onglets « Général »… « Simulation » des réglages détaillés de l’éditeur de méthode, `DraftEditor.tsx`), pas la barre du projet.' },
  { fichier: 'tests/e2e/sm29-petit-ecran.spec.ts', motif: 'nom en variable', nombre: 1, raison: 'Studio : boucle sur les onglets des réglages détaillés de l’éditeur de méthode (`ONGLETS`, `DraftEditor.tsx`), pas la barre du projet.' },
  { fichier: 'tests/e2e/sm09-frise-etapes.spec.ts', motif: 'nom en variable', nombre: 1, raison: 'Studio : boucle sur la liste « Parties de la méthode » de l’éditeur (`DraftEditor.tsx`), pas la barre du projet.' },
  { fichier: 'tests/e2e/helpers/sm29-releves.ts', motif: '[role="tab"]', nombre: 1, raison: 'Relevé d’accessibilité de toute la page (`querySelectorAll` des contrôles, l. 116) : lit les onglets de toutes les barres sans en ouvrir ni en lister un du projet.' },
  { fichier: 'tests/e2e/sm29-accessibilite.spec.ts', motif: 'tablist sans nom', nombre: 1, raison: 'Clavier (aide `onglet`, l. 73) : `getByRole(\'tablist\').first()` est la barre que Tab atteint la première ; même essai au clavier (UI-04) que l’exception `[role="tab"]` ci-dessus.' },
  { fichier: 'tests/e2e/ux-garde-sortie.spec.ts', motif: '[role="tablist"]', nombre: 3, raison: 'Essai au clavier de la barre du projet (UI-04, l. 100-116) : premier, deuxième et dernier onglet par position (`.first()`, `.nth(1)`, `.last()`), flèche droite, Entrée, Fin, `tabindex` et panneau relié (`tabpanel`) ; c’est la navigation au clavier qui est essayée, `ongletProjet` la retirerait. Étape 2 (revu, D-262) : `.first()`, `.nth(1)` et `.last()` désignent les onglets visibles (la liste ne contient qu’eux ; les copies de mesure n’ont ni rôle ni `data-tab`), Fin va au dernier visible, comme l’essai l’attend.' },
  { fichier: 'tests/e2e/ux-garde-sortie.spec.ts', motif: '[data-tab', nombre: 3, raison: 'Mêmes trois lignes que `[role="tablist"]` ci-dessus (`[role="tablist"] [data-tab]`, l. 102, 103 et 112) : essai au clavier (UI-04), borné à ces lignes.' },
  { fichier: 'tests/qualite/parcours3-reunion-assistee.spec.ts', motif: 'Propositions', nombre: 2, raison: 'Réunion : étape « Propositions (N en attente) » de la barre de la réunion ouverte (`r1`, `MeetingView.tsx`), hors mission.' },
  { fichier: 'tests/e2e/providers-meeting-source.spec.ts', motif: 'Propositions', nombre: 1, raison: 'Réunion : étape « Propositions » de la barre de la réunion ouverte (`r1`, `MeetingView.tsx`), hors mission.' },
  { fichier: 'tests/e2e/mandat-b4-dossier-seance.spec.ts', motif: 'Propositions', nombre: 1, raison: 'Réunion : étape « Propositions » de la barre de la réunion ouverte (`r2`, `MeetingView.tsx`), où se lit la version présentée (mandat D-288, B-4).' },
  { fichier: 'tests/e2e/mandat-r2-source.spec.ts', motif: 'Propositions', nombre: 1, raison: 'Réunion : étape « Propositions » de la barre de la réunion ouverte (`r1`, `MeetingView.tsx`), pas la barre du projet ; s’y lit la source d’une proposition (mandat D-288, r2-source, CH-357).' },
  { fichier: 'tests/e2e/mandat-atelier-exigence.spec.ts', motif: 'Propositions', nombre: 1, raison: 'Réunion : étape « Propositions » de la barre de la réunion ouverte (`MeetingView.tsx`), pas la barre du projet ; s’y accepte la proposition d’exigence (mandat D-288, atelier-exigence, CH-377).' },
  { fichier: 'tests/e2e/mandat-x-t-atelier.spec.ts', motif: 'Propositions', nombre: 1, raison: 'Réunion : étape « Propositions » de la barre de la réunion ouverte (`MeetingView.tsx`), pas la barre du projet ; la proposition de l’atelier y est acceptée (mandat D-288, x-t-essais, CH-379).' },
  { fichier: 'tests/e2e/mandat-r4-propositions.spec.ts', motif: 'Propositions', nombre: 1, raison: 'Réunion : étape « Propositions » de la barre de la réunion ouverte (`r1`, `MeetingView.tsx`), pas la barre du projet ; s’y lisent les propositions par point (mandat D-288, r4-propositions, CH-386).' },
];

/**
 * Fichiers qu'un chantier actif modifie : non adaptés ici (Demande 4 de la fiche ONGLETS-PLUS). Relance 1 (décision de
 * l'orchestrateur, D-261) : les chantiers relevés au lancement n'ont plus de session en cours, leurs fichiers sont adaptés
 * par le passage borné ; seuls restent les e2e de BAO-4 (`docs/chantiers/BAO-4-TEMPS-PASSES.md`, fichiers attribués
 * `tests/e2e/bao4-*.spec.ts`), qu'une relance de BAO-4 modifie. La session de BAO-4 adapte son fichier selon la règle
 * livrée (Demande 3) et retire sa ligne. Si la ligne est retirée sans adapter le fichier, l'essai « aucun e2e n'accède
 * directement à la barre » échoue en nommant `bao4-temps.spec.ts:<ligne>` ; si le fichier est adapté sans retirer la
 * ligne, l'essai « chaque exception et chaque fichier en attente… sert encore » échoue (« retirer la ligne »).
 */
export const EN_ATTENTE_CHANTIERS_ACTIFS: readonly { fichier: string; chantier: string }[] = [
  // Vide depuis l'intégration (D-261) : `bao4-temps.spec.ts` adapté par l'orchestrateur après la relance 3 de BAO-4.
];

/* ------------------------------------------------------------------ relevé */

export interface Refus {
  fichier: string;
  ligne: number;
  motif: string;
  texte: string;
}

function fichiersE2e(dossiers: readonly string[] = DOSSIERS): string[] {
  const sortie: string[] = [];
  for (const dossier of dossiers) {
    for (const nom of readdirSync(dossier).sort()) {
      const chemin = join(dossier, nom);
      if (statSync(chemin).isDirectory()) sortie.push(...fichiersE2e([chemin]));
      else if (/\.tsx?$/.test(nom)) sortie.push(chemin);
    }
  }
  return sortie;
}

const ONGLET = /getByRole\(\s*(['"])tab\1\s*,\s*\{([^}]*)\}/g;
const NOM_CHAINE = /\bname:\s*(?:'([^']*)'|"([^"]*)")/;
const NOM_REGEXP = /\bname:\s*\/((?:\\.|[^/\\])*)\//;
/** `name` sans chaîne ni expression régulière : abrégé (`{ name }`, `{ name, exact }`), identifiant ou gabarit. */
const NOM_VARIABLE = /(?:^|[{,])\s*name\s*(?:[,}]|$|:\s*[A-Za-z_$`])/;
/** Ligne qui définit une fonction (flèche ou `function`) renvoyant `getByRole('tab', …)`. */
const AIDE_LOCALE = /(?:=>|\bfunction\b)[^;]*getByRole\(\s*(['"])tab\1/;
/** Sélecteur CSS du rôle d'onglet. */
const ROLE_CSS = /\[role=\\?['"]?tab\\?['"]?\]/;
/** Sélecteur CSS de la liste d'onglets (`[role="tablist"]`, `[role=tablist]`). */
const ROLE_LISTE_CSS = /\[role=\\?['"]?tablist\\?['"]?\]/;
/** Attribut `data-tab` (clé interne d'un onglet de `TabGroups`) : `[data-tab]`, `[data-tab="…"]`, `[data-tab^=…]`. */
const DATA_TAB = /\[data-tab(?=[\]=~^$*|])/;
/** `getByRole('tablist')` sans options, ou avec des options sans `name`. */
const LISTE_SANS_NOM = /getByRole\(\s*(['"])tablist\1\s*(?:\)|,\s*\{(?![^}]*\bname\b)[^}]*\})/;
/** Appel de l'aide avec un libellé en chaîne : `ongletProjet(page, 'Kanban'…`. */
const APPEL_AIDE = /ongletProjet\(\s*[\w.]+\s*,\s*(?:'([^']*)'|"([^"]*)")/g;

/** Libellé visé par une expression régulière de nom : son début littéral (`/^Propositions/` → « Propositions »). */
function libelleDeRegexp(source: string): string {
  return source
    .replace(/^\^/, '')
    .replace(/\\(.)/g, '$1')
    .split(/[(\[.*+?|$]/)[0]!
    .trim();
}

/** Relève les accès directs à la barre du projet dans un texte d'essai. */
export function releverTexte(fichier: string, texte: string, libelles: ReadonlySet<string>): Refus[] {
  const refus: Refus[] = [];
  texte.split('\n').forEach((ligne, i) => {
    const garder = (motif: string) => refus.push({ fichier, ligne: i + 1, motif, texte: ligne.trim() });
    if (/getByRole\(\s*(['"])tablist\1\s*,\s*\{[^}]*name:\s*(['"])Rubriques du projet\2/.test(ligne)) garder('Rubriques du projet');
    if (ligne.includes('.tab-group-label')) garder('.tab-group-label');
    // Liste de tous les onglets lue d'un bloc (`getByRole('tab')` sans nom, puis `toHaveText` / `allTextContents`).
    if (/getByRole\(\s*(['"])tab\1\s*\)\)?\.(?:toHaveText|allTextContents)\(/.test(ligne)) garder('liste des onglets');
    // Sélecteur CSS d'onglet (`[role="tab"]`, `[role=tab]`) : contourne le nom lu, refusé partout.
    if (ROLE_CSS.test(ligne)) garder('[role="tab"]');
    // Accès par position ou par attribut à une liste d'onglets : contournent aussi le nom lu (relance 2, I1).
    if (ROLE_LISTE_CSS.test(ligne)) garder('[role="tablist"]');
    if (DATA_TAB.test(ligne)) garder('[data-tab');
    if (LISTE_SANS_NOM.test(ligne)) garder('tablist sans nom');
    // L'aide appelée avec l'onglet d'une autre barre : elle ne le trouverait jamais (relance 2, B1).
    for (const m of ligne.matchAll(APPEL_AIDE)) {
      const libelle = m[1] ?? m[2]!;
      if (AUTRES_BARRES.has(libelle)) garder(`autre barre : ${libelle}`);
    }
    // Aide locale qui renvoie un onglet (`const tab = (page, n) => page.getByRole('tab', …)`, `function tab(…)`) :
    // le nom lui arrive en paramètre, la garde ne le lit pas ; refusée quel que soit le nom.
    const aideLocale = AIDE_LOCALE.test(ligne);
    if (aideLocale) garder('aide locale');
    for (const m of ligne.matchAll(ONGLET)) {
      const options = m[2]!;
      const ouvert = /\bselected:\s*true\b/.test(options) || /toHaveAttribute\(\s*'aria-selected'\s*,\s*'true'\s*\)/.test(ligne);
      const chaine = NOM_CHAINE.exec(options);
      const regexp = NOM_REGEXP.exec(options);
      if (!chaine && !regexp) {
        // Nom donné par un identifiant (`{ name }`, `{ name: nom }`) ou un gabarit : la garde ne peut pas lire le libellé.
        if (NOM_VARIABLE.test(options) && !ouvert && !aideLocale) garder('nom en variable');
        continue;
      }
      const libelle = chaine ? (chaine[1] ?? chaine[2]!) : libelleDeRegexp(regexp![1]!);
      if (!libelles.has(libelle)) continue;
      if (!ouvert && !aideLocale) garder(libelle);
    }
  });
  return refus;
}

/** Tous les refus de `tests/e2e/**`, `tests/fixtures/**` et `tests/qualite/**` hors de l'aide, avant exceptions. */
export function releverE2e(libelles: ReadonlySet<string> = libellesProjet()): Refus[] {
  return fichiersE2e()
    .map((chemin) => relative(RACINE, chemin).replaceAll('\\', '/'))
    .filter((fichier) => fichier !== AIDE)
    .flatMap((fichier) => releverTexte(fichier, readFileSync(join(RACINE, fichier), 'utf8'), libelles));
}

/** Refus restants une fois les exceptions (nombre exact) et les fichiers en attente retirés. */
export function refusRestants(refus: readonly Refus[]): { restants: Refus[]; exceptionsFausses: string[] } {
  const attente = new Set(EN_ATTENTE_CHANTIERS_ACTIFS.map((e) => e.fichier));
  const exceptionsFausses: string[] = [];
  const couverts = new Set<Refus>();
  for (const e of EXCEPTIONS) {
    const trouves = refus.filter((r) => r.fichier === e.fichier && r.motif === e.motif);
    if (trouves.length !== e.nombre) exceptionsFausses.push(`${e.fichier} « ${e.motif} » : ${e.nombre} admis, ${trouves.length} trouvés`);
    else for (const r of trouves) couverts.add(r);
  }
  return { restants: refus.filter((r) => !couverts.has(r) && !attente.has(r.fichier)), exceptionsFausses };
}

const afficher = (refus: readonly Refus[]) => refus.map((r) => `${r.fichier}:${r.ligne} [${r.motif}] ${r.texte}`).join('\n');

/* ------------------------------------------------------------------ essais */

describe('ONGLETS-PLUS — garde : la barre du projet ne s’ouvre et ne se lit que par l’aide commune', () => {
  it('les libellés suivent le code : chaque onglet de module déclaré est lu, l’écran et les vues aussi', () => {
    const modules = libellesModules();
    expect(modules.length).toBeGreaterThanOrEqual(15);
    for (const m of modules) expect(m.libelles.length, `module ${m.module} : un libellé par onglet déclaré`).toBe(m.entrees);
    expect(libellesEcran()).toEqual(expect.arrayContaining(['Tableau de bord', 'Étapes et jalons', 'Fiche projet', 'Historique', 'Propositions']));
    expect(libellesVues()).toEqual(expect.arrayContaining(['Liste', 'Kanban', 'Planning', 'Calendrier', 'Actions']));
    const tous = libellesProjet();
    for (const l of ['Réunions', 'Documents', 'Risques', 'Budget', 'Schémas', 'RAID', 'Sondages']) expect(tous.has(l), l).toBe(true);
  });

  it('l’aide commune existe et exporte ses deux fonctions', () => {
    const source = readFileSync(join(RACINE, AIDE), 'utf8');
    // D-262 : option `cle` (valeur de `data-tab`) pour deux onglets homonymes de la barre du projet.
    expect(source).toMatch(/export async function ongletProjet\(page: Page, nom: string, options: \{ exact\?: boolean; cle\?: string \} = \{\}\)/);
    expect(source).toMatch(/export async function ongletsProjet\(page: Page\): Promise<FamilleOnglets\[\]>/);
  });

  it('le relevé refuse le nom en variable, l’aide locale et `[role="tab"]`, chacun nommé', () => {
    const libelles = new Set(['Kanban']);
    const texte = [
      "await page.getByRole('tab', { name: tab, exact: true }).click();",
      "for (const t of ['Kanban', 'Liste']) await expect(page.getByRole('tab', { name: t, exact: true })).toBeVisible();",
      "await page.getByRole('tab', { name, exact: true }).click();",
      "await page.getByRole('tab', { name }).click();",
      'await page.getByRole(\'tab\', { name: `Vue ${n}` }).click();',
      "const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });",
      "const onglet = (nom: string) => page.getByRole('tab', { name: nom, exact: true });",
      "function tab(page: Page, n: string) { return page.getByRole('tab', { name: n }); }",
      "const documentsTab = (page: Page) => page.getByRole('tab', { name: 'Kanban', exact: true });",
      "await page.locator('[role=\"tab\"][data-tab=\"view:documents\"]').click();",
      "await page.locator('[role=tab]').first().click();",
      "await expect(page.getByRole('tab', { name: nom, exact: true })).toHaveAttribute('aria-selected', 'true');",
      "await expect(page.getByRole('tab', { name: nom, selected: true })).toBeVisible();",
      "await page.getByRole('tab', { selected: true }).click();",
      "await ongletProjet(page, nom, { exact: true });",
    ].join('\n');
    expect(releverTexte('x.spec.ts', texte, libelles).map((r) => `${r.ligne}:${r.motif}`)).toEqual([
      '1:nom en variable',
      '2:nom en variable',
      '3:nom en variable',
      '4:nom en variable',
      '5:nom en variable',
      '6:aide locale',
      '7:aide locale',
      '8:aide locale',
      '9:aide locale',
      '10:[role="tab"]',
      '10:[data-tab',
      '11:[role="tab"]',
    ]);
  });

  it('le relevé refuse `[data-tab`, `[role="tablist"]` et `getByRole(\'tablist\')` sans nom, et laisse passer la liste nommée', () => {
    const texte = [
      "const firstTab = page.locator('[role=\"tablist\"] [data-tab]').first();",
      "await page.locator('[data-tab=\"view:kanban\"]').click();",
      "await page.locator('[role=tablist]').first().focus();",
      "const liste = page.getByRole('tablist').first();",
      "const liste2 = page.getByRole('tablist', { includeHidden: true });",
      "const studio = page.getByRole('tablist', { name: 'Parties de la méthode' });",
      "await page.locator('[data-tabs-mode]').click();",
    ].join('\n');
    expect(releverTexte('x.spec.ts', texte, new Set()).map((r) => `${r.ligne}:${r.motif}`)).toEqual([
      '1:[role="tablist"]',
      '1:[data-tab',
      '2:[data-tab',
      '3:[role="tablist"]',
      '4:tablist sans nom',
      '5:tablist sans nom',
    ]);
  });

  it('le relevé refuse `ongletProjet` avec un libellé d’une autre barre (liste écrite), pas un onglet du projet', () => {
    const texte = [
      "await ongletProjet(page, 'Types d’éléments');",
      "await ongletProjet(page, 'Charge partagée', { exact: true });",
      'await ongletProjet(page, "Matrice RACI", { exact: true });',
      "await ongletProjet(next.page, 'Étapes');",
      "await ongletProjet(page, 'Étapes et jalons');",
      "await ongletProjet(page, 'Kanban', { exact: true });",
      "await ongletProjet(page, 'Tableau de bord');",
      "await page.getByRole('tab', { name: 'Types d’éléments' }).click();",
    ].join('\n');
    expect(releverTexte('x.spec.ts', texte, new Set(['Kanban', 'Tableau de bord', 'Étapes et jalons'])).map((r) => `${r.ligne}:${r.motif}`)).toEqual([
      '1:autre barre : Types d’éléments',
      '2:autre barre : Charge partagée',
      '3:autre barre : Matrice RACI',
      '4:autre barre : Étapes',
    ]);
  });

  it('la liste des libellés des autres barres suit le code : chaque libellé est écrit dans son fichier et n’est pas un onglet du projet', () => {
    const projet = libellesProjet();
    expect(LIBELLES_AUTRES_BARRES.length).toBeLessThanOrEqual(40);
    for (const e of LIBELLES_AUTRES_BARRES) {
      const source = readFileSync(join(RACINE, e.fichier), 'utf8');
      expect(source.includes(`'${e.libelle}`) || source.includes(`\`${e.libelle}`), `${e.libelle} écrit dans ${e.fichier}`).toBe(true);
      expect(projet.has(e.libelle), `${e.libelle} (${e.barre}) est aussi un onglet du projet : le retirer de la liste`).toBe(false);
    }
  });

  it('le relevé reconnaît les formes refusées et laisse passer l’onglet ouvert', () => {
    const libelles = new Set(['Kanban', 'Propositions', 'Fiche projet']);
    const texte = [
      "await page.getByRole('tab', { name: 'Kanban', exact: true }).click();",
      "const tab = (page: Page, name: string) => page.getByRole('tablist', { name: 'Rubriques du projet' }).getByRole('tab', { name, exact: true });",
      "await expect(page.locator('.tab-group-label')).toHaveText(['Synthèse']);",
      "await r1.getByRole('tab', { name: /^Propositions/ }).click();",
      "await expect(page.getByRole('tab', { name: 'Fiche projet' })).toHaveAttribute('aria-selected', 'true');",
      "await expect(page.getByRole('tab', { name: 'Fiche projet', selected: true })).toBeVisible();",
      "await page.getByRole('tab', { name: 'Comptes' }).click();",
      "await ongletProjet(page, 'Kanban', { exact: true });",
    ].join('\n');
    expect(releverTexte('x.spec.ts', texte, libelles).map((r) => `${r.ligne}:${r.motif}`)).toEqual(['1:Kanban', '2:Rubriques du projet', '2:aide locale', '3:.tab-group-label', '4:Propositions']);
  });

  it('aucun essai (e2e, fixtures, qualité) n’accède directement à la barre du projet (hors exceptions écrites et fichiers des chantiers actifs)', () => {
    const { restants, exceptionsFausses } = refusRestants(releverE2e());
    expect(exceptionsFausses, 'exceptions dont le nombre ne correspond plus au code').toEqual([]);
    expect(restants.length, `accès directs à la barre du projet :\n${afficher(restants)}`).toBe(0);
  });

  it('chaque exception et chaque fichier en attente a sa raison et sert encore', () => {
    const refus = releverE2e();
    for (const e of EXCEPTIONS) expect(e.raison.length, `${e.fichier} « ${e.motif} »`).toBeGreaterThan(20);
    for (const e of EN_ATTENTE_CHANTIERS_ACTIFS) {
      expect(e.chantier.length, e.fichier).toBeGreaterThan(1);
      expect(refus.some((r) => r.fichier === e.fichier), `${e.fichier} n’a plus d’accès direct : retirer la ligne`).toBe(true);
    }
  });
});
