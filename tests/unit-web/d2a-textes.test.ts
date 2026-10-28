/**
 * D2a, étapes 4, 5, 7a et 7b : les textes du tableau (étiquettes, filtre, limite de cartes) en français clair. Aucun mot interne
 * (balayage par mots entiers, insensible à la casse, limites de mots Unicode : `\b` ne connaît pas « clé »), pluriels par
 * `plural`, phrases exactes proposées par la fiche (à ratifier : on ne les change pas sans le dire). `ui-plural-unique` ne
 * balaie pas ces nouveaux fichiers : la garde réelle est cet essai.
 */
import { describe, expect, it } from 'vitest';
import * as F from '../../src/renderer/features/projects/views/kanban-filter-messages';
import * as L from '../../src/renderer/features/projects/views/kanban-labels-messages';
import * as M from '../../src/renderer/features/projects/views/kanban-limit-messages';

const INTERNAL = ['workflows?', 'transitions?', 'rangs?', 'revs?', 'clés?', 'identifiants?', 'builtin', 'wip', 'tags?', 'badges?', 'labels?'];
const whole = new RegExp(`(?<![\\p{L}\\p{N}])(?:${INTERNAL.join('|')})(?![\\p{L}\\p{N}])`, 'iu');
const UUID_SHAPE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
/** Mot interne entier, pluriel écrit à la main « (s) » ou forme d'identifiant. */
const bad = (text: string): boolean => whole.test(text) || /\(s\)/.test(text) || UUID_SHAPE.test(text);

/** Toutes les phrases d'un fichier de messages : textes exportés, et résultats des fonctions appelées avec des arguments d'essai. */
function phrases(module: Record<string, unknown>, samples: Record<string, unknown[][]> = {}): string[] {
  const out: string[] = [];
  for (const [name, value] of Object.entries(module)) {
    if (typeof value === 'string') out.push(value);
    else if (Array.isArray(value)) out.push(...value.filter((v): v is string => typeof v === 'string'));
    else if (typeof value === 'function') {
      for (const args of samples[name] ?? [[]]) {
        const r = (value as (...a: unknown[]) => unknown)(...args);
        if (typeof r === 'string') out.push(r);
        else if (Array.isArray(r)) out.push(...r.filter((v): v is string => typeof v === 'string'));
      }
    }
  }
  return out;
}

describe('le détecteur de mots internes', () => {
  it('« rang » seul échoue ; « rangée » et « Ranger » passent ; « clé » entre guillemets échoue', () => {
    expect(bad('Le rang de la carte')).toBe(true);
    expect(bad('Une rangée de cartes')).toBe(false);
    expect(bad('Ranger les cartes')).toBe(false);
    expect(bad('La clé de couleur')).toBe(true);
    expect(bad('la « clé »')).toBe(true);
    expect(bad('Un label rouge')).toBe(true);
    expect(bad('Étiquettes : Urgent')).toBe(false);
    expect(bad('Prune (s)')).toBe(true);
  });
});

describe('étiquettes : textes de l’écran', () => {
  const samples = {
    labelsButtonName: [['A-3', false], ['A-3', true]],
    chipsGroupName: [[['Urgent', 'Client']]],
    labelsDialogTitle: [['A-3']],
    createAndAttach: [['A-3']],
    removeAsk: [['Urgent', 0], ['Urgent', 1], ['Urgent', 3]],
    attachedAnnounce: [['A-3', 'Urgent']],
    detachedAnnounce: [['A-3', 'Urgent']],
    editTitle: [['Urgent']],
  };
  it('aucun mot interne, aucun « (s) », aucune forme d’identifiant', () => {
    const all = phrases(L as unknown as Record<string, unknown>, samples);
    expect(all.length).toBeGreaterThan(15);
    for (const p of all) expect(bad(p), p).toBe(false);
  });
  it('phrases exactes de la fiche', () => {
    expect(L.LABELS_BUTTON).toBe('Étiquettes');
    expect(L.LABELS_BUTTON_EDIT).toBe('Modifier les étiquettes');
    expect(L.chipsGroupName(['Urgent', 'Client'])).toBe('Étiquettes : Urgent, Client');
    expect(L.labelsDialogTitle('A-3')).toBe('A-3 — Étiquettes');
    expect(L.NEW_LABEL).toBe('Nouvelle étiquette');
    expect(L.NEW_LABEL_FIELD).toBe('Nom de l’étiquette');
    expect(L.COLOR_GROUP).toBe('Couleur');
    expect(L.createAndAttach('A-3')).toBe('Créer et poser sur A-3');
    expect(L.LABEL_EDIT).toBe('Modifier');
    expect(L.LABEL_REMOVE).toBe('Retirer l’étiquette…');
    expect(L.LABELS_LIMITED).toBe('Les étiquettes de ce projet ne vous sont pas montrées.');
  });
  it('pluriels par `plural` : « 1 carte », « 3 cartes »', () => {
    expect(L.removeAsk('Urgent', 1)).toContain('1 carte ');
    expect(L.removeAsk('Urgent', 3)).toContain('3 cartes');
    expect(L.removeAsk('Urgent', 3)).not.toMatch(/\(s\)/);
  });
  it('aucune copie locale de `plural` dans le fichier de messages', async () => {
    const nodeFs = 'node:fs';
    const src = ((await import(nodeFs)) as { readFileSync(u: URL, e: string): string }).readFileSync(new URL('../../src/renderer/features/projects/views/kanban-labels-messages.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/(const|function)\s+plural\b/);
    expect(src).toMatch(/from '\.\.\/\.\.\/\.\.\/components\/text'/);
  });
});

describe('filtre : textes de l’écran', () => {
  const samples = {
    hiddenByFilter: [[0], [1], [4]],
    columnCount: [[2, 5]],
    filterSummary: [[{ text: 'rapport', labels: ['Urgent', 'Client'], people: ['Marie'], noLabel: true, noPerson: true, overdue: true, thisWeek: true }]],
    addedButHidden: [['A-7']],
    leftTheFilter: [['A-3']],
  };
  it('aucun mot interne, aucun « (s) », aucune forme d’identifiant', () => {
    const all = phrases(F as unknown as Record<string, unknown>, samples);
    expect(all.length).toBeGreaterThan(12);
    for (const p of all) expect(bad(p), p).toBe(false);
  });
  it('phrases exactes de la fiche', () => {
    expect(F.FILTER_BUTTON).toBe('Filtrer');
    expect(F.FILTER_TITLE).toBe('Filtrer les cartes');
    expect(F.FILTER_NOTE).toBe('Le filtre ne change aucune donnée : il cache seulement des cartes sur cet écran.');
    expect(F.FILTER_TEXT).toBe('Texte (titre ou référence)');
    expect(F.FILTER_NO_LABEL).toBe('Sans étiquette');
    expect(F.FILTER_NO_PERSON).toBe('Sans responsable');
    expect(F.FILTER_CLEAR_ALL).toBe('Effacer le filtre');
    expect(F.BANNER_CLEAR).toBe('Effacer');
    expect(F.hiddenByFilter(4)).toBe('4 cartes masquées par le filtre');
    expect(F.hiddenByFilter(1)).toBe('1 carte masquée par le filtre');
    expect(F.hiddenByFilter(0)).toBe('Le filtre est actif : aucune carte n’est masquée');
    expect(F.columnCount(2, 5)).toBe('2 sur 5');
    expect(F.addedButHidden('A-7')).toBe('A-7 a été ajoutée, mais le filtre la masque.');
  });
  it('aucune copie locale de `plural` dans le fichier de messages', async () => {
    const nodeFs = 'node:fs';
    const src = ((await import(nodeFs)) as { readFileSync(u: URL, e: string): string }).readFileSync(new URL('../../src/renderer/features/projects/views/kanban-filter-messages.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/(const|function)\s+plural\b/);
    expect(src).toMatch(/from '\.\.\/\.\.\/\.\.\/components\/text'/);
  });
});

describe('limite de cartes : textes de l’écran', () => {
  const samples = {
    limitButtonName: [['En cours']],
    limitDialogTitle: [['En cours']],
    alreadyContains: [[7, 3], [7, 7], [1, 1], [2, 9]],
    shownAndLimit: [[2, 'x'], [1, 'x']],
  };
  it('aucun mot interne (« WIP » compris : le mot de l’écran est « Limite de cartes »), aucun « (s) », aucune forme d’identifiant', () => {
    const all = phrases(M as unknown as Record<string, unknown>, samples);
    expect(all.length).toBeGreaterThan(8);
    for (const p of all) expect(bad(p), p).toBe(false);
  });
  it('phrases exactes de la fiche', () => {
    expect(M.LIMIT_BUTTON).toBe('Limite de cartes…');
    expect(M.limitDialogTitle('En cours')).toBe('Limite de cartes de la colonne « En cours »');
    expect(M.LIMIT_FIELD).toBe('Nombre maximum de cartes (laissez vide pour ne pas limiter)');
    expect(M.LIMIT_NOTE).toBe('Une limite n’empêche rien : elle vous prévient quand elle est atteinte ou dépassée.');
    expect(M.LIMIT_SAVE).toBe('Enregistrer');
    expect(M.LIMIT_REMOVE).toBe('Retirer la limite');
    expect(M.LIMIT_CREATE_FIRST).toBe('Créez d’abord une colonne');
    expect(M.alreadyContains(7, 3)).toBe('Cette colonne contient déjà 7 cartes : elle sera signalée comme dépassée.');
    expect(M.CONFIRM_PLACE).toBe('Placer quand même');
    expect(M.CONFIRM_CANCEL).toBe('Annuler');
  });
  it('pluriels par `plural` : « 1 affichée », « 2 affichées »', () => {
    expect(M.shownAndLimit(1, 'x')).toBe('1 affichée · x');
    expect(M.shownAndLimit(2, 'x')).toBe('2 affichées · x');
  });
  it('aucune copie locale de `plural` dans le fichier de messages', async () => {
    const nodeFs = 'node:fs';
    const src = ((await import(nodeFs)) as { readFileSync(u: URL, e: string): string }).readFileSync(new URL('../../src/renderer/features/projects/views/kanban-limit-messages.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/(const|function)\s+plural\b/);
    expect(src).toMatch(/from '\.\.\/\.\.\/\.\.\/components\/text'/);
  });
});
