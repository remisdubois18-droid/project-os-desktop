/**
 * F3D (UC-42 partiel) — écrans de la copie rendue : fonctions pures et lecture du source (vitest n'inclut que `tests/unit-web/**`).
 * Le comportement réel (bandeau, tableau, éditeur) est prouvé par l'e2e `f3d-retour-lecture-seule`.
 */
import { describe, expect, it } from 'vitest';
import type { ProjectRelayView } from '../../src/core/contracts/api/projectfile';
import { projectWritable, typesWritable } from '../../src/core/domain/project-writable';
import { ACTION_LABEL, relayActions, relayBannerText, relayRedoNote, relayRowView } from '../../src/renderer/features/sharing/relay-messages';

const closed = (o: Partial<ProjectRelayView> = {}): ProjectRelayView => ({
  id: 'r1',
  projectId: 'p1',
  projectName: 'Déménagement',
  role: 'holds',
  kind: 'lend',
  state: 'closed',
  closedReason: 'handed_back',
  counterpartName: 'Paul',
  until: null,
  openedAt: '2026-11-02T10:00:00.000Z',
  closedAt: '2026-11-04T10:00:00.000Z',
  due: { state: 'none', days: 0, text: '' },
  fileWritten: true,
  ...o,
});
/** Sources lues en texte par Vite (`?raw`) : le projet TypeScript de l'interface n'a pas les types de Node. */
const SOURCES = import.meta.glob(
  [
    '../../src/renderer/features/projects/views/KanbanView.tsx',
    '../../src/renderer/features/projects/ProjectPage.tsx',
    '../../src/renderer/features/reminders/data.ts',
    '../../src/renderer/features/my-work/data.ts',
    '../../src/renderer/features/projects/ClosurePanel.tsx',
    '../../src/renderer/features/imports/ImportsTab.tsx',
    '../../src/renderer/features/portfolio/DependenciesTab.tsx',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;
const read = (p: string): string => {
  const source = SOURCES[`../../${p}`];
  if (source === undefined) throw new Error(`Source absente : ${p}`);
  return source;
};

describe('F3D — bandeau', () => {
  it('« Rendu à Paul le 04/11/2026 » pour la ligne rendue la plus récente, sans pronom', () => {
    const t = relayBannerText([closed()], 'p1');
    expect(t).toContain('Rendu à Paul le 04/11/2026');
    expect(t).not.toMatch(/\b(il|elle|lui|ils|elles|eux)\b/i);
  });
  it('null pour les autres lignes fermées, et pour un autre projet', () => {
    for (const reason of ['returned', 'reclaimed', 'superseded', 'handed_on'] as const) expect(relayBannerText([closed({ closedReason: reason })], 'p1')).toBeNull();
    expect(relayBannerText([closed({ role: 'gave' })], 'p1')).toBeNull();
    expect(relayBannerText([closed()], 'autre')).toBeNull();
  });
  it('une ligne ouverte plus récente reprend la main sur le bandeau : « Prêté par Paul »', () => {
    const open = closed({ id: 'r2', state: 'open', closedReason: null, closedAt: null, until: '2026-11-20' });
    expect(relayBannerText([open, closed()], 'p1')).toBe('Prêté par Paul jusqu’au 20/11/2026');
  });
});

describe('F3D — liste des prêts', () => {
  it('une ligne rendue sans fichier a le geste « Rendre le projet » et la note de C7, seulement si elle est la plus récente', () => {
    const r = closed({ fileWritten: false });
    expect(relayActions(r, true)).toEqual(['handBack']);
    expect(ACTION_LABEL.handBack).toBe('Rendre le projet');
    expect(relayRedoNote(r, true)).toBe('Le fichier de retour n’a pas été écrit : choisissez « Rendre le projet » pour le refaire.');
    expect(relayActions(r, false)).toEqual([]);
    expect(relayRedoNote(r, false)).toBeNull();
    expect(relayRowView(r).word).toBe('Rendu');
  });
  it('une ligne rendue avec son fichier garde « Refaire le retour », seulement si elle est la plus récente et que rien n’est en attente', () => {
    expect(relayActions(closed(), true)).toEqual(['redoReturn']);
    expect(relayRedoNote(closed(), true)).toContain(`« ${ACTION_LABEL.redoReturn} »`);
    expect(relayActions(closed({ filePending: true }), true)).toEqual([]);
    for (const other of [relayActions(closed(), false), relayActions(closed({ closedReason: 'returned' }), true), relayActions(closed({ role: 'gave' }), true)]) expect(other).toEqual([]);
    expect(relayRedoNote(closed(), false)).toBeNull();
  });
});

describe('F3D — signal unique', () => {
  it('projectWritable est faux pour une copie rendue, une copie partielle et un projet clos', () => {
    expect(projectWritable({ status: 'active' })).toBe(true);
    expect(projectWritable({ status: 'active', handedBack: { to: 'Paul', at: '2026-11-04T10:00:00.000Z' } })).toBe(false);
    expect(projectWritable({ status: 'active', copy: true })).toBe(false);
    expect(projectWritable({ status: 'archived' })).toBe(false);
    expect(typesWritable({ status: 'active', handedBack: { to: 'Paul', at: '2026-11-04T10:00:00.000Z' } }, { objectTypes: [] }, ['action'])).toBe(false);
  });
  it('le tableau, la fiche, les rappels et « Mon travail » lisent ce signal (lecture du source)', () => {
    expect(read('src/renderer/features/projects/views/KanbanView.tsx')).toMatch(/readOnly = !typesWritable\(ctx\.project, /);
    expect(read('src/renderer/features/projects/ProjectPage.tsx')).toMatch(/projectWritable\(project\)/);
    expect(read('src/renderer/features/reminders/data.ts')).toMatch(/summary\.handedBack/);
    expect(read('src/renderer/features/my-work/data.ts')).toMatch(/p\.handedBack === undefined/);
  });
  it('aucun appel projectfile. neuf hors de features/sharing parmi les fichiers de F3D', () => {
    const files = ['projects/views/KanbanView.tsx', 'projects/ProjectPage.tsx', 'reminders/data.ts', 'my-work/data.ts', 'projects/ClosurePanel.tsx', 'imports/ImportsTab.tsx', 'portfolio/DependenciesTab.tsx'];
    for (const f of files) expect(read(`src/renderer/features/${f}`), f).not.toMatch(/projectfile\./);
  });
});
