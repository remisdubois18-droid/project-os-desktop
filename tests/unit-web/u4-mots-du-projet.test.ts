/**
 * Audit du 18/12/2026, chantier U4 (REG-03, MOT-01, MOT-15, TRV-14) : un seul lexique, `docs/guide/LEXIQUE.md`, dont la
 * section « Les mots du projet » est reprise dans l'Aide et trouvée par « Rechercher ou demander » ; les mots de spécialiste
 * renommés à l'écran (« RAID », « Matrice RACI », « amont / aval », « État » des éléments).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import lexique from '../../docs/guide/LEXIQUE.md?raw';
import { HelpPage } from '../../src/renderer/features/help/HelpPage';
import { PROJECT_WORDS, parseLexicon } from '../../src/renderer/features/help/lexicon';
import { findGestures, isWordQuestion } from '../../src/renderer/features/search/gestures';
import { raidFeature } from '../../src/renderer/features/raid';
import { ACTION_LABELS } from '../../src/core/journal/action-labels';
import { DEPENDENCY_RULES } from '../../src/core/portfolio/dependencies';
import type { Route } from '../../src/renderer/shell/navigation';

const routeOf = (key: string): Route => ({ kind: 'section', key });
const entries = [
  { key: 'shell:help', label: 'Aide' },
  { key: 'backup', label: 'Sauvegarde et restauration' },
];
const find = (q: string) => findGestures(q, { entries, project: null, routeOf, words: PROJECT_WORDS });

describe('U4 — les mots du projet, lus dans le LEXIQUE', () => {
  it('la section du LEXIQUE donne une vingtaine de mots, chacun défini, sans doublon', () => {
    expect(PROJECT_WORDS.length).toBeGreaterThanOrEqual(20);
    // Aucune ligne de la section ignorée en silence : autant de mots que de lignes « - ** ».
    const section = lexique.split('## Les mots du projet')[1]!.split('\n## ')[0]!;
    expect(PROJECT_WORDS.length).toBe(section.split('\n').filter((l: string) => l.startsWith('- **')).length);
    // « dérogation » reste refusé à l'écran (glossaire A1) : l'Aide ne l'affiche pas.
    expect(PROJECT_WORDS.flatMap((w) => [w.word, ...w.aliases, w.definition]).join(' ')).not.toMatch(/dérogation/i);
    const ids = PROJECT_WORDS.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const w of PROJECT_WORDS) expect(w.definition.length, w.word).toBeGreaterThan(20);
    const names = PROJECT_WORDS.map((w) => w.word);
    for (const m of ['Jalon', 'Livrable', 'Risques et points ouverts', 'Criticité', 'Étape', 'Partie prenante', 'Qui fait quoi', 'Recette', 'Statut', 'Action']) expect(names).toContain(m);
    expect(PROJECT_WORDS.find((w) => w.id === 'risques-et-points-ouverts')!.aliases).toContain('RAID');
  });

  it('lecture : autres mots facultatifs, arrêt à la section suivante, section absente', () => {
    const md = '# T\n\n## Les mots du projet\n\nintro\n\n- **Jalon** (autres mots : passage, point) : fin d’étape.\n- **Livrable** : ce qui est remis.\n\n## Suite\n\n- **Hors** : non lu.\n';
    expect(parseLexicon(md)).toEqual([
      { id: 'jalon', word: 'Jalon', aliases: ['passage', 'point'], definition: 'fin d’étape.' },
      { id: 'livrable', word: 'Livrable', aliases: [], definition: 'ce qui est remis.' },
    ]);
    expect(parseLexicon('# Rien')).toEqual([]);
  });

  it('le LEXIQUE ne dit plus que déplacer une carte ne change pas son statut (MOT-15)', () => {
    expect(lexique).not.toContain('déplacer une carte ne change pas son statut');
    expect(lexique).toContain('seule référence');
  });

  it('l’Aide a l’onglet « Les mots du projet », chaque mot y est, le mot demandé est marqué', () => {
    const html = renderToStaticMarkup(createElement(HelpPage, { initialPanel: 'mots', word: 'jalon' }));
    expect(html).toContain('Les mots du projet');
    expect(html).toContain('data-testid="help-mots"');
    for (const w of PROJECT_WORDS) expect(html).toContain(`data-mot="${w.id}"`);
    expect(html).toMatch(/class="help-mot help-mot-choisi"[^>]*data-mot="jalon"/);
    expect(html).toContain('on dit aussi : RAID');
  });
});

describe('U4 — « Rechercher ou demander » trouve les mots et l’Aide (TRV-14)', () => {
  it('« c’est quoi RAID » mène à la définition, en tête', () => {
    const [first] = find('c’est quoi RAID');
    expect(first).toMatchObject({ label: 'Comprendre « Risques et points ouverts »', where: 'Aide › Les mots du projet', route: { kind: 'help', panel: 'mots', word: 'risques-et-points-ouverts' } });
    expect(find('que veut dire jalon')[0]!.route).toEqual({ kind: 'help', panel: 'mots', word: 'jalon' });
    expect(find('c\'est quoi l’amont')[0]!.label).toBe('Comprendre « Dépendance »');
    expect(find('comprendre criticité')[0]!.label).toBe('Comprendre « Criticité »');
  });

  it('sans question, une définition ne passe pas devant un geste ; « comprendre » seul ne liste pas tout le lexique', () => {
    const project = {
      projectId: 'p1',
      projectName: 'P',
      openTab: () => undefined,
      groups: [
        { key: 'tableau', label: 'Tableau de bord', tabs: [{ key: 'tab:reports', label: 'Points d’avancement' }] },
        { key: 'planning', label: 'Planning', tabs: [{ key: 'view:planning', label: 'Planning' }] },
      ],
    };
    const withProject = (q: string) => findGestures(q, { entries, project, routeOf, words: PROJECT_WORDS });
    const statut = withProject('statut');
    expect(statut[0]!.label).toBe('Préparer un point d’avancement');
    expect(statut.findIndex((g) => g.label === 'Comprendre « Statut »')).toBe(statut.length - 1);
    expect(withProject('marge')[0]!.label).toBe('Recalculer le planning, chemin critique');
    const comprendre = find('comprendre');
    expect(comprendre[0]!.label).toBe('Ouvrir l’aide');
    expect(comprendre.some((g) => g.label.startsWith('Comprendre « '))).toBe(false);
  });

  it('« aide » ouvre l’Aide', () => {
    expect(find('aide')[0]).toMatchObject({ label: 'Ouvrir l’aide', where: 'Aide', route: { kind: 'section', key: 'shell:help' } });
  });

  it('une question se reconnaît ; un mot seul n’en est pas une', () => {
    expect(isWordQuestion('c’est quoi un jalon')).toBe(true);
    expect(isWordQuestion('que signifie RACI')).toBe(true);
    expect(isWordQuestion('jalon')).toBe(false);
  });

  it('sans mots fournis, aucun geste de mot', () => {
    expect(findGestures('c’est quoi RAID', { entries, project: null, routeOf }).some((g) => g.route.kind === 'help')).toBe(false);
  });
});

describe('U4 — mots de spécialiste renommés à l’écran (REG-03, MOT-01, MOT-03)', () => {
  it('rubrique « Risques et points ouverts » (ex-« RAID »)', () => {
    expect(raidFeature.projectTabs![0]!.label).toBe('Risques et points ouverts');
  });

  it('journal : « Changement de statut »', () => {
    expect(ACTION_LABELS.transitioned).toBe('Changement de statut');
  });

  it('dépendances : plus d’« amont » ni d’« aval » dans les règles expliquées', () => {
    for (const r of DEPENDENCY_RULES) expect(r).not.toMatch(/\b(amont|aval)\b/);
  });
});
