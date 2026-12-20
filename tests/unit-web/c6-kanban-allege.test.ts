/**
 * C6 (audit du 18/12/2026, PIL-10 et GES-09) : tableau en colonnes allégé. Rendu statique et textes :
 * - la carte n'a plus qu'un menu « ⋯ » (« Étiquettes… », « Archiver la carte »), toujours visible, jamais posé sur le titre ;
 * - la ligne du tableau dit une seule phrase sur le statut (plus de « Vos colonnes : à votre idée. », plus de « Changer… ») ;
 * - le menu du tableau ne porte que des gestes du tableau ; « Automatisations » et « Règles automatiques » se distinguent ;
 * - le lexique et l'aide disent la même chose que l'écran (déplacer une carte change son statut, par défaut).
 * Le geste réel (souris, clavier, focus) est essayé par `tests/e2e/c6-kanban-allege.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { boardMenuEntries } from '../../src/core/domain/board-menu';
import { FUNCTION_TOPICS } from '../../src/renderer/features/help/functions-help';
import { KanbanBoardMenu } from '../../src/renderer/features/projects/views/KanbanBoardMenu';
import { KanbanCardMenu } from '../../src/renderer/features/projects/views/KanbanCardMenu';
import { KanbanModeNote } from '../../src/renderer/features/projects/views/KanbanModeNote';
import * as COLUMNS from '../../src/renderer/features/projects/views/kanban-columns-messages';
import * as MENU from '../../src/renderer/features/projects/views/kanban-menu-messages';
import * as STATUS from '../../src/renderer/features/projects/views/kanban-status-messages';

// `node:fs` hors du typage du projet web (même astuce que `klibre-ecrans.test.ts`).
const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string };
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;/g, '’').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ');

describe('menu « ⋯ » de la carte', () => {
  const open = (props: Partial<Parameters<typeof KanbanCardMenu>[0]> = {}) =>
    renderToStaticMarkup(createElement(KanbanCardMenu, { itemRef: 'A-12', title: 'Préparer « lundi » & plus', labels: { hasLabels: false, onOpen: () => undefined }, archive: { busy: false, onArchive: () => undefined }, defaultOpen: true, ...props }));
  it('un seul bouton, nommé avec la référence et le titre entiers ; deux entrées qui gardent leurs identifiants d’essai', () => {
    const html = open();
    expect(html.match(/aria-haspopup="menu"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Autres gestes pour la carte A-12 — Préparer « lundi » &amp; plus"');
    expect(html).toContain('data-testid="kanban-card-menu"');
    expect(html).toContain('data-testid="kanban-labels-open"');
    expect(html).toContain('data-testid="kanban-card-archive"');
    const t = text(html);
    expect(t).toContain('Étiquettes…');
    expect(t).toContain('Archiver la carte');
  });
  it('étiquettes déjà posées : « Modifier les étiquettes… »', () => {
    expect(text(open({ labels: { hasLabels: true, onOpen: () => undefined } }))).toContain('Modifier les étiquettes…');
  });
  it('archivage en cours : l’entrée reste atteignable et dit pourquoi elle attend', () => {
    const t = text(open({ archive: { busy: true, onArchive: () => undefined } }));
    expect(t).toContain('Archiver la carte');
    expect(t).toContain(MENU.CARD_ARCHIVE_BUSY);
  });
  it('sans droit (ni étiquettes ni archive) : aucun bouton', () => {
    expect(renderToStaticMarkup(createElement(KanbanCardMenu, { itemRef: 'A-1', title: 'T' }))).toBe('');
  });
  it('une seule entrée offerte : le menu reste (un seul geste, un seul endroit)', () => {
    const t = text(open({ labels: undefined }));
    expect(t).toContain('Archiver la carte');
    expect(t).not.toContain('Étiquettes…');
  });
});

describe('ligne du tableau : une seule phrase', () => {
  const note = (follow?: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
    text(renderToStaticMarkup(createElement(KanbanModeNote, { steps: true, methodName: 'M', limited: false, ...(follow ? { follow } : {}), ...extra } as never)));
  it('plus de « Vos colonnes : à votre idée. » ni de « Changer… »', () => {
    for (const t of [note(), note({ mode: 'oui', canChange: true, noStatusColumn: false }), note({ mode: 'non', canChange: true, noStatusColumn: false })]) {
      expect(t).not.toContain('à votre idée');
      expect(t).not.toContain('Changer…');
    }
  });
  it('« Oui » : « Déplacer une carte change son statut » seule ; sans statut suivi : « … la range, sans changer son statut »', () => {
    const yes = note({ mode: 'oui', canChange: true, noStatusColumn: false });
    expect(yes).toContain(STATUS.FOLLOW_LINE_YES);
    expect(yes).not.toContain(COLUMNS.MODE_LINE);
    expect(note()).toContain(COLUMNS.MODE_LINE);
    expect(note({ mode: 'oui', canChange: true, noStatusColumn: true })).toContain(COLUMNS.MODE_LINE);
  });
  it('lecture limitée : la phrase de repli seule, pas de promesse sur le déplacement', () => {
    const t = note(undefined, { limited: true });
    expect(t).not.toContain(COLUMNS.MODE_LINE);
    expect(t).toContain(COLUMNS.LIMITED_STEPS);
  });
  it('les textes « Pourquoi ? » ne contredisent pas la phrase : celui qui dit « ne change pas » ne sert que hors « Oui »', () => {
    expect(COLUMNS.MODE_STEPS_WHY).toMatch(/^Vous créez.*Ici, le tableau sert à ranger/);
    expect(STATUS.MODE_FOLLOW_WHY).toContain('déplacer une carte dans l’une d’elles change son statut');
  });
});

describe('menu du tableau : seulement des gestes du tableau', () => {
  it('ni export, ni historique, ni clôture du projet', () => {
    const labels = Object.values(MENU.BOARD_ENTRY);
    for (const gone of ['Exporter le projet…', 'Historique du projet', 'Clôturer le projet…', 'Rouvrir le projet…']) expect(labels).not.toContain(gone);
  });
  it('« Boutons et cartes qui se répètent… » et « Règles automatiques… » : deux noms qui disent la différence', () => {
    expect(MENU.BOARD_ENTRY.automations).toBe('Boutons et cartes qui se répètent…');
    expect(MENU.BOARD_ENTRY.rules).toBe('Règles automatiques…');
  });
  it('le réglage du statut est une entrée du menu, offerte seulement avec le droit', () => {
    const base = { status: 'active', copy: false, canColumns: true, canLabels: false } as const;
    expect(boardMenuEntries({ ...base, canStatusFollow: true })).toContain('statusFollow');
    expect(boardMenuEntries(base)).not.toContain('statusFollow');
    const html = renderToStaticMarkup(createElement(KanbanBoardMenu, { keys: ['columns', 'statusFollow'], onSelect: () => undefined, defaultOpen: true }));
    expect(text(html)).toContain('Choisir si déplacer une carte change son statut…');
    expect(html).toContain('data-testid="kanban-board-menu-statusFollow"');
  });
});

describe('lexique et aide d’accord avec l’écran', () => {
  it('le lexique ne dit plus « déplacer une carte ne change pas son statut » sans condition', () => {
    const lexique = fs.readFileSync('docs/guide/LEXIQUE.md', 'utf8');
    const line = lexique.split('\n').find((l) => l.startsWith('| Colonne d\'un tableau Kanban')) ?? '';
    expect(line).not.toMatch(/\| déplacer une carte ne change pas son statut \|/);
    expect(line).toContain('change son statut');
  });
  it('l’aide « Kanban » dit le réglage par défaut et où le changer', () => {
    const all = JSON.stringify(FUNCTION_TOPICS);
    expect(all).not.toContain('Changer… » sur la ligne du tableau');
    expect(all).toContain('Choisir si déplacer une carte change son statut…');
  });
});
