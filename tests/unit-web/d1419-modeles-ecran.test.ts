/**
 * D-1419 : chaque écran suit la fiche des modèles d'écran (docs/ergonomie/MODELES_ECRAN.md). Un écart nouveau échoue ici, avec le fichier, la
 * ligne et la règle. Une exception se justifie dans `ALLOWED` ; une exception devenue inutile échoue aussi, la liste ne peut que baisser.
 */
import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { screenGaps, type Rule } from './modeles-ecran';

const RULES: Readonly<Record<Rule, string>> = {
  'un-seul-plein': 'une fenêtre montre un seul bouton plein à la fois',
  'plein-en-dernier': 'le geste final d’une fenêtre, plein ou rouge, est le dernier bouton, à droite',
  'sortie-jamais-pleine': '« Annuler », « Fermer » et « Retour » ne sont ni pleins ni rouges',
  'effacer-en-rouge': '« Supprimer » et « Effacer » sont rouges dans un pied de fenêtre',
  'titre-de-fenetre': 'le titre d’une fenêtre n’a ni point final ni deux-points à la fin',
  'exporter-au-bout-du-titre': '« Exporter… » se pose par PageExport, au bout de la ligne du titre',
  'recherche-nommee': 'un champ de recherche a un nom : libellé ou aria-label',
  'etat-vide-commun': 'une page vide emploie EmptyState',
  'fenetre-commune': 'une fenêtre emploie Modal',
};

/** Écarts voulus : « règle fichier », et pourquoi. */
const ALLOWED: ReadonlyMap<string, string> = new Map([
  ['exporter-au-bout-du-titre features/documents/ExportViewAction.tsx', 'geste de module, posé au bout du titre par la page du projet'],
  ['exporter-au-bout-du-titre features/studio/ElementPacksPage.tsx', 'au bout du titre de l’ensemble ouvert, pas de la page'],
  ['exporter-au-bout-du-titre features/studio/StudioPage.tsx', 'geste d’une version, à côté de « Copier »'],
  ['fenetre-commune features/surveys/Urn.tsx', 'le vote prend tout l’écran, pour que la réponse d’avant ne se voie pas'],
  ['fenetre-commune shell/OpeningOverlay.tsx', 'attente pendant l’ouverture, sans bouton ni fermeture'],
]);

const ROOT = 'src/renderer/';
const gaps = globSync(`${ROOT}**/*.tsx`).map((f) => f.replace(/\\/g, '/')).sort().flatMap((f) => screenGaps(readFileSync(f, 'utf8'), f.slice(ROOT.length)));
const keyOf = (g: { rule: Rule; file: string }): string => `${g.rule} ${g.file}`;
const of = (source: string): string[] => screenGaps(source, 'essai.tsx').map((g) => g.rule);

describe('D-1419 : les écrans suivent la fiche des modèles', () => {
  it('aucun écart qui ne soit pas expliqué', () => {
    expect(gaps.filter((g) => !ALLOWED.has(keyOf(g))).map((g) => `${ROOT}${g.file}:${g.line} ${RULES[g.rule]} (« ${g.what} »)`)).toEqual([]);
  });

  it('aucune exception devenue inutile', () => {
    const met = new Set(gaps.map(keyOf));
    expect([...ALLOWED.keys()].filter((k) => !met.has(k))).toEqual([]);
  });

  it('chaque règle contrôlée est écrite dans la fiche', () => {
    const sheet = readFileSync('docs/ergonomie/MODELES_ECRAN.md', 'utf8');
    expect(Object.keys(RULES).filter((r) => !sheet.includes(`\`${r}\``))).toEqual([]);
  });
});

describe('D-1419 : le contrôle voit bien les écarts', () => {
  const foot = (buttons: string, title = '"Titre"') => `const A = () => <Modal title=${title} footer={${buttons}}>x</Modal>;`;

  it('boutons d’une fenêtre', () => {
    expect(of(foot('<><Button>Annuler</Button><Button variant="primary">Créer</Button></>'))).toEqual([]);
    expect(of(foot('<><Button variant="primary">Créer</Button><Button>Annuler</Button></>'))).toEqual(['plein-en-dernier']);
    expect(of(foot('<><Button variant="danger">Supprimer</Button><Button>Garder</Button></>'))).toEqual(['plein-en-dernier']);
    expect(of(foot('<><Button variant="primary">Créer</Button><Button variant="primary">Créer et ouvrir</Button></>'))).toEqual(['un-seul-plein']);
    expect(of(foot('<><Button>Annuler</Button><Button variant="primary">Supprimer</Button></>'))).toEqual(['effacer-en-rouge']);
    expect(of(foot('<Button variant="primary">Fermer</Button>'))).toEqual(['sortie-jamais-pleine']);
  });

  it('un pied en deux temps se juge temps par temps', () => {
    expect(of(foot('done ? <Button>Fermer</Button> : <><Button>Annuler</Button><Button variant="primary">Créer</Button></>'))).toEqual([]);
    expect(of(foot('ready ? <Button variant="primary">Créer</Button> : <Button variant="primary">Continuer</Button>'))).toEqual([]);
  });

  it('titre, export, recherche, page vide, fenêtre à part', () => {
    expect(of(foot('<Button>Fermer</Button>', '"Créer un projet."'))).toEqual(['titre-de-fenetre']);
    expect(of('const A = () => <div><Button>Exporter…</Button></div>;')).toEqual(['exporter-au-bout-du-titre']);
    expect(of('const A = () => <PageExport><Button>Exporter…</Button></PageExport>;')).toEqual([]);
    expect(of('const A = () => <input type="search" placeholder="Rechercher" />;')).toEqual(['recherche-nommee']);
    expect(of('const A = () => <><label htmlFor="q">Rechercher</label><input id="q" type="search" /></>;')).toEqual([]);
    expect(of('const A = () => <p className="empty">Rien</p>;')).toEqual(['etat-vide-commun']);
    expect(of('const A = () => <div role="dialog">x</div>;')).toEqual(['fenetre-commune']);
  });
});
