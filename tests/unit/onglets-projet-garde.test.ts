/**
 * ONGLETS-PLUS, étape 1 (D-260) — garde statique : un e2e n'ouvre ni ne liste un onglet de la barre du projet que par
 * l'aide commune `tests/e2e/helpers/onglets-projet.ts` (`ongletProjet`, `ongletsProjet`).
 *
 * Refusés dans `tests/e2e/**` hors de l'aide :
 *  - `getByRole('tablist', { name: 'Rubriques du projet' })` (accès direct à la barre, aide locale `tab(…)` comprise) ;
 *  - `.tab-group-label` (intitulés de famille lus directement) ;
 *  - `getByRole('tab', { name: <libellé d'un onglet du projet> })`, nom écrit en chaîne ou en expression régulière.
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
const E2E = join(RACINE, 'tests', 'e2e');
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
];

/**
 * Fichiers qu'un chantier actif modifiait au lancement de l'étape 1 (registre, état « actif », et fichiers attribués de sa
 * fiche ; contrôle `node scripts/controle/check-overlaps.mjs --statique`) : non adaptés ici (Demande 4 de la fiche
 * ONGLETS-PLUS). S'y ajoutent les deux aides `tests/e2e/helpers/*.ts` qui cliquent un onglet du projet, hors du passage
 * borné de l'étape 1. Chaque session adapte ses fichiers selon la règle livrée (Demande 3) et retire sa ligne ; la
 * coordination vide cette liste à l'intégration de l'étape 1 (sinon la garde est rouge).
 */
export const EN_ATTENTE_CHANTIERS_ACTIFS: readonly { fichier: string; chantier: string }[] = [
  { fichier: 'tests/e2e/bao-7-meteo.spec.ts', chantier: 'BAO-7' },
  { fichier: 'tests/e2e/bao10-marches.spec.ts', chantier: 'BAO-10' },
  { fichier: 'tests/e2e/bao12-plan.spec.ts', chantier: 'BAO-12' },
  { fichier: 'tests/e2e/bao12-raci.spec.ts', chantier: 'BAO-12' },
  { fichier: 'tests/e2e/bao12-registre-carte.spec.ts', chantier: 'BAO-12' },
  { fichier: 'tests/e2e/bao12-reprise.spec.ts', chantier: 'BAO-12' },
  { fichier: 'tests/e2e/bao14-recette.spec.ts', chantier: 'BAO-14' },
  { fichier: 'tests/e2e/bao19-burndown.spec.ts', chantier: 'BAO-19' },
  { fichier: 'tests/e2e/bao19-sprints.spec.ts', chantier: 'BAO-19' },
  { fichier: 'tests/e2e/bao21-mentions.spec.ts', chantier: 'BAO-21' },
  { fichier: 'tests/e2e/bao22-analyses.spec.ts', chantier: 'BAO-22' },
  { fichier: 'tests/e2e/bao26-jalons.spec.ts', chantier: 'BAO-26' },
  { fichier: 'tests/e2e/bao26-trois-points.spec.ts', chantier: 'BAO-26' },
  { fichier: 'tests/e2e/bao4-temps.spec.ts', chantier: 'BAO-4' },
  { fichier: 'tests/e2e/bao5-ressources.spec.ts', chantier: 'BAO-5' },
  { fichier: 'tests/e2e/bao8-budget-complet.spec.ts', chantier: 'BAO-8' },
  { fichier: 'tests/e2e/bao9-envoi-courriel.spec.ts', chantier: 'BAO-9' },
  { fichier: 'tests/e2e/changements-fins.spec.ts', chantier: 'BAO-15' },
  { fichier: 'tests/e2e/changements.spec.ts', chantier: 'BAO-15' },
  { fichier: 'tests/e2e/documents-dossier-partage.spec.ts', chantier: 'SD' },
  { fichier: 'tests/e2e/documents-exemple.spec.ts', chantier: 'SD' },
  { fichier: 'tests/e2e/documents-export-pdf.spec.ts', chantier: 'SD' },
  { fichier: 'tests/e2e/documents-export-vues.spec.ts', chantier: 'SD' },
  { fichier: 'tests/e2e/documents-macros.spec.ts', chantier: 'SD' },
  { fichier: 'tests/e2e/documents-one.spec.ts', chantier: 'SD' },
  { fichier: 'tests/e2e/documents-pdf.spec.ts', chantier: 'SD' },
  { fichier: 'tests/e2e/documents-pieces.spec.ts', chantier: 'SD' },
  { fichier: 'tests/e2e/documents-xlsb.spec.ts', chantier: 'SD' },
  { fichier: 'tests/e2e/documents.spec.ts', chantier: 'SD' },
  { fichier: 'tests/e2e/editeur-description.spec.ts', chantier: 'EDITEUR' },
  { fichier: 'tests/e2e/editeur-liens.spec.ts', chantier: 'EDITEUR' },
  { fichier: 'tests/e2e/helpers/t6-colonnes.ts', chantier: 'COORD — aide `tests/e2e/helpers/*.ts`, hors du passage borné de l’étape 1 (seuls les `*.spec.ts`)' },
  { fichier: 'tests/e2e/helpers/tl2-menus.ts', chantier: 'COORD — aide `tests/e2e/helpers/*.ts`, hors du passage borné de l’étape 1 (seuls les `*.spec.ts`)' },
  { fichier: 'tests/e2e/ia-ref-champ-reference.spec.ts', chantier: 'IA-REF' },
  { fichier: 'tests/e2e/pil-boutons-droits.spec.ts', chantier: 'PIL' },
  { fichier: 'tests/e2e/pil-champ-personne.spec.ts', chantier: 'PIL' },
  { fichier: 'tests/e2e/pil-voir-tout.spec.ts', chantier: 'PIL' },
  { fichier: 'tests/e2e/providers-assistant-projet.spec.ts', chantier: 'AP' },
  { fichier: 'tests/e2e/providers-assistants-accord.spec.ts', chantier: 'AP' },
  { fichier: 'tests/e2e/providers-meeting-source.spec.ts', chantier: 'AP' },
  { fichier: 'tests/e2e/providers.spec.ts', chantier: 'AP' },
  { fichier: 'tests/e2e/raid-decisions.spec.ts', chantier: 'BAO-11' },
  { fichier: 'tests/e2e/raid-revue.spec.ts', chantier: 'BAO-11' },
  { fichier: 'tests/e2e/raid.spec.ts', chantier: 'BAO-11' },
  { fichier: 'tests/e2e/schemas-t2b-tache.spec.ts', chantier: 'SCHEMAS' },
  { fichier: 'tests/e2e/schemas-t3-procedure.spec.ts', chantier: 'SCHEMAS' },
  { fichier: 'tests/e2e/schemas-t4-exports.spec.ts', chantier: 'SCHEMAS' },
  { fichier: 'tests/e2e/sync-capacites.spec.ts', chantier: 'SD' },
];

/* ------------------------------------------------------------------ relevé */

export interface Refus {
  fichier: string;
  ligne: number;
  motif: string;
  texte: string;
}

function fichiersE2e(dossier = E2E): string[] {
  const sortie: string[] = [];
  for (const nom of readdirSync(dossier).sort()) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) sortie.push(...fichiersE2e(chemin));
    else if (nom.endsWith('.ts')) sortie.push(chemin);
  }
  return sortie;
}

const ONGLET = /getByRole\(\s*(['"])tab\1\s*,\s*\{([^}]*)\}/g;
const NOM_CHAINE = /\bname:\s*(?:'([^']*)'|"([^"]*)")/;
const NOM_REGEXP = /\bname:\s*\/((?:\\.|[^/\\])*)\//;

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
    for (const m of ligne.matchAll(ONGLET)) {
      const options = m[2]!;
      const chaine = NOM_CHAINE.exec(options);
      const regexp = NOM_REGEXP.exec(options);
      const libelle = chaine ? (chaine[1] ?? chaine[2]!) : regexp ? libelleDeRegexp(regexp[1]!) : undefined;
      if (libelle === undefined || !libelles.has(libelle)) continue;
      const ouvert = /\bselected:\s*true\b/.test(options) || /toHaveAttribute\(\s*'aria-selected'\s*,\s*'true'\s*\)/.test(ligne);
      if (!ouvert) garder(libelle);
    }
  });
  return refus;
}

/** Tous les refus de `tests/e2e/**` hors de l'aide, avant exceptions. */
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
    expect(releverTexte('x.spec.ts', texte, libelles).map((r) => `${r.ligne}:${r.motif}`)).toEqual(['1:Kanban', '2:Rubriques du projet', '3:.tab-group-label', '4:Propositions']);
  });

  it('aucun e2e n’accède directement à la barre du projet (hors exceptions écrites et fichiers des chantiers actifs)', () => {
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
