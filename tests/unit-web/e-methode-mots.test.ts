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
import { MOTS } from '../../src/renderer/features/studio/mots-methodes';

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
  ['workflow, workflows', 'étapes', /\bworkflows?\b/i],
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
 * Exceptions connues et bornées (fichier → mots tolérés). Deux : le message du cas mélangé de la vue Kanban
 * (`method-validation.ts`), dont l'essai appartient au Kanban (`d1b-colonnes-domaine.test.ts`), exclu de l'étape 5 ; et
 * `starter-items.ts` (« un objet » : type de valeur au sens de la donnée, fichier non attribué).
 */
const EXCEPTIONS: Record<string, string[]> = {
  'src/core/domain/method-validation.ts': ['workflow, workflows'],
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
    for (const attendu of ['Étapes', 'Types d’éléments', 'Nom court', 'Nom court de la méthode', 'Numéro de version', 'exception justifiée', 'valeur']) {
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
