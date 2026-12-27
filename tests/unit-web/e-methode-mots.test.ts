/**
 * E1-METHODE-GUIDEE, étape 5 — les mots simples de « Méthodes ». Aucun mot « validé » du glossaire d'A1, ni « objet »,
 * « opérande » ou « clé technique » (lignes de `GLOSSAIRE_METHODES.md`), ne figure dans les textes visibles (commentaires
 * exclus) des fichiers du Studio : fichiers nouveaux de ce chantier (aucune exception) et fichiers existants (exceptions
 * connues et bornées, écrites ci-dessous et en « Limites » de la fiche).
 *
 * La vérification lit le **source** : elle ne voit pas les raisons de refus d'un passage que le moteur partagé rend à
 * l'exécution (`workflow.ts`, `conditions.ts`, qui gardent « objet » et « workflow » : « Demandes » 7) ; limite écrite.
 * La liste des mots de cet essai est identique aux lignes « validé » du glossaire d'A1 (lu dans le fichier, comme
 * `a1-glossaire.test.ts`) plus les lignes du tableau de `GLOSSAIRE_METHODES.md`.
 */
import { describe, expect, it } from 'vitest';
import glossaireA1 from '../../docs/ergonomie/GLOSSAIRE.md?raw';
import glossaire from '../../docs/ergonomie/GLOSSAIRE_METHODES.md?raw';
import { FRISE, MOTS } from '../../src/renderer/features/studio/mots-methodes';
import pageVersions from '../../src/renderer/features/studio/StudioPage.tsx?raw';

const SOURCES = import.meta.glob(
  [
    '../../src/renderer/features/studio/*.{ts,tsx}',
    '../../src/core/studio/*.ts',
    '../../src/core/domain/method-validation.ts',
    '../../src/core/domain/dashboard.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;
const lire = (chemin: string): string => {
  const source = SOURCES[`../../${chemin}`];
  if (source === undefined) throw new Error(`Source absente : ${chemin}`);
  return source;
};

/** Fichiers nouveaux de ce chantier : aucune exception. */
const NOUVEAUX = [
  'src/core/studio/guided.ts',
  'src/core/studio/trial.ts',
  'src/renderer/features/studio/CreateMethodWizard.tsx',
  'src/renderer/features/studio/guided-flow.ts',
  'src/renderer/features/studio/TrialPanel.tsx',
  'src/renderer/features/studio/trial-view.ts',
  'src/renderer/features/studio/mots-methodes.ts',
];

/** Mots de A1 « validés » : [mot, remplacement, expression de recherche]. « opérande » est repris plus bas (valeur 1, valeur 2). */
const VALIDES_A1: [string, string, RegExp][] = [
  ['Studio', 'Méthodes', /\bStudio\b/],
  ['workflow, workflows', 'statuts', /\bworkflows?\b/i],
  ['dérogation', 'exception justifiée', /\bdérogations?\b/i],
  ['clé technique', 'nom court de la méthode', /\bclés? techniques?\b/i],
  ['trait', 'usage', /\btraits?\b/i],
  ['opérande', 'valeur comparée', /\bopérandes?\b/i],
  ['nœud', 'poste', /\bnœuds?\b/i],
  ['empreinte', 'code de contrôle', /\bempreintes?\b/i],
  ['portée', 'périmètre', /\bportées?\b/i],
  ['capacité', 'droit', /\bcapacités?\b/i],
  ['disposition (du menu)', 'réglages d’affichage', /\bdispositions?\b/i],
  ['Connecté localement', 'Vous êtes', /\bConnecté localement\b/i],
];
/** Lignes de `GLOSSAIRE_METHODES.md` : [mot, remplacement, expression de recherche]. */
const MOTS_E: [string, string, RegExp][] = [
  ['objet, type d’objet', 'élément, type d’élément', /\bobjets?\b/i],
  ['opérande', 'valeur 1, valeur 2', /\bopérandes?\b/i],
  ['clé technique d’un type, d’un champ ou d’une option', 'nom court', /\bclés? techniques?\b/i],
];
/** Mots contrôlés dans les textes visibles de « Méthodes » : ceux d'A1 utiles ici, plus ceux de `GLOSSAIRE_METHODES.md`. */
const INTERDITS: [string, RegExp][] = [
  ...VALIDES_A1.filter(([m]) => !['nœud', 'capacité', 'disposition (du menu)', 'Connecté localement'].includes(m)).map(([m, , re]) => [m, re] as [string, RegExp]),
  ['objet', MOTS_E[0]![2]],
];

/**
 * Exception connue et bornée (fichier → mots tolérés) : `starter-items.ts` (« un objet » : type de valeur au sens de la
 * donnée, fichier non attribué). Le message du cas mélangé de la vue Kanban (`method-validation.ts`) a été reformulé par
 * ORCH à l'intégration (« … des types qui ont les mêmes étapes »), avec l'adaptation de `d1b-colonnes-domaine.test.ts`.
 */
const EXCEPTIONS: Record<string, string[]> = {
  // « un objet » y nomme un type de valeur (sens de donnée, JSON) : fichier non attribué à E1, non remplacé.
  'src/core/studio/starter-items.ts': ['objet'],
};

const normaliser = (t: string): string => t.replace(/’/g, "'");

/** Lignes d'un tableau « Mots remplacés à l'écran » : cellules rognées. */
function lignes(texte: string, titre: string): string[][] {
  const debut = texte.indexOf(titre);
  expect(debut, titre).toBeGreaterThan(0);
  return texte
    .slice(debut)
    .split('\n')
    .filter((l) => l.startsWith('|') && !l.startsWith('|---') && !l.startsWith('| Mot ou tournure') && !l.startsWith('| Mot interne'))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
}

/**
 * Texte visible : commentaires et imports retirés, puis chaînes de texte (avec espace ou majuscule initiale), texte JSX sur une
 * ligne et lignes de texte JSX seules. Ni identifiants, ni clés techniques, ni noms de classes (« studio-… » : pas de majuscule).
 */
function visible(source: string): string {
  const sansCommentaires = source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
    .replace(/^[ \t]*import[^\n]*$/gm, '');
  const chaines = [...sansCommentaires.matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g)].map((m) => m[2]!.replace(/\$\{[^}]*\}/g, '')).filter((t) => (/\s/.test(t) || /^[A-ZÀ-Ý]/.test(t)) && !/\bstudio-[a-z]/.test(t));
  const jsx = [...sansCommentaires.matchAll(/>([^<>{}=;]*[A-Za-zÀ-ÿ][^<>{}=;]*)</g)].map((m) => m[1]!);
  const MOTS_CLES = /^(return|const|let|var|if|else|for|while|import|export|type|interface|function|case|default|throw|await|async|new|switch|try|catch)\b/;
  const textes = sansCommentaires
    .split('\n')
    .map((l) => l.trim())
    .filter(
      (l) =>
        /^[A-Za-zÀ-ÿ’«(][^<>=[\]`$\\]*\s[^<>=[\]`$\\]*$/.test(l) &&
        !/;\s*$/.test(l) &&
        !MOTS_CLES.test(l) &&
        !/\w\.\w|\w\(|\?\.|=>|^\w+:\s/.test(l),
    );
  return [...chaines, ...jsx, ...textes].join('\n');
}

describe('mots remplacés dans « Méthodes » (liste de l’essai = glossaires)', () => {
  it('les mots d’A1 de l’essai sont identiques aux lignes « validé » du tableau de GLOSSAIRE.md', () => {
    const validees = lignes(glossaireA1, "## Mots remplacés à l'écran")
      .filter((c) => c[3]!.startsWith('validé'))
      .map((c) => [normaliser(c[0]!), normaliser(c[1]!)]);
    expect(validees).toEqual(VALIDES_A1.map(([m, r]) => [normaliser(m), normaliser(r)]));
  });

  it('les lignes de GLOSSAIRE_METHODES.md sont celles de l’essai (objet, opérande, clé technique d’un type)', () => {
    const l = lignes(glossaire, '## Mots remplacés à l’écran').map((c) => [normaliser(c[0]!), normaliser(c[1]!)]);
    expect(l).toEqual(MOTS_E.map(([m, r]) => [normaliser(m), normaliser(r)]));
  });

  it('chaque mot affiché par le glossaire figure dans le fichier des mots (le code et le glossaire disent les mêmes mots)', () => {
    const code = JSON.stringify(MOTS);
    for (const attendu of ['Statuts', 'Types d’éléments', 'Nom court', 'Nom court de la méthode', 'Numéro de version', 'exception justifiée', 'valeur']) {
      expect(code.toLowerCase(), attendu).toContain(attendu.toLowerCase());
    }
  });

  it('la règle de recherche trouve les mots dans un texte visible et ignore les identifiants, classes et commentaires', () => {
    const exemple = [
      "const a = 'studio.exportPack'; const b = 'Workflow inconnu';",
      "<p className=\"studio-card studio-module\">Aucun objet lié</p> // dérogation",
      '<label>',
      '  Nom du workflow',
      '</label>',
      'const c = workflow?.states ?? [];',
    ].join('\n');
    const v = visible(exemple);
    expect(v).toContain('Workflow inconnu');
    expect(v).toContain('Aucun objet lié');
    expect(v).toContain('Nom du workflow');
    expect(v).not.toContain('studio.exportPack');
    expect(v).not.toContain('studio-card');
    expect(v).not.toContain('dérogation');
    expect(v).not.toContain('states');
  });
});

describe('aucun mot remplacé dans les textes visibles', () => {
  const fichiers = Object.keys(SOURCES).map((k) => k.slice('../../'.length));

  it('les fichiers nouveaux de ce chantier existent et n’ont aucune exception', () => {
    for (const f of NOUVEAUX) expect(fichiers, f).toContain(f);
    for (const f of NOUVEAUX) expect(EXCEPTIONS[f], f).toBeUndefined();
  });

  it('chaque exception listée est encore nécessaire', () => {
    for (const [fichier, mots] of Object.entries(EXCEPTIONS)) {
      const texte = visible(lire(fichier));
      for (const mot of mots) expect(INTERDITS.find(([m]) => m === mot)![1].test(texte), `${fichier} : « ${mot} » n'est plus nécessaire`).toBe(true);
    }
  });

  it.each(fichiers)('%s', (fichier) => {
    const texte = visible(lire(fichier));
    const trouves = INTERDITS.filter(([mot, re]) => re.test(texte) && !(EXCEPTIONS[fichier] ?? []).includes(mot)).map(([mot]) => mot);
    expect(trouves).toEqual([]);
  });
});

/**
 * SM-27 (Q-MOT [D], ARB-R-07) — les mots de l’écran. « Étape » = grande étape d’une méthode, jamais « Phase » ; « Statut » = les
 * états d’une carte, jamais « Étape(s) » ; « État » = la colonne des versions. Garde par balayage des **textes affichés** de
 * `src` (commentaires, SQL, identifiants, classes et jetons `{{…}}` écartés). Hors garde, par décision (D-207) : les contrats, les
 * méthodes fournies figées (`library/*-N.0.0.ts`, `builtin`, empreintes gelées : Demande D2 de la fiche), les migrations.
 */
const TOUT_SRC = import.meta.glob(
  [
    '../../src/**/*.{ts,tsx}',
    '!../../src/core/contracts/**',
    '!../../src/core/methods/builtin/**',
    '!../../src/core/methods/library/*-*.0.0.ts',
    // Les dix versions « Registre des documents » (D-265, 1.1.0 / 2.1.0) sont recopiées de leur source figée : même exclusion.
    '!../../src/core/methods/library/*-*.1.0.ts',
    // Les dix versions « mots du budget » (D-271, 1.2.0 / 2.2.0) sont recopiées de leur source figée : même exclusion.
    '!../../src/core/methods/library/*-*.2.0.ts',
    // Les dix versions « Réserve » (D-294, 1.3.0 / 2.3.0) sont recopiées de leur source figée : même exclusion.
    '!../../src/core/methods/library/*-*.3.0.ts',
    // Les dix versions de la suite de STU-08 (1.4.0 / 2.4.0) sont recopiées de leur source figée : même exclusion.
    '!../../src/core/methods/library/*-*.4.0.ts',
    '!../../src/**/migrations.ts',
    '!../../src/**/*.d.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

const SQL = /\b(SELECT|INSERT|UPDATE|ALTER|CREATE|DELETE|PRAGMA)\b.*\b(FROM|INTO|SET|TABLE|WHERE|VALUES)\b/;
/** Lignes de texte affiché : sans SQL, sans noms de classes (`phase-step`), sans jetons `{{phase}}`, apostrophes normalisées. */
function affiche(source: string, jsx = false): string[] {
  // Les chaînes imbriquées dans `${ … ? 'a' : 'b' }` sont des textes affichés aussi : `visible` retire les expressions d’un gabarit.
  const internes = [...source.matchAll(/\$\{([^}\n]*)\}/g)].map((m) => m[1]!).filter((e) => /['"`]/.test(e)).join('\n');
  // Revue d'intégration g40 : texte JSX coupé par une expression (`<li>Phases : {…}</li>`, `…</b> rattaché à cette phase`) : les morceaux avant
  // `{` et après `}` sont affichés aussi (le motif de `visible` exige `>texte<`). Écrans seulement (`jsx`), commentaires retirés, et jamais un
  // morceau qui ressemble à du code (parenthèses, guillemets, accès `a.b`).
  const sansCommentaires = source.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  const coupes = jsx
    ? [...sansCommentaires.matchAll(/>([^<>{}=;]*\p{L}[^<>{}=;]*)\{|\}([^<>{}=;]*\p{L}[^<>{}=;]*)</gu)]
        .map((m) => (m[1] ?? m[2])!)
        .filter((t) => !/[()`'"|&]|\w\.\w|\?/.test(t))
        .join('\n')
    : '';
  return `${visible(source)}\n${visible(internes)}\n${coupes}`
    .split('\n')
    .filter((l) => !SQL.test(l) && !/\bphase-|_phase|phase_|\.phase\b/.test(l))
    .map((l) => normaliser(l.replace(/\{\{[^}]*\}\}/g, '')));
}

/** Exceptions bornées : fichier → lignes tolérées (expression). Une exception inutile fait échouer l’essai. */
const EXCEPTIONS_SM27: Record<string, RegExp[]> = {
  // S8 (D-444) : mot cherché, jamais affiché — une personne qui tape « phase » doit trouver le geste des étapes.
  'src/renderer/features/search/gestures.ts': [/^jalon etape phase valider passage go$/],
  // D-725 : nom d'un gabarit de Visio, cherché dans un fichier reçu, jamais affiché.
  'src/core/diagrams/from-visio.ts': [/^phase list$/],
};

/** Mots de la grande étape : jamais « Phase » à l’écran. */
const PHASE = /\bphases?\b/i;
/**
 * Tournures qui disent « étape » pour **l’état d’une carte** (sens des états d’un type) : à dire « statut ». Chaque ligne est un
 * texte réellement affiché avant SM-27 (inventaire de la fiche). La grande étape (« Frise des étapes », « sortie de l’étape »)
 * n’est jamais dans cette liste.
 */
const ETAPE_DE_CARTE: [string, RegExp][] = [
  ['étapes du type', /(?<!\p{L})[ée]tapes? (du|des) types?\b/iu],
  ['carte à étapes / sans étapes', /\bcartes? (à|avec et sans|sans) [ée]tapes?\b|\(sans [ée]tapes\)/iu],
  ['pas d’étapes', /\b(pas|plus) d’[ée]tapes\b|\bn’a (aucune|d’)[ée]tapes?\b|\bn’ont aucune [ée]tape\b/iu],
  ['jeu / modèle d’étapes', /\b(jeux?|modèles?) d’[ée]tapes\b|\bjeu d’[ée]tape\b/iu],
  ['étape de départ, leur étape', /(?<!\p{L})[ée]tape de départ\b|\bleurs? [ée]tape\b|(?<!\p{L})[ée]tape d’une carte\b|\b(changeant|change|changer) d’[ée]tape\b/iu],
  ['suit les étapes, selon les étapes', /\b(suivent?|suit|selon|dans) (les|leurs?) [ée]tapes\b|\bcartes par [ée]tape\b/iu],
  ['étapes de la méthode (cartes)', /(?<!\p{L})[ée]tapes de la méthode\b/iu],
  ['Étapes « libellé » (jeu d’états)', /(?<!\p{L})[ée]tapes (en double|inconnues|inutilisées|libres|proposées|à compléter|du pack)\b|(?<!\p{L})[ée]tapes « /iu],
];
/** Fichiers dont un titre « Étapes » / « Les étapes » dit les états d’un type (jeu d’états) : à dire « Statuts ». Ailleurs, « Étapes » est la grande étape. */
const TITRES_DE_STATUTS = [
  'src/core/packs/format.ts',
  'src/renderer/features/studio/ElementPacksPage.tsx',
  'src/renderer/features/studio/WorkflowsEditor.tsx',
  'src/renderer/features/studio/mots-methodes.ts',
  'src/renderer/features/studio/guided-flow.ts',
  'src/renderer/features/studio/TypesEditor.tsx',
];

describe('SM-27 : « Étape », « Statut » et « État » à l’écran (garde par balayage des textes affichés)', () => {
  const fichiers = Object.keys(TOUT_SRC).map((k) => k.slice('../../'.length));
  const tolere = (fichier: string, ligne: string): boolean => (EXCEPTIONS_SM27[fichier] ?? []).some((re) => re.test(ligne));

  it('le balayage voit bien les fichiers de l’écran et du noyau, et pas les fichiers gelés', () => {
    expect(fichiers).toContain('src/renderer/features/studio/StudioPage.tsx');
    expect(fichiers).toContain('src/core/domain/method-validation.ts');
    expect(fichiers.filter((f) => /^src\/core\/(contracts|methods\/builtin)\//.test(f) || /^src\/core\/methods\/library\/.*-\d+\.[01234]\.0\.ts$/.test(f))).toEqual([]);
    expect(fichiers.length).toBeGreaterThan(300);
  });

  it('la règle de recherche trouve « Phase », « étape du type » et ignore SQL, classes et jetons', () => {
    const exemple = [
      "const a = 'Toutes les phases sont passées'; const b = 'SELECT title, phase FROM items WHERE id = ?'; const c = 'phase-step phase-active';",
      "const d = 'Le projet est en phase : {{phase}}'; const e = 'Les étapes du type';",
    ].join('\n');
    const lignes = affiche(exemple);
    expect(lignes.some((l) => PHASE.test(l))).toBe(true);
    expect(lignes.filter((l) => PHASE.test(l)).length).toBe(2);
    expect(lignes.some((l) => ETAPE_DE_CARTE[0]![1].test(l))).toBe(true);
  });

  it('critère 2 : plus de « Phase » à l’écran', () => {
    const trouves: string[] = [];
    for (const f of fichiers) for (const l of affiche(TOUT_SRC[`../../${f}`]!, f.endsWith(".tsx"))) if (PHASE.test(l) && !tolere(f, l)) trouves.push(`${f} : ${l.slice(0, 110)}`);
    expect(trouves).toEqual([]);
  });

  it('critère 1 : plus d’« étape » au sens des états d’une carte (« Statut »)', () => {
    const trouves: string[] = [];
    for (const f of fichiers)
      for (const l of affiche(TOUT_SRC[`../../${f}`]!, f.endsWith(".tsx")))
        for (const [nom, re] of ETAPE_DE_CARTE) if (re.test(l) && !tolere(f, l)) trouves.push(`${nom} — ${f} : ${l.slice(0, 110)}`);
    expect(trouves).toEqual([]);
  });

  it('critère 1 : les titres du jeu d’états d’un type disent « Statuts », pas « Étapes »', () => {
    const trouves: string[] = [];
    for (const f of TITRES_DE_STATUTS) for (const l of affiche(TOUT_SRC[`../../${f}`]!, f.endsWith(".tsx"))) if (/^(les )?[ée]tapes$/i.test(l.trim())) trouves.push(`${f} : ${l}`);
    expect(trouves).toEqual([]);
  });

  it('le mot du fichier des mots : les états d’une carte s’appellent « Statuts » ; la grande étape « étape »', () => {
    expect(MOTS.steps).toBe('Statuts');
    expect(FRISE.title).toBe('Frise des étapes');
    expect(FRISE.add).toBe('Ajouter une étape');
  });

  it('critère 5 : la colonne des versions s’appelle « État »', () => {
    expect(pageVersions).toContain('<th scope="col">État</th>');
    expect(pageVersions).not.toMatch(/<th scope="col">(Statut|Étape|Phase)s?<\/th>/);
  });

  it('aucun « (s) » dans les textes du Studio (les deux libellés anciens « erreur(s) de validation » et « alerte(s) » sont tolérés)', () => {
    const TOLERES = ['erreur(s) de validation', 'alerte(s)'];
    const trouves: string[] = [];
    for (const f of fichiers.filter((x) => /^src\/(renderer\/features|core)\/studio\//.test(x)))
      for (const l of affiche(TOUT_SRC[`../../${f}`]!, f.endsWith(".tsx"))) if (/[a-zé]\(s\)/.test(l) && !TOLERES.some((t) => l.includes(t))) trouves.push(`${f} : ${l.slice(0, 110)}`);
    expect(trouves).toEqual([]);
  });

  it('chaque exception de SM-27 est encore nécessaire', () => {
    for (const [f, res] of Object.entries(EXCEPTIONS_SM27))
      for (const re of res) expect(affiche(TOUT_SRC[`../../${f}`]!, f.endsWith(".tsx")).some((l) => re.test(l)) && affiche(TOUT_SRC[`../../${f}`]!, f.endsWith(".tsx")).some((l) => PHASE.test(l) && re.test(l)), `${f} : ${re}`).toBe(true);
  });
});
