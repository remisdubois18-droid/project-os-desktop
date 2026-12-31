/**
 * Chantier A1-MENU-SIMPLE, étape 5 : « Mots remplacés à l'écran » (D-59). La liste de cet essai est **identique** au
 * tableau du glossaire (lu dans le fichier) ; aucun mot au statut « validé » ne figure dans les textes visibles
 * (commentaires exclus) des fichiers d'A1, ni dans les libellés des rubriques du registre.
 * Seuls les mots « validés » sont contrôlés : « pack », « jeton », « coffre », « fournisseur » restent proposés (le
 * propriétaire n'a pas tranché), donc ni appliqués ni contrôlés ; les trois libellés de rubrique qui les portent
 * (« Packs d’éléments », « Services d’IA », « Coffre à mots de passe ») sont reportés à la « Demande » 2 de la fiche.
 * La liste d'exceptions connues est donc vide ; l'essai échoue si une exception listée n'est plus nécessaire.
 */
import { describe, expect, it } from 'vitest';
import glossaire from '../../docs/ergonomie/GLOSSAIRE.md?raw';
import { workspaceSections } from '../../src/renderer/features/registry';
import { SHELL_ENTRIES } from '../../src/renderer/shell/menu/model';

/** Sources lues en texte par Vite (`?raw`) : le projet TypeScript de l'interface n'a pas les types de Node. */
const SOURCES = import.meta.glob(
  [
    '../../src/renderer/shell/WorkspaceLayout.tsx',
    '../../src/renderer/shell/welcome-actions.tsx',
    '../../src/renderer/features/help/HelpPage.tsx',
    '../../src/renderer/features/help/functions-help.tsx',
    '../../src/core/ui/templates.ts',
    '../../src/renderer/shell/menu/*.{ts,tsx}',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;
const lire = (chemin: string): string => {
  const source = SOURCES[`../../${chemin}`];
  if (source === undefined) throw new Error(`Source absente : ${chemin}`);
  return source;
};

/** Mots « validés » : [mot ou tournure, remplacement, expression de recherche]. */
const VALIDES: [string, string, RegExp][] = [
  ['Studio', 'Méthodes', /\bStudio\b/i],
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

/** Exceptions connues et bornées (fichier → mots tolérés). Vide : voir l'en-tête. */
const EXCEPTIONS: Record<string, string[]> = {
  // D-348 : « Studio » est le nom de la partie de la barre du haut, choisi par le propriétaire (2026-12-15) ; l'aide le cite.
  'src/renderer/features/help/HelpPage.tsx': ['Studio'],
  // D-359 : « Toutes les fonctions » situe les rubriques dans leur partie, dont « Studio ».
  'src/renderer/features/help/functions-help.tsx': ['Studio'],
  // D-1415 : « studio » n'y est que la clé interne de cette partie, jamais un texte affiché.
  'src/renderer/shell/menu/all-functions.ts': ['Studio'],
};

/** Lignes du tableau « Mots remplacés à l'écran » du glossaire dont le statut commence par « validé ». */
function tableauGlossaire(): [string, string][] {
  const texte = glossaire;
  const debut = texte.indexOf("## Mots remplacés à l'écran");
  expect(debut).toBeGreaterThan(0);
  return texte
    .slice(debut)
    .split('\n')
    .filter((l) => l.startsWith('|') && !l.startsWith('|---') && !l.startsWith('| Mot ou tournure'))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()) as [string, string, string, string])
    .filter((c) => c[3]!.startsWith('validé'))
    .map((c) => [c[0]!, c[1]!]);
}

/** Texte visible : source sans commentaires, sans les clés techniques (`'studio'`, `'shell:all'`) ni les chemins d'import. */
function visible(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/^\s*import[^\n]*$/gm, '')
    .replace(/(['"`])[a-z0-9:_./-]+\1/g, '');
}

// model.ts : table clé → droit (`studio:` n'est pas un texte visible) ; ses libellés sont contrôlés par le registre, plus bas.
const FICHIERS = Object.keys(SOURCES)
  .map((k) => k.slice('../../'.length))
  .filter((f) => f !== 'src/renderer/shell/menu/model.ts');

describe('glossaire : mots remplacés à l’écran', () => {
  it('la liste de l’essai est identique au tableau du glossaire', () => {
    const norme = (t: string) => t.replace(/’/g, "'");
    expect(tableauGlossaire().map(([m, r]) => [norme(m), norme(r)])).toEqual(VALIDES.map(([m, r]) => [norme(m), norme(r)]));
  });

  it('chaque exception listée est encore nécessaire', () => {
    for (const [fichier, mots] of Object.entries(EXCEPTIONS)) {
      const texte = visible(lire(fichier));
      for (const mot of mots) expect(VALIDES.find(([m]) => m === mot)![2].test(texte), `${fichier} : « ${mot} » n'est plus nécessaire`).toBe(true);
    }
  });

  it.each(FICHIERS)('aucun mot validé dans les textes visibles de %s', (fichier) => {
    const texte = visible(lire(fichier));
    const trouves = VALIDES.filter(([mot, , re]) => re.test(texte) && !(EXCEPTIONS[fichier] ?? []).includes(mot)).map(([mot]) => mot);
    expect(trouves).toEqual([]);
  });

  it('aucun libellé de rubrique du registre ne porte un mot validé', () => {
    const libelles = [...SHELL_ENTRIES.map((e) => e.label), ...workspaceSections().map((s) => s.label)];
    expect(libelles.length).toBeGreaterThanOrEqual(21);
    const trouves = libelles.filter((l) => VALIDES.some(([, , re]) => re.test(l)));
    expect(trouves).toEqual([]);
  });
});
