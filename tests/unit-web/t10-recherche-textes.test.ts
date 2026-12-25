/**
 * T10a étape 5, leçon 8 : chaque phrase de la fenêtre est comparée au comportement. Pluriels par `plural`, jamais « (s) » ; aucun
 * jargon ; la phrase sur les archivées et la corbeille ne porte aucun nombre ; chaque phrase est employée par l'écran.
 */
import { describe, expect, it } from 'vitest';
import { portfolioFeature } from '../../src/renderer/features/portfolio';
import { OTHER_VIEWS } from '../../src/renderer/features/portfolio/PortfolioPage';
import * as messages from '../../src/renderer/features/search/search-messages';
import dialogSource from '../../src/renderer/features/search/SearchDialog.tsx?raw';
import resultsSource from '../../src/renderer/features/search/SearchResults.tsx?raw';
import hookSource from '../../src/renderer/features/search/use-search.ts?raw';
import messagesSource from '../../src/renderer/features/search/search-messages.ts?raw';
import archivesSource from '../integration/t10-recherche-archives.test.ts?raw';
import effetSource from '../integration/t10-sans-effet.test.ts?raw';
import guideSource from '../../docs/guide/01-installer-demarrer.md?raw';
import casesSource from '../integration/t10-cases.test.ts?raw';

const strings: [string, string][] = Object.entries(messages as Record<string, unknown>).flatMap(([k, v]): [string, string][] =>
  typeof v === 'string' ? [[k, v]] : typeof v === 'object' && v ? Object.entries(v as Record<string, string>).map(([kk, vv]): [string, string] => [`${k}.${kk}`, vv]) : [],
);

describe('t10 — phrases', () => {
  it('les phrases du choix 9, mot pour mot', () => {
    // S8 (D-444) : une seule entrée « Rechercher ou demander ».
    expect(messages.SEARCH_BUTTON).toBe('Rechercher ou demander');
    expect(messages.SEARCH_TITLE).toBe('Rechercher ou demander');
    expect(messages.SEARCH_ARCHIVED_LABEL).toBe('Chercher aussi dans les éléments archivés et les projets clôturés');
    expect(messages.SEARCH_TRASH_LABEL).toBe('Chercher aussi dans la corbeille');
    expect(messages.SEARCH_NOT_KEPT).toBe('Seules les recherches que vous enregistrez sont gardées.');
    expect(messages.STATE_LABEL).toEqual({ archived: 'Archivée', trash: 'Dans la corbeille' });
    expect(messages.SEARCH_CAPPED).toBe('Affinez votre recherche pour voir la suite.');
    expect(messages.SEARCH_DRAFT_REFUSAL).toBe('Terminez ou annulez ce que vous écrivez avant d’ouvrir un résultat.');
    expect(messages.SORT_LABEL).toEqual({ relevance: 'Les plus utiles d’abord', recent: 'Les plus récents', project: 'Par projet', title: 'Par titre', due: 'Par échéance' });
    expect(messages.KIND_LABEL).toMatchObject({ project: 'Projets', card: 'Éléments', meeting: 'Réunions', comment: 'Commentaires', case: 'Cases à cocher' });
  });
  it('pluriel : 1 résultat, 12 résultats, jamais « (s) »', () => {
    expect(messages.resultCountText(1)).toBe('1 résultat');
    expect(messages.resultCountText(12)).toBe('12 résultats');
    expect(strings.some(([, v]) => v.includes('(s)'))).toBe(false);
  });
  it('« Aucun résultat » : la phrase sur les archivées et la corbeille seulement si une case est décochée, sans aucun nombre', () => {
    const both = messages.noResultText('kiwi', true, true);
    expect(both).toBe('Aucun résultat pour « kiwi ».');
    for (const [a, t] of [[false, false], [true, false], [false, true]] as const) {
      const text = messages.noResultText('  kiwi ', a, t);
      expect(text).toBe('Aucun résultat pour « kiwi ». Vous pouvez aussi chercher dans les archives, les projets clôturés et la corbeille.');
      expect(text.replace('kiwi', '')).not.toMatch(/\d/);
    }
  });
  it('aucun jargon : ni synchronisation, ni index, ni requête, ni FTS, ni SQL, ni jeton', () => {
    for (const [k, v] of strings) expect(v, k).not.toMatch(/synchronisation|\bindex\b|requête|\bFTS\b|\bSQL\b|jeton|identifiant/i);
  });
  it('ce qui ne se cherche pas ici est dit, avec les noms des rubriques à l’écran ; phrases de 25 mots au plus', () => {
    const note = messages.SEARCH_REQUESTS_NOTE;
    for (const word of ['demandes', 'rapports', 'programmes', 'objectifs']) expect(note, word).toContain(word);
    for (const s of portfolioFeature.sections!) expect(note, s.key).toContain(`« ${s.label} »`);
    expect(note).toContain(`« ${OTHER_VIEWS.find((v) => v.key === 'programs')!.label} »`);
    for (const sentence of note.split('. ')) expect(sentence.split(/[\s’«».]+/).filter(Boolean).length, sentence).toBeLessThanOrEqual(25);
    expect(dialogSource).toContain('{SEARCH_REQUESTS_NOTE}');
  });
  it('chaque phrase affichée est employée par l’écran ; aucun stockage du navigateur dans les sources de l’écran', () => {
    const dialog = dialogSource + resultsSource;
    for (const name of ['SEARCH_ARCHIVED_LABEL', 'SEARCH_TRASH_LABEL', 'SEARCH_NOT_KEPT', 'SEARCH_CAPPED', 'SEARCH_DRAFT_REFUSAL', 'SEARCH_BUTTON', 'SEARCH_TITLE', 'STATE_LABEL', 'noResultText', 'resultCountText']) expect(dialog, name).toContain(name);
    for (const [f, text] of [['SearchDialog.tsx', dialogSource], ['SearchResults.tsx', resultsSource], ['use-search.ts', hookSource], ['search-messages.ts', messagesSource]] as const) {
      expect(text.replace(/\/\*[\s\S]*?\*\//g, ''), f).not.toMatch(/localStorage|sessionStorage|indexedDB/);
    }
  });
  it('le guide nomme les familles comme l’écran (« Cases à cocher » comprise) et ses promesses sur les cases ont leur essai', () => {
    const section = guideSource.slice(guideSource.indexOf('## Chercher partout'));
    for (const label of Object.values(messages.KIND_LABEL)) expect(section, label).toContain(`**${label}**`);
    expect(messages.KIND_ORDER).toHaveLength(Object.keys(messages.KIND_LABEL).length);
    expect(casesSource).toContain('ne fait jamais trouver une case seul');
    expect(casesSource).toContain('checklist.list');
  });
  it('les promesses de l’écran sont prouvées ailleurs : essais d’octets et de corbeille', () => {
    for (const text of [effetSource, archivesSource]) expect(text.length).toBeGreaterThan(1000);
  });
});
