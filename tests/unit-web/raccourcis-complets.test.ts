/** automatismes-11 : toute touche annoncée par un écran est dans la liste des raccourcis (Ctrl + /, Aide). */
import { describe, expect, it } from 'vitest';
import { SHORTCUT_GROUPS } from '../../src/renderer/features/help/shortcuts-help';
import { HINT as CALENDAR_HINT } from '../../src/renderer/features/projects/calendar-move/calendar-move-messages';
import { KEYBOARD_HINT as GANTT_HINT } from '../../src/renderer/features/projects/gantt/gantt-messages';
import { HEADER_HINT } from '../../src/renderer/features/projects/views/kanban-arrange-messages';
import { KEYS_HELP as FILTER_HELP } from '../../src/renderer/features/projects/views/kanban-filter-messages';
import { CARD_KEYS_HINT, KEYBOARD_HINT, LANES_HINT } from '../../src/renderer/features/projects/views/kanban-messages';
import { UNDO_HINT } from '../../src/renderer/features/projects/views/kanban-undo-messages';
import { TEAM_HINT } from '../../src/renderer/features/projects/views/team-messages';
import { KEYS_HELP as TREE_HELP } from '../../src/renderer/features/projects/wbs/wbs-messages';

const SOURCES = import.meta.glob('../../src/renderer/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const source = (f: string) => SOURCES[`../../src/renderer/${f}`]!;
/** Aide dépliée d'un éditeur : la liste « Raccourcis clavier » de son écran. */
const helpOf = (f: string) => /<ul className="diagrams-shortcuts small">([\s\S]*?)<\/ul>/.exec(source(f))![1]!.replace(/<[^>]*>/g, ' ; ');

const MODS = '(?:(?:Ctrl|Alt|Maj) ?\\+ ?)';
const NAMED = 'Entrée|Échap|Suppr|Tab|F2|Début|Fin|Espace|barre d’espacement|/';
const ARROW = /^(?:flèches?|Flèches?|haut|bas|gauche|droite)/;

/** Touches citées par une phrase : « alt+maj+gauche-droite », « ctrl+z », « e ». Une flèche sans direction vaut pour les quatre. */
function keysIn(text: string, single = false): Set<string> {
  const out = new Set<string>();
  const t = text.replace(/[←→]( \/ [←→])?/g, 'flèche gauche').replace(/[↑↓]( \/ [↑↓])?/g, 'flèche haut');
  const add = (mods: string, key: string) => out.add([...mods.toLowerCase().split('+').map((m) => m.trim()).filter(Boolean).sort(), key].join('+'));
  for (const m of t.matchAll(new RegExp(`(${MODS}*)([Ff]lèches?(?: (?:haut|bas|gauche|droite))?|(?<=\\+ )(?:haut|bas)|${NAMED}|(?<=\\+ ?)[A-Z](?!\\p{L}))`, 'gu'))) {
    const [, mods = '', key = ''] = m;
    if (!ARROW.test(key)) add(mods, key === 'barre d’espacement' ? 'espace' : key.toLowerCase());
    else {
      if (!/gauche|droite/.test(key)) add(mods, 'haut-bas');
      if (!/haut|bas/.test(key)) add(mods, 'gauche-droite');
    }
  }
  // Lettre seule : « e modifie », « la touche f ». « a » et « y » sont des mots.
  if (single) for (const m of t.matchAll(/(?<![\p{L}’+]|\+ )[b-xz](?= \p{L})/gu)) add('', m[0]);
  return out;
}

const listed = (...titles: string[]) => {
  const groups = SHORTCUT_GROUPS.filter((g) => titles.includes(g.title));
  expect(groups.map((g) => g.title)).toEqual(titles);
  return new Set(groups.flatMap((g) => g.rows.flatMap((r) => (/^[A-Z]$/.test(r.keys) ? [r.keys.toLowerCase()] : [...keysIn(r.keys)]))));
};

describe('automatismes-11 — la liste des raccourcis est complète', () => {
  it.each([
    ['Kanban', [KEYBOARD_HINT, LANES_HINT, CARD_KEYS_HINT, UNDO_HINT, HEADER_HINT], ['Kanban']],
    ['filtre', [FILTER_HELP], ['Listes, Kanban, calendrier et planning']],
    ['découpage', [TREE_HELP], ['Liste, affichage « Arbre » (découpage)']],
    ['planning', [GANTT_HINT], ['Planning (Gantt), dans la liste sous le diagramme']],
    ['équipe', [TEAM_HINT], ['Planning, affichage « Équipe »']],
    ['calendrier', [CALENDAR_HINT], ['Calendrier']],
    ['planning d’un modèle', [/(?<=pour les enchaîner\. )Au clavier : [^<]*/.exec(source('features/projects/project-templates/TemplatePlanning.tsx'))![0]], ['Planning d’un modèle de projet']],
    ['schéma', [helpOf('features/diagrams/DiagramEditor.tsx')], ['Partout', 'Tableau blanc et schémas', 'Schémas (carte d’idées, procédure, organigramme)']],
    ['tableau blanc', [helpOf('features/diagrams/WhiteboardEditor.tsx')], ['Partout', 'Tableau blanc et schémas', 'Tableau blanc']],
  ] as const)('%s : chaque touche de ses phrases d’aide y est', (_, hints, titles) => {
    const said = new Set(hints.flatMap((h) => [...keysIn(h, h === CARD_KEYS_HINT || h === FILTER_HELP)]));
    expect(said.size).toBeGreaterThan(0);
    const list = listed(...titles);
    expect([...said].filter((k) => !list.has(k))).toEqual([]);
  });

  it('partout ailleurs, une combinaison écrite à l’écran est dans la liste', () => {
    const list = listed(...SHORTCUT_GROUPS.map((g) => g.title));
    const missing: string[] = [];
    for (const f of Object.keys(SOURCES).map((x) => x.replace('../../src/renderer/', '')).filter((x) => !x.endsWith('shortcuts-help.tsx'))) {
      const shown = source(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$|\s\/\/ .*$/gm, '');
      // Ctrl + C appartient au système.
      for (const k of keysIn(shown)) if (k.includes('+') && k !== 'ctrl+c' && !list.has(k)) missing.push(`${f} : ${k}`);
    }
    expect(missing).toEqual([]);
  });

  it('une ligne par touche dans chaque groupe, 25 mots au plus', () => {
    for (const g of SHORTCUT_GROUPS) {
      expect(new Set(g.rows.map((r) => r.keys)).size, g.title).toBe(g.rows.length);
      for (const r of g.rows) for (const s of r.does.split(/(?<=\.) /)) expect(s.split(/\s+/).length, s).toBeLessThanOrEqual(25);
    }
  });
});
