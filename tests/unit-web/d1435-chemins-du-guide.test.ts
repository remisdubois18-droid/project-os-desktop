/**
 * D-1435 : chaque chemin donné par le guide ou par l'Aide se suit dans le menu de départ. Le menu vient de l'application, jamais recopié.
 * D-1519 : une rubrique repliée sous « Voir … de plus » et un cadre replié sous « Autres réglages du projet » disent où cliquer.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { compareSemver } from '../../src/core/domain/semver';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { HOW_TO } from '../../src/core/ui/how-to';
import { SPACES, spaceMenu, TWIN_ENTRIES } from '../../src/core/ui/spaces';
import { projectNavGroups } from '../../src/renderer/features/projects/projectNavAdapter';
import { AI_RULES_TITLE } from '../../src/renderer/features/providers/ProjectAiRulesCard';
import { CARD_TITLE } from '../../src/renderer/features/projectfolder/texts';
import { DELETE_SECTION_TITLE } from '../../src/renderer/features/projects/project-trash-model';
import { projectSheetPanels, projectTabs, workspaceSections } from '../../src/renderer/features/registry';
import { SHELL_ENTRIES } from '../../src/renderer/shell/menu/model';
import { ecartsDeChemin, phrasesDuGuide, replisTus, type EndroitsReplies, type MenuDeDepart } from '../helpers/chemins-du-guide';

const DOCS = join(__dirname, '../../docs');

/** Cadres d'un module dans la Fiche projet : leur titre, puis les boutons que le guide cite sans lui. L'encart d'équipe reste hors du repli. */
const CADRES: Readonly<Record<string, readonly string[]>> = {
  team: [],
  'project-folder': [CARD_TITLE],
  'provider-project-rules': [AI_RULES_TITLE],
  'project-template-keep': ['Modèle de projet', 'Garder comme modèle…'],
  'backup-dossier-shortcut': ['Archive du projet'],
};

function menuDeDepart(): MenuDeDepart & { replis: EndroitsReplies } {
  const entrees = [...SHELL_ENTRIES.map(({ key, label }) => ({ key, label })), ...workspaceSections().map(({ key, label }) => ({ key, label }))];
  const nom = new Map(entrees.map((e) => [e.key, e.label]));
  const parties = new Map(
    SPACES.map((s) => [
      s.label,
      // Même règle que `SpaceMenu` : seul le premier groupe est ouvert ; un groupe d'une seule rubrique la montre directement.
      spaceMenu(s.key, entrees, 'groups').map((g, i) => ({ nom: g.label, ferme: i > 0 && g.label !== null && g.entries.length > 1, rubriques: g.entries.map((e) => e.label) })),
    ]),
  );
  const affichages = new Map<string, string[]>();
  for (const [seconde, premiere] of Object.entries(TWIN_ENTRIES)) affichages.set(nom.get(premiere)!, [...(affichages.get(nom.get(premiere)!) ?? [nom.get(premiere)!]), nom.get(seconde)!]);

  const dernieres = new Map<string, MethodDefinition>();
  for (const d of [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((m) => m.definition)]) if (compareSemver(d.version, dernieres.get(d.key)?.version ?? '0.0.0') > 0) dernieres.set(d.key, d);
  const volets = new Map<string, Set<string>>();
  const repliees = new Set<string>();
  for (const def of dernieres.values())
    for (const g of projectNavGroups({ def, items: [], moduleTabs: projectTabs(), baselines: true, proposals: true, copy: false, merged: true })) {
      const rubriques = volets.get(g.label) ?? new Set<string>();
      for (const t of g.tabs) {
        rubriques.add(t.label);
        // Une liste de la méthode ne se replie que vide ; la corbeille du projet a aussi son bouton, sous le menu.
        if (t.rare && !t.key.startsWith('view:') && t.key !== 'tab:trash') repliees.add(t.label);
      }
      volets.set(g.label, rubriques);
    }
  const ailleurs = new Set([...entrees.map((e) => e.label), ...[...affichages.values()].flat()]);
  const homonymes = new Set([...repliees].filter((r) => ailleurs.has(r)));
  const cadres = new Set(['Version de la méthode', DELETE_SECTION_TITLE, 'Supprimer le projet…', ...Object.values(CADRES).flat()]);
  return { parties, affichages, volets, replis: { rubriques: repliees, homonymes, cadres } };
}
const MENU = menuDeDepart();
/** Les fiches de l'Aide écrivent les noms entre guillemets, et parfois la partie sans rien : « Dans Paramètres, « Apparence » ». */
const enGras = (texte: string) => texte.replace(/« ([^»]+) »/g, '**$1**').replace(/(?<=(?:[Dd]ans|[Oo]uvrez) )(Portefeuille|Studio|Paramètres)\b/g, '**$1**');
const ecarts = (phrase: string) => ecartsDeChemin(phrase, MENU).ecarts;

/** Tout ce que l'Aide montre, et les fiches d'exploitation. Les nouveautés racontent aussi les anciens menus : elles restent à part. */
const PAGES = ['guide', 'guide/studio', 'exploitation'].flatMap((d) =>
  readdirSync(join(DOCS, d))
    .filter((f) => f.endsWith('.md') && !['NOUVEAUTES.md', 'CAPTURES_A_RELIRE.md', 'etats.md'].includes(f))
    .map((f) => `${d}/${f}`),
);

describe('lecture d’un chemin', () => {
  it('le menu lu est celui de l’application', () => {
    expect([...MENU.parties.keys()]).toEqual(['Ma journée', 'Portefeuille', 'Projet', 'Studio', 'Paramètres']);
    expect(MENU.volets.size).toBe(8);
    expect(MENU.affichages.get('Réunions')).toEqual(['Réunions', 'Enregistrements']);
  });
  it.each([
    'Ouvrez **Portefeuille**, puis le groupe **Personnes et moyens**, puis **Équipe**.',
    'Dans **Portefeuille**, ouvrez **Projets**, puis cliquez **Nouveau projet**.',
    'Dans la partie **Portefeuille**, rubrique **Réunions**, affichage **Enregistrements**.',
    'Ouvrez le volet **Planning**, puis la rubrique **Étapes et jalons**.',
    'la rubrique **Dépendances** du volet **Planning**',
    '- **Studio**, **Paramètres** et **Aide**.',
  ])('juste : %s', (phrase) => {
    expect(ecarts(phrase)).toEqual([]);
  });
  it('une fiche de l’Aide se lit de même', () => {
    expect(ecarts(enGras('Dans Paramètres, « Apparence », choisissez.'))).toEqual([]);
    expect(ecarts(enGras('Dans Paramètres, « Journal », cherchez.')).join()).toMatch(/nommer « Avancé »/);
  });
  it.each([
    ['Ouvrez **Portefeuille**, puis **Équipe**.', /groupe fermé au départ : nommer « Personnes et moyens »/],
    ['Dans la partie **Portefeuille**, groupe **Projets**, ouvrez **Équipe**.', /est dans le groupe « Personnes et moyens »/],
    ['Ouvrez **Studio**, puis **Modèles de documents**.', /n'est pas dans le menu de « Studio »/],
    ['Ouvrez **Portefeuille**, groupe **Équipes**, puis **Équipe**.', /n'est pas un groupe/],
    ['Dans le volet **Documents**, rubrique **Dépendances**.', /n'est pas dans le volet « Documents »/],
    ['la rubrique **Recette** du volet **Tâches**', /n'est pas dans le volet « Tâches »/],
    ['Ouvrez la rubrique **Suivi des tâches**.', /n'est une rubrique/],
    ['ouvrez **Imports** (partie **Paramètres**)', /n'est pas dans le menu de « Paramètres »/],
  ])('faux : %s', (phrase, attendu) => {
    expect(ecarts(phrase).join('\n')).toMatch(attendu);
  });
});

describe('ce qui est replié', () => {
  it('les endroits repliés sont ceux de l’application', () => {
    expect([...MENU.replis.rubriques]).toEqual(expect.arrayContaining(['Dépendances', 'Charge', 'Schémas', 'Imports', 'Historique', 'Sondages']));
    expect(MENU.replis.rubriques.has('Kanban')).toBe(false);
    // Un cadre nouveau de la Fiche projet se range ici, avec le nom que le guide lui donne.
    expect(projectSheetPanels().map((p) => p.key).sort()).toEqual(Object.keys(CADRES).sort());
  });
  it.each([
    ['Ouvrez le projet, volet **Planning**, rubrique **Dépendances**.', 1],
    ['Ouvrez le volet **Planning**, rubrique **Dépendances** (au besoin, sous **Voir … de plus**).', 0],
    ['Vous ne la voyez pas ? Cliquez sur **Voir … de plus**.\n\n1. Ouvrez la rubrique **Charge**.', 0],
    ['Cliquez sur **Voir … de plus**.\n\n## Plus loin\n\n1. Ouvrez la rubrique **Charge**.', 1],
    ['La rubrique **Charge** compte le travail qui reste.', 0],
    ['Ouvrez **Connecteurs**.', 0],
    ['Ouvrez la **Fiche projet**, carte **Dossier du projet**.', 1],
    ['Ouvrez la **Fiche projet**, dépliez **Autres réglages du projet**, puis la carte **Dossier du projet**.', 0],
    ['Dans la **Fiche projet**, à côté de « Aller à », cliquez sur **Version de la méthode**.', 0],
  ])('%s', (texte, combien) => {
    expect(replisTus(texte, MENU.replis)).toHaveLength(combien);
  });
});

describe('le guide et l’Aide', () => {
  it('D-1519 : une rubrique ou un cadre replié dit où cliquer', () => {
    expect(PAGES.flatMap((f) => replisTus(readFileSync(join(DOCS, f), 'utf8'), MENU.replis).map((e) => `${f}:${e}`))).toEqual([]);
    expect(HOW_TO.flatMap((h) => replisTus(h.steps.map((s) => `- ${enGras(s)}`).join('\n'), MENU.replis).map((e) => `${h.id} : ${e}`))).toEqual([]);
  });
  it('chaque chemin du guide se suit dans le menu de départ', () => {
    let chemins = 0;
    const faux = PAGES.flatMap((f) =>
      phrasesDuGuide(readFileSync(join(DOCS, f), 'utf8')).flatMap(({ ligne, texte }) => {
        const lu = ecartsDeChemin(texte, MENU);
        chemins += lu.chemins;
        return lu.ecarts.map((e) => `${f}:${ligne} ${e}`);
      }),
    );
    expect(faux).toEqual([]);
    // Garde contre un essai vide.
    expect(chemins).toBeGreaterThan(120);
  });
  it('le tableau des volets, au chapitre 4, range chaque rubrique dans son volet et n’en oublie aucune', () => {
    const lignes = readFileSync(join(DOCS, 'guide/04-projets-vues.md'), 'utf8').split('\n').filter((l) => /^\| \*\*/.test(l)).slice(0, 8);
    const dites = new Map(lignes.map((l) => l.split('|').map((c) => c.trim())).map((c) => [c[1]!.replace(/\*/g, ''), c[3]!.split(', ')]));
    expect([...dites.keys()]).toEqual([...MENU.volets.keys()]);
    // Les listes propres à une méthode ont le nom qu'elle leur donne ; ces trois rubriques-là, réunies à une autre, sont dites sous le tableau.
    const communes = new Set(projectTabs().map((t) => t.label).filter((l) => !['Suivi des changements', 'Suivi des livrables', 'Lissage'].includes(l)));
    const oubliees = [...communes].filter((r) => ![...dites.values()].some((rubriques) => rubriques.includes(r)));
    const malRangees = [...dites].flatMap(([volet, rubriques]) => rubriques.filter((r) => communes.has(r) && !MENU.volets.get(volet)!.has(r)).map((r) => `${volet} : ${r}`));
    expect({ oubliees, malRangees }).toEqual({ oubliees: [], malRangees: [] });
  });
  it('chaque chemin des fiches « Comment faire… » aussi', () => {
    const faux = HOW_TO.flatMap((h) => h.steps.flatMap((s) => ecarts(enGras(s)).map((e) => `${h.id} : ${e}`)));
    expect(faux).toEqual([]);
  });
});
