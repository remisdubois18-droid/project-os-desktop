/**
 * Fiche `uc08-visibilite`, tranche T0 (UC-08, UC-36 « aucun échec silencieux ») : un écran dont la lecture de base
 * s'est abstenue ou a été refusée l'explique, au lieu de charger sans fin ou d'afficher un refus brut.
 *
 * - Choix du message de la page d'un projet par l'aperçu de `projects.get` (`partial`, `no`).
 * - Page d'un projet : lecture de base abstenue (`null`) → message, jamais « Chargement… » ; chargement en cours →
 *   « Chargement… » (garde) ; copie reçue (Lou, Ocap) → la page de la copie est rendue (garde).
 * - « Projets », « Mon travail », « Réunions » : un `FORBIDDEN` de `projects.list` est rendu par un message expliqué
 *   avec « Détails » (message du noyau) ; toute autre erreur garde le bandeau d'erreur (garde).
 * - Règle de la tranche (aucun appel contrôlé ajouté, retiré ni conditionné) : la suite d'appels de `loadMyWork()` et de
 *   `loadAllMeetings()` est celle de la tête (`47bfdf1b`), écrite en dur, pour Tia (le type « action », poste
 *   détenteur), Lou (« @moi », poste à copie), Ocap (« Lire un objet » seul, titulaire d'une copie) et Carla (« @moi »,
 *   sans « Lister les projets », poste détenteur). Lou et Ocap : le projet copié est rendu.
 *
 * Rendu par `react-dom/server`, comme `ux-mon-travail-copie.test.ts` ; `useQuery` simulé (états donnés dans l'ordre des
 * appels du rendu), noyau simulé pour les chargeurs (`call`).
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// ---------------------------------------------------------------- états de `useQuery`, dans l'ordre des appels
interface State {
  data?: unknown;
  error?: unknown;
  loading?: boolean;
}
let states: State[] = [];
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: () => {
    const s = states.shift() ?? {};
    return { data: s.data, error: s.error ?? null, loading: s.loading ?? false, reload: () => undefined };
  },
}));

// ---------------------------------------------------------------- noyau simulé pour les chargeurs
type Decision = 'granted' | 'partial' | 'denied';
interface Profile {
  /** Aperçu des droits de l'espace pour les lectures des chargeurs. */
  workspace: Record<string, Decision>;
  /** Aperçu par projet. */
  project: Record<string, Decision>;
  /** Projet rendu par `projects.list` (`null` : liste refusée). */
  listed: { id: string; name: string; copy?: true } | null;
}
let profile: Profile;
const calls: string[] = [];
const forbidden = () => Object.assign(new Error('Accès refusé : « Lister les projets » n’est pas accordé à votre compte.'), { code: 'FORBIDDEN' });

vi.mock('../../src/renderer/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/renderer/api/client')>();
  return (await import('../helpers/client-pin-mock')).withPinned({
    ...actual,
    call: vi.fn(async (method: string, params?: { projectId?: string; id?: string }) => {
      await Promise.resolve();
      const projectId = params?.projectId ?? params?.id;
      calls.push(projectId ? `${method}:${projectId}` : method);
      if (method === 'access.status') return { team: true, currentAccount: { id: 'acc', name: 'Compte' } };
      if (method === 'access.myPermissions') {
        const table = params?.projectId ? profile.project : profile.workspace;
        return { account: { id: 'acc', name: 'Compte', active: true }, capabilities: Object.entries(table).map(([m, decision]) => ({ method: m, decision })), reach: [] };
      }
      if (method === 'projects.list') {
        if (!profile.listed) throw forbidden();
        return [{ ...profile.listed, counts: { total: 1, todo: 1, active: 0, done: 0, cancelled: 0, none: 0 } }];
      }
      if (method === 'projects.get') return { method: { definition: { types: [], workflows: [] } } };
      if (method === 'meetings.list') return [];
      return [];
    }),
    onAppEvent: () => () => undefined,
  });
});
vi.mock('../../src/core/domain/cockpit', () => ({ computeCockpit: () => ({ overdue: [], pendingDecisions: [] }) }));

// ---------------------------------------------------------------- écrans
vi.mock('../../src/renderer/components/toast', () => ({
  useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }),
}));
vi.mock('../../src/renderer/shell/menu/usePreferences', () => ({ usePrefs: () => null }));
vi.mock('../../src/renderer/features/projects/module-panels', () => ({ ModulePanels: () => null }));
vi.mock('../../src/renderer/features/projects/NewProjectWizard', () => ({ NewProjectWizard: () => null }));

(globalThis as unknown as { window: object }).window = {};

const { ApiError } = await import('../../src/renderer/api/client');
const { NavigationContext } = await import('../../src/renderer/shell/navigation');
const { partialReadMessage, PARTIAL_PROJECT_MESSAGE, NO_PROJECT_MESSAGE, LIST_REFUSED_MESSAGE } = await import('../../src/renderer/features/projects/partial-read-notice');
const { ProjectPage } = await import('../../src/renderer/features/projects/ProjectPage');
const { ProjectsPage } = await import('../../src/renderer/features/projects/ProjectsPage');
const { MyWorkPage } = await import('../../src/renderer/features/my-work/MyWorkPage');
const { loadMyWork } = await import('../../src/renderer/features/my-work/data');
const { AllMeetingsPage, loadAllMeetings } = await import('../../src/renderer/features/meetings/AllMeetingsPage');

const nav = { route: { kind: 'projects' }, navigate: () => undefined, setLeaveGuard: () => undefined } as never;
const render = (page: ReactElement) => renderToStaticMarkup(createElement(NavigationContext.Provider, { value: nav }, page));

const READS = ['projects.get', 'items.list', 'meetings.list', 'proposals.list'] as const;
const all = (d: Decision): Record<string, Decision> => Object.fromEntries(READS.map((m) => [m, d]));
/** Surface d'une copie reçue (`COPY_READ_METHODS`) : le projet et ses objets, ni réunions ni propositions. */
const COPY: Record<string, Decision> = { 'projects.get': 'granted', 'items.list': 'granted', 'meetings.list': 'denied', 'proposals.list': 'denied' };

const PROFILES: Record<'Tia' | 'Lou' | 'Ocap' | 'Carla', Profile> = {
  Tia: { workspace: all('partial'), project: all('partial'), listed: { id: 'alpha', name: 'Alpha' } },
  Lou: { workspace: all('partial'), project: COPY, listed: { id: 'alpha', name: 'Alpha', copy: true } },
  Ocap: { workspace: all('denied'), project: COPY, listed: { id: 'alpha', name: 'Alpha', copy: true } },
  Carla: { workspace: all('partial'), project: all('partial'), listed: null },
};

beforeEach(() => {
  states = [];
  calls.length = 0;
});

describe('T0 : choix du message de la page d’un projet', () => {
  it('« partie » et « non » ont chacun leur message ; « oui » (liste des éléments abstenue) dit « partie »', () => {
    expect(partialReadMessage('partial')).toBe('Votre compte ne lit qu’une partie de ce projet. La vue partielle n’est pas encore disponible sur ce poste.');
    expect(partialReadMessage('no')).toBe('Votre compte ne lit pas ce projet.');
    expect(partialReadMessage('yes')).toBe(PARTIAL_PROJECT_MESSAGE);
  });
});

/**
 * États de `useQuery` de `ProjectPage`, dans l'ordre : compte, projet, éléments, lecture de chaque élément (`useReadsEachItem`,
 * EQUIPE-DROITS 1b, relance 1, (f) ; en cours par défaut), phases, propositions, puis l'aperçu de `PartialReadNotice`.
 */
const projectStates = (detail: State, items: State, permission?: unknown, readsEach: State = { loading: true }): State[] => [
  { data: { team: true, currentAccount: { id: 'acc' } } },
  detail,
  items,
  readsEach,
  { data: null },
  { data: null },
  ...(permission === undefined ? [] : [{ data: permission }]),
];

describe('T0 : page d’un projet dont la lecture de base s’est abstenue', () => {
  it('aperçu « partie » (Tia, Oto, Carla, Mia) : message, lien vers « Membres et rôles », jamais « Chargement… »', () => {
    states = projectStates({ data: null }, { data: null }, 'partial');
    const html = render(createElement(ProjectPage, { projectId: 'alpha' }));
    expect(html).toContain('data-testid="partial-read-notice"');
    expect(html).toContain(PARTIAL_PROJECT_MESSAGE);
    expect(html).toContain('Ouvrir « Membres et rôles »');
    expect(html).not.toContain('Chargement…');
  });

  it('aperçu « non » (Gil, invité sans rôle) : « Votre compte ne lit pas ce projet. »', () => {
    states = projectStates({ data: null }, { data: null }, 'no');
    const html = render(createElement(ProjectPage, { projectId: 'alpha' }));
    expect(html).toContain(NO_PROJECT_MESSAGE);
    expect(html).not.toContain(PARTIAL_PROJECT_MESSAGE);
    expect(html).not.toContain('Chargement…');
  });

  it('lecture de chaque élément en échec ou rendue : le message ne dépend que de l’aperçu, jamais « Chargement… »', () => {
    for (const readsEach of [{ error: new Error('panne') }, { data: false }, { data: true }] as State[]) {
      states = projectStates({ data: null }, { data: null }, 'partial', readsEach);
      const html = render(createElement(ProjectPage, { projectId: 'alpha' }));
      expect(html).toContain(PARTIAL_PROJECT_MESSAGE);
      expect(html).not.toContain('Chargement…');
    }
  });

  it('projet lu, liste des éléments abstenue : message « partie », jamais « Chargement… »', () => {
    states = projectStates({ data: { project: { id: 'alpha' }, method: { definition: {} } } }, { data: null }, 'yes');
    const html = render(createElement(ProjectPage, { projectId: 'alpha' }));
    expect(html).toContain(PARTIAL_PROJECT_MESSAGE);
    expect(html).not.toContain('Chargement…');
  });

  it('garde : lecture en cours → « Chargement… », aucun message', () => {
    states = projectStates({ loading: true }, { loading: true });
    const html = render(createElement(ProjectPage, { projectId: 'alpha' }));
    expect(html).toContain('Chargement…');
    expect(html).not.toContain('partial-read-notice');
  });

  it('garde : erreur de lecture du projet → bandeau d’erreur inchangé', () => {
    states = projectStates({ error: new ApiError('NOT_FOUND', 'Projet introuvable.') }, { data: null });
    const html = render(createElement(ProjectPage, { projectId: 'alpha' }));
    expect(html).toContain('role="alert"');
    expect(html).toContain('Projet introuvable.');
    expect(html).not.toContain('partial-read-notice');
  });
});

describe('T0 : liste des projets refusée (« Projets », « Mon travail », « Réunions »)', () => {
  const refused = new ApiError('FORBIDDEN', 'Accès refusé : « Lister les projets » n’est pas accordé à votre compte.');
  const pages: [string, () => ReactElement, (error: unknown) => State[]][] = [
    ['Projets', () => createElement(ProjectsPage), (error) => [{ error }, { data: { reach: [] } }, { data: null }]],
    ['Mon travail', () => createElement(MyWorkPage), (error) => [{ error }]],
    ['Réunions', () => createElement(AllMeetingsPage), (error) => [{ error }, { data: [] }]],
  ];

  for (const [name, page, stateFor] of pages) {
    it(`${name} : message expliqué, « Détails » avec le message du noyau, aucun refus brut`, () => {
      states = stateFor(refused);
      const html = render(page());
      expect(html).toContain('data-testid="list-refused-notice"');
      expect(html).toContain(LIST_REFUSED_MESSAGE);
      expect(html).toContain('<summary>Détails</summary>');
      expect(html).toContain(refused.message);
      expect(html).toContain('Ouvrir « Membres et rôles »');
      expect(html).not.toContain('role="alert"');
    });

    it(`${name} : garde — une autre erreur garde le bandeau d’erreur`, () => {
      states = stateFor(new ApiError('INTERNAL', 'Base indisponible.'));
      const html = render(page());
      expect(html).toContain('role="alert"');
      expect(html).toContain('Base indisponible.');
      expect(html).not.toContain('list-refused-notice');
    });
  }
});

/**
 * Suites d'appels relevées à la tête (`47bfdf1b`, avant T0) avec ce noyau simulé : T0 ne doit en changer aucune
 * (aucun appel contrôlé ajouté, retiré ni conditionné).
 */
const HEAD_MY_WORK: Record<keyof typeof PROFILES, string[]> = {
  Tia: ['access.status', 'access.myPermissions', 'projects.list', 'access.myPermissions:alpha'],
  Lou: ['access.status', 'access.myPermissions', 'projects.list', 'access.myPermissions:alpha', 'projects.get:alpha', 'items.list:alpha'],
  Ocap: ['access.status', 'access.myPermissions', 'projects.list', 'access.myPermissions:alpha', 'projects.get:alpha', 'items.list:alpha'],
  Carla: ['access.status', 'access.myPermissions', 'projects.list'],
};
const HEAD_MEETINGS: Record<keyof typeof PROFILES, string[]> = {
  Tia: ['access.status', 'access.myPermissions', 'projects.list', 'access.myPermissions:alpha'],
  Lou: ['access.status', 'access.myPermissions', 'projects.list', 'access.myPermissions:alpha'],
  Ocap: ['access.status', 'access.myPermissions', 'projects.list', 'access.myPermissions:alpha'],
  Carla: ['access.status', 'access.myPermissions', 'projects.list'],
};

describe('T0 : suites d’appels de « Mon travail » et de « Réunions » identiques à la tête', () => {
  for (const name of Object.keys(PROFILES) as (keyof typeof PROFILES)[]) {
    it(`${name} : « Mon travail »`, async () => {
      profile = PROFILES[name];
      const run = loadMyWork();
      if (!profile.listed) await expect(run).rejects.toMatchObject({ code: 'FORBIDDEN' });
      else {
        const w = await run;
        // Lou et Ocap : le projet copié est rendu (lu, sans échec ; réunions et propositions hors de la copie).
        if (profile.listed.copy) {
          expect(w.projects.map((p) => p.project.id)).toEqual(['alpha']);
          expect(w.projects[0]!.failed).toEqual([]);
          expect(w.projects[0]!.skipped).toEqual(['meetings.list', 'proposals.list']);
        }
      }
      expect(calls).toEqual(HEAD_MY_WORK[name]);
    });

    it(`${name} : « Réunions »`, async () => {
      profile = PROFILES[name];
      const run = loadAllMeetings();
      if (!profile.listed) await expect(run).rejects.toMatchObject({ code: 'FORBIDDEN' });
      else expect(await run).toMatchObject({ rows: [], refused: 1, failed: 0 });
      expect(calls).toEqual(HEAD_MEETINGS[name]);
    });
  }

  it('Lou et Ocap : « Mon travail » rend le projet copié avec la note de périmètre', async () => {
    for (const name of ['Lou', 'Ocap'] as const) {
      profile = PROFILES[name];
      const w = await loadMyWork();
      states = [{ data: w }];
      const html = render(createElement(MyWorkPage));
      expect(html, name).toContain('data-testid="my-work-copy-note"');
      expect(html, name).not.toContain('list-refused-notice');
      expect(html, name).not.toContain('role="alert"');
    }
  });
});
