/**
 * B2 (UC-23 à UC-25), étape 6 — les mots simples des écrans des modèles et de la génération. Aucun des mots remplacés de la
 * table du Choix de forme 6 ne figure dans les textes visibles (commentaires exclus) des sept fichiers d'écran de B2, de
 * `replace-draft.ts` et de `mots-modeles.ts` ; aucun pluriel « (s) » ; les extraits que le contrôle du guide épingle sont encore
 * écrits tels quels dans le code ; `docs/ergonomie/GLOSSAIRE_MODELES.md` et le code disent les mêmes mots (comme
 * `a1-glossaire.test.ts` pour A1).
 */
import { describe, expect, it } from 'vitest';
import glossaire from '../../docs/ergonomie/GLOSSAIRE_MODELES.md?raw';
import verifierGuide from '../../docs/guide/verifier-guide.mjs?raw';
import { MOTS } from '../../src/renderer/features/documents/mots-modeles';

const SOURCES = import.meta.glob(['../../src/renderer/features/documents/*.{ts,tsx}'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const lire = (nom: string): string => {
  const source = SOURCES[`../../src/renderer/features/documents/${nom}`];
  if (source === undefined) throw new Error(`Source absente : ${nom}`);
  return source;
};

/** Les sept fichiers d'écran de B2, la génération depuis une liste (G-documents-7), `replace-draft.ts` (qui compose des messages) et le fichier des mots. */
const ECRANS = ['TemplateView.tsx', 'TemplatesPage.tsx', 'AssociationFields.tsx', 'GenerateDialog.tsx', 'GenerationFields.tsx', 'FieldControlsPanel.tsx', 'TemplateFileActions.tsx', 'MergeDialog.tsx'];
const FICHIERS = [...ECRANS, 'replace-draft.ts', 'mots-modeles.ts'];

/** Mots remplacés (colonne « Aujourd'hui » de la table) : [mot, expression de recherche]. */
const INTERDITS: [string, RegExp][] = [
  ['emplacement', /\bemplacements?\b/i],
  ['correspondance', /\bcorrespondances?\b/i],
  ['rattachement, association, associer, dissocier', /rattach|\bassoci|dissoci/i],
  ['Studio', /\bStudio\b/],
  ['trait « document »', /\btrait\b/i],
  ['libellés des sources', /libellés des sources/i],
];
/** Table du glossaire : [mot remplacé, mot à l'écran]. */
const REMPLACEMENTS: [string, string][] = [
  ['emplacement', 'champ à remplir'],
  ['correspondance', 'lien'],
  ['rattachement, association, associer, dissocier', 'méthode'],
  ['Studio', 'Méthodes'],
  ['trait « document »', 'usage « document »'],
  ['libellés des sources', '—'],
];
const PLURAL_IN_TEXT = /(?<![.\w])(?!(?:Set|has|add|delete|get|push|includes|map|filter|find|scalarSelect|listEditor)\(s\))[\p{L}]*\p{Ll}\(s\)/gu;

/** Texte visible : commentaires retirés, puis chaînes de texte (avec espace ou majuscule initiale) et texte JSX ; ni identifiants, ni clés techniques. */
function visible(source: string): string {
  const sansCommentaires = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
    .replace(/^\s*import[^\n]*$/gm, '');
  const chaines = [...sansCommentaires.matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g)].map((m) => m[2]!).filter((t) => /\s/.test(t) || /^[A-ZÀ-Ý]/.test(t));
  const jsx = [...sansCommentaires.matchAll(/>([^<>{}=;]*[A-Za-zÀ-ÿ][^<>{}=;]*)</g)].map((m) => m[1]!);
  return [...chaines, ...jsx].join('\n');
}

describe('mots remplacés à l’écran', () => {
  it('la liste de l’essai est identique au tableau de GLOSSAIRE_MODELES.md (mots remplacés)', () => {
    const lignes = glossaire
      .slice(glossaire.indexOf('## Mots remplacés à l’écran'))
      .split('\n')
      .filter((l) => l.startsWith('|') && !l.startsWith('|---') && !l.startsWith('| Mot remplacé'))
      .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
    expect(lignes.length).toBeGreaterThan(0);
    expect(lignes.every((c) => c.length === 4)).toBe(true);
    expect(lignes.map((c) => c[0])).toEqual(INTERDITS.map(([m]) => m));
    expect(lignes.map((c) => [c[0], c[1]])).toEqual(REMPLACEMENTS);
  });

  it('chaque mot proposé par la table figure dans le fichier des mots (le code et le glossaire disent les mêmes mots)', () => {
    const code = JSON.stringify(MOTS);
    for (const attendu of ['champs à remplir', 'Champs à remplir', 'Enregistrer les liens', 'Sans méthode', 'Choisir la méthode', 'Retirer la méthode', 'Même méthode (les liens sont repris)', 'Données d’exemple']) {
      expect(code, attendu).toContain(attendu);
    }
    expect(glossaire).toContain('Publier rend cette version utilisable pour générer des documents ; ses liens avec les données ne changent plus.');
    expect(code).toContain('Publier rend cette version utilisable pour générer des documents ; ses liens avec les données ne changent plus.');
  });

  it.each(FICHIERS)('aucun mot remplacé ni « (s) » dans les textes visibles de %s', (fichier) => {
    const texte = visible(lire(fichier));
    const trouves = INTERDITS.filter(([, re]) => re.test(texte)).map(([m]) => m);
    expect(trouves).toEqual([]);
    expect(texte.match(PLURAL_IN_TEXT) ?? []).toEqual([]);
  });

  it('la règle de recherche trouve bien les mots dans un texte visible et ignore les identifiants', () => {
    const exemple = "const a = 'documents.associateTemplate'; const b = 'Associer'; <p>Aucun emplacement détecté</p> // rattachement";
    expect(visible(exemple)).toContain('Associer');
    expect(visible(exemple)).toContain('emplacement');
    expect(visible(exemple)).not.toContain('associateTemplate');
    expect(visible(exemple)).not.toContain('rattachement');
  });

  it('les sept fichiers d’écran et replace-draft.ts emploient le fichier des mots', () => {
    for (const f of [...ECRANS, 'replace-draft.ts']) expect(lire(f), f).toMatch(/from '\.\/mots-modeles'/);
  });
});

describe('littéraux que le contrôle du guide épingle (docs/guide/verifier-guide.mjs)', () => {
  const EPINGLES: [string, string][] = [
    ['TemplatesPage.tsx', 'Partir d’un exemple fourni'],
    ['TemplatesPage.tsx', 'Ajouter à mes modèles'],
    ['TemplatesPage.tsx', '<option value="library">Bibliothèque générique de l’Espace de travail'],
    ['TemplatesPage.tsx', '<option value="all">Tous les modèles'],
    ['TemplatesPage.tsx', '<option value="none">Sans méthode'],
    ['TemplatesPage.tsx', '<FormField label="Afficher" htmlFor="documents-filter"'],
    ['TemplateView.tsx', "setTarget('library')} /> Bibliothèque générique de l’Espace de travail"],
    ['TemplatesPage.tsx', 'onClick={() => void add(open.key)}> Ajouter à mes modèles'],
  ];
  it.each(EPINGLES)('%s garde « %s » écrit tel quel, et le contrôle du guide le cite', (fichier, extrait) => {
    // Le contrôle du guide replie les espaces du code avant de chercher l'extrait.
    expect(lire(fichier).replace(/\s+/g, ' ')).toContain(extrait);
    expect(verifierGuide).toContain(extrait);
  });

  it('« Sans rattachement » n’est plus cité par le contrôle du guide ni écrit dans les fichiers de B2', () => {
    expect(verifierGuide).not.toContain('Sans rattachement');
    for (const f of FICHIERS) expect(lire(f), f).not.toContain('Sans rattachement');
  });
});
