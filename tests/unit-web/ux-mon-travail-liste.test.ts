/**
 * UI-09 (constat C04) — « Mon travail » : tous les éléments atteignables. « Voir les N éléments » sur les encarts
 * tronqués (« En retard », « Décisions à prendre ») ouvre la liste complète de la catégorie : recherche, filtre par
 * projet, total affiché, réinitialisation ; périmètre affiché (« projets actifs accessibles à votre compte ») ;
 * lecture partielle ou échouée visible ; filtre non destructif ; relue = nouvelles données (rien de l'ancien compte).
 * Rendu statique par `react-dom/server`, comme `ux-mon-travail-copie.test.ts` ; le parcours réel (clic, Échap,
 * boucle Tab) relève d'un e2e ultérieur. `data.ts` est repris réel (`importActual`) : seuls le chargement et
 * l'annulation sont simulés — les sélections de liste testées sont celles de l'écran.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MeetingSummary } from '../../src/core/contracts/api/meetings';
import type { Item, ProjectSummary } from '../../src/core/contracts/entities';
import type { CockpitEntry } from '../../src/core/domain/cockpit';
import type { MyWork, ProjectWork } from '../../src/renderer/features/my-work/data';

const summary = (id: string, name: string): ProjectSummary => ({
  id,
  code: null,
  name,
  description: '',
  methodKey: 'builtin.simple',
  methodVersion: '1.3.0',
  status: 'active',
  fields: {},
  currentPhase: null,
  createdAt: '',
  createdBy: '',
  updatedAt: '',
  updatedBy: '',
  rev: 1,
  methodName: 'Méthode simple',
  counts: { total: 0, todo: 0, active: 0, done: 0, cancelled: 0, none: 0 },
});

const entry = (tag: string, n: number, over: Partial<CockpitEntry> = {}): CockpitEntry => ({
  id: `${tag}-${n}`,
  ref: `${tag.toUpperCase()}-${n}`,
  title: `Élément ${tag} ${n}`,
  typeLabel: 'Action',
  stateLabel: 'À faire',
  date: '2026-10-01',
  assignee: null,
  ...over,
});

const entries = (n: number, tag = 'a'): CockpitEntry[] => Array.from({ length: n }, (_, i) => entry(tag, i + 1));

const pw = (id: string, name: string, over: Partial<ProjectWork> = {}): ProjectWork => ({
  project: summary(id, name),
  overdue: [],
  decisions: [],
  meetings: [],
  proposals: [],
  failed: [],
  ...over,
});

const work = (projects: ProjectWork[]): MyWork => ({ today: '2026-10-11', weekEnd: '2026-10-17', projects, activeCount: projects.length });

const item = (n: number): Item => ({
  id: `m-${n}`,
  projectId: 'p-1',
  typeKey: 'meeting',
  ref: `R-${n}`,
  title: `Réunion ${n}`,
  state: 'prevue',
  fields: {},
  origin: { kind: 'manual' },
  createdAt: '',
  createdBy: '',
  updatedAt: '',
  updatedBy: '',
  rev: 1,
  deletedAt: null,
  phase: null,
});

const meeting = (n: number): MeetingSummary => ({
  item: item(n),
  meetingType: 'point',
  meetingTypeLabel: 'Point',
  date: '2026-10-12',
  category: 'todo',
  agendaCount: 0,
  pendingProposals: 0,
  minutesVersion: null,
});

let W: MyWork;

vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: () => ({ data: { ...W, people: [] }, loading: false, error: null }),
}));
// La ligne des durées de conservation (D-1431) a ses propres essais.
vi.mock('../../src/renderer/components/RetentionReminder', () => ({ RetentionLine: () => null }));
vi.mock('../../src/renderer/components/toast', () => ({
  useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }),
}));
// « Confié par vos collègues » (D-540) a ses propres essais.
vi.mock('../../src/renderer/features/my-work/MyWorkHanded', () => ({ HANDED_TITLE: '', HandedOver: () => null, useHandedOver: () => [] }));
vi.mock('../../src/renderer/shell/menu/usePreferences', () => ({ usePrefs: () => null }));
// Les étapes de déroulé du jour (D-819) ont leurs propres essais.
vi.mock('../../src/renderer/components/runsheet-steps', async (orig) => ({ ...(await orig<object>()), useRunsheetSteps: () => ({ mine: [], all: [], today: '2026-10-11', failed: false }) }));
// Le plan du jour (D-563) a ses propres essais.
vi.mock('../../src/renderer/features/projects/time/my-day-store', () => ({ useMyDay: () => ({ data: undefined }), writeMyDay: () => Promise.resolve() }));
vi.mock('../../src/renderer/shell/navigation', () => ({ useNavigation: () => ({ route: { kind: 'my-work' }, navigate: () => undefined }) }));
vi.mock('../../src/renderer/features/projects/module-panels', () => ({ ModulePanels: () => null }));
vi.mock('../../src/renderer/features/projects/NewProjectWizard', () => ({ NewProjectWizard: () => null }));
vi.mock('../../src/renderer/features/my-work/data', async () => ({
  ...(await vi.importActual('../../src/renderer/features/my-work/data')),
  loadMyWork: () => Promise.resolve(W),
  cancelMyWork: () => undefined,
}));

const { MyWorkPage } = await import('../../src/renderer/features/my-work/MyWorkPage');
const { MyWorkFullList } = await import('../../src/renderer/features/my-work/MyWorkFullList');
const { workRows, filterWorkRows, listUnreadProjects } = await import('../../src/renderer/features/my-work/data');

const page = () => renderToStaticMarkup(createElement(MyWorkPage));
const fullList = (kind: 'overdue' | 'decisions', w: MyWork, extra: { initialQuery?: string; initialProject?: string } = {}) =>
  renderToStaticMarkup(createElement(MyWorkFullList, { kind, title: kind === 'overdue' ? 'En retard' : 'Décisions à prendre', work: w, onOpen: () => undefined, onClose: () => undefined, ...extra }));
const countRefs = (html: string) => html.match(/data-item-ref=/g)?.length ?? 0;

describe('encarts tronqués : « Voir les N éléments » (C04)', () => {
  it('0 élément : une phrase à la place des encarts vides, aucun bouton (S1, D-431)', () => {
    W = work([pw('p-1', 'Chantier nord')]);
    const html = page();
    expect(html).toContain('data-testid="my-work-all-clear"');
    expect(html).not.toContain('data-testid="my-work-overdue"');
    // « Nouveau projet » est à côté du titre de l'encart « Mes projets » (D-814) ; aucun bouton dans la phrase.
    expect(html).not.toContain('Créer mon premier projet');
    expect(html.split('Nouveau projet')).toHaveLength(2);
    expect(html.indexOf('Nouveau projet')).toBeGreaterThan(html.indexOf('Mes projets'));
    expect(html).not.toContain('Voir les');
  });

  it('1 élément : la ligne directement, aucun bouton', () => {
    W = work([pw('p-1', 'Chantier nord', { overdue: [entry('a', 1)] })]);
    const html = page();
    expect(html).toContain('data-item-ref="A-1"');
    expect(html).not.toContain('Voir les');
  });

  it('12 éléments : douze lignes, aucun bouton (pas tronqué)', () => {
    W = work([pw('p-1', 'Chantier nord', { overdue: entries(12) })]);
    const html = page();
    expect(countRefs(html)).toBe(12);
    expect(html).not.toContain('Voir les');
  });

  it('25 éléments : douze lignes puis « Voir les 25 éléments » sur chaque encart tronqué', () => {
    W = work([pw('p-1', 'Chantier nord', { overdue: entries(25, 'a'), decisions: entries(25, 'd') })]);
    const html = page();
    expect(countRefs(html)).toBe(24);
    expect(html.match(/Voir les 25 éléments/g)).toHaveLength(2);
    // L'annonce textuelle du surplus (« … et N autres ») est remplacée par l'accès direct.
    expect(html).not.toContain('… et');
    expect(html).not.toMatch(/et \d+ autres/);
  });

  it('réunions de la semaine : jamais tronquées, toutes rendues, aucun bouton', () => {
    W = work([pw('p-1', 'Chantier nord', { meetings: Array.from({ length: 15 }, (_, i) => meeting(i + 1)) })]);
    const html = page();
    expect(countRefs(html)).toBe(15);
    expect(html).not.toContain('Voir les');
  });
});

describe('liste complète de la catégorie', () => {
  it('25 éléments sur deux projets : tous les identifiants atteignables, chacun relié à son projet', () => {
    W = work([
      pw('p-1', 'Chantier nord', { overdue: entries(13, 'a') }),
      pw('p-2', 'Suivi sud', { overdue: entries(12, 'b') }),
    ]);
    const html = fullList('overdue', W);
    expect(html.match(/data-item-id=/g)).toHaveLength(25);
    expect(html).toContain('data-item-ref="A-13" data-item-id="a-13" data-project-id="p-1"');
    expect(html).toContain('data-item-ref="B-1" data-item-id="b-1" data-project-id="p-2"');
    expect(html.match(/data-project-id="p-2"/g)).toHaveLength(12);
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
  });

  it('périmètre, total et contrôles affichés', () => {
    W = work([pw('p-1', 'Chantier nord', { overdue: entries(25) }), pw('p-2', 'Suivi sud', { overdue: entries(1, 'b') })]);
    const html = fullList('overdue', W);
    expect(html).toContain('Éléments de vos projets actifs.');
    expect(html).toContain('26 éléments');
    expect(html).toContain('id="my-work-overdue-full-search"');
    expect(html).toContain('for="my-work-overdue-full-search"');
    expect(html).toContain('type="search"');
    expect(html).toContain('id="my-work-overdue-full-project"');
    expect(html).toContain('for="my-work-overdue-full-project"');
    expect(html).toContain('Tous les projets');
    expect(html).toContain('<option value="p-1">Chantier nord</option>');
    expect(html).toContain('<option value="p-2">Suivi sud</option>');
    // Réinitialisation présente, inactive tant qu'aucun filtre n'est posé (même convention que le Journal).
    expect(html).toContain('Tout montrer');
    expect(html).toContain('disabled=""');
  });

  it('états distingués : vide « aucun élément dans ce périmètre », filtre sans résultat explicite', () => {
    W = work([pw('p-1', 'Chantier nord')]);
    const empty = fullList('overdue', W);
    expect(empty).toContain('Aucun élément dans ce périmètre.');
    expect(empty).toContain('0 élément');
    W = work([pw('p-1', 'Chantier nord', { overdue: entries(25) })]);
    const none = fullList('overdue', W, { initialQuery: 'introuvable' });
    expect(none).toContain('Aucun élément ne correspond aux filtres.');
    expect(none).not.toContain('Aucun élément dans ce périmètre.');
    // Filtre posé : total ramené, réinitialisation active.
    expect(none).toContain('0 élément affiché sur 25');
    expect(none).not.toContain('disabled');
  });

  it('filtre par projet initial : seules les lignes du projet, total ramené', () => {
    W = work([
      pw('p-1', 'Chantier nord', { overdue: entries(20, 'a') }),
      pw('p-2', 'Suivi sud', { overdue: entries(5, 'b') }),
    ]);
    const html = fullList('overdue', W, { initialProject: 'p-2' });
    expect(html.match(/data-item-id=/g)).toHaveLength(5);
    expect(html).toContain('5 éléments affichés sur 25');
    expect(html).not.toContain('data-project-id="p-1"');
  });

  it('lecture échouée visible dans la liste', () => {
    W = work([
      pw('p-1', 'Chantier nord', { overdue: entries(25) }),
      pw('p-3', 'Atelier est', { failed: ['items.list'] }),
      // Sans rapport avec la catégorie : aucune note pour un échec de lecture des réunions.
      pw('p-4', 'Bureau ouest', { failed: ['meetings.list'] }),
    ]);
    const html = fullList('overdue', W);
    expect(html).toContain('1 projet n’a pas pu être lu en entier');
    expect(html.match(/la liste peut être incomplète/g)).toHaveLength(1);
    expect(html).not.toContain('Bureau ouest');
  });
});

describe('sélections de la liste (data.ts réel)', () => {
  it('workRows : même ordre que l’encart (projets puis ordre du noyau), sans limite', () => {
    W = work([
      pw('p-1', 'Chantier nord', { overdue: entries(3, 'a') }),
      pw('p-2', 'Suivi sud', { overdue: entries(2, 'b') }),
    ]);
    const rows = workRows(W, 'overdue');
    expect(rows.map((r) => r.e.id)).toEqual(['a-1', 'a-2', 'a-3', 'b-1', 'b-2']);
    expect(rows.map((r) => r.p.project.id)).toEqual(['p-1', 'p-1', 'p-1', 'p-2', 'p-2']);
    // Chaque ligne garde son projet : la fiche ouverte est celle du bon projet (onOpen(p.project.id, e.id)).
    expect(rows[4]).toMatchObject({ p: { project: { id: 'p-2' } }, e: { id: 'b-2' } });
  });

  it('filterWorkRows : recherche sur référence, titre et projet, sans casse ; filtre projet ; non destructif', () => {
    W = work([
      pw('p-1', 'Chantier nord', { overdue: entries(3, 'a') }),
      pw('p-2', 'Suivi sud', { overdue: [entry('b', 1, { title: 'Refonte du portail' })] }),
    ]);
    const rows = workRows(W, 'overdue');
    const before = rows.length;
    expect(filterWorkRows(rows, 'élément a 2', '').map((r) => r.e.id)).toEqual(['a-2']);
    expect(filterWorkRows(rows, 'A-3', '').map((r) => r.e.id)).toEqual(['a-3']);
    expect(filterWorkRows(rows, 'suivi sud', '').map((r) => r.e.id)).toEqual(['b-1']);
    expect(filterWorkRows(rows, 'portail', '').map((r) => r.e.id)).toEqual(['b-1']);
    expect(filterWorkRows(rows, '', 'p-2').map((r) => r.e.id)).toEqual(['b-1']);
    expect(filterWorkRows(rows, 'élément', 'p-1')).toHaveLength(3);
    expect(filterWorkRows(rows, 'zzz', '')).toEqual([]);
    // Non destructif : la liste passée est inchangée, la réinitialisation (filtres vides) la retrouve entière.
    expect(rows).toHaveLength(before);
    expect(filterWorkRows(rows, '', '')).toHaveLength(before);
    expect(filterWorkRows(rows, '  ', '')).toHaveLength(before);
  });

  it('listUnreadProjects : échecs comptés par catégorie, lectures sans rapport ignorées', () => {
    W = work([
      pw('p-1', 'Chantier nord'),
      pw('p-3', 'Atelier est', { failed: ['projects.get', 'items.list'] }),
      pw('p-4', 'Bureau ouest', { failed: ['meetings.list', 'proposals.list'] }),
    ]);
    expect(listUnreadProjects(W, 'overdue')).toBe(1);
    expect(listUnreadProjects(W, 'decisions')).toBe(1);
  });

  it('données relues : seules les lignes des données courantes sont rendues', () => {
    const first = work([pw('p-1', 'Chantier nord', { overdue: entries(25, 'a') })]);
    const second = work([pw('p-9', 'Autre Espace de travail', { overdue: entries(2, 'z') })]);
    expect(fullList('overdue', first)).toContain('data-item-ref="A-25"');
    const next = fullList('overdue', second);
    expect(next).toContain('data-item-ref="Z-2"');
    expect(next).not.toContain('data-item-ref="A-');
    expect(next.match(/data-item-id=/g)).toHaveLength(2);
  });
});
