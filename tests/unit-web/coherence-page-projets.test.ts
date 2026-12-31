/**
 * Page « Projets » : la même carte dit la même chose sous chaque filtre, un projet clôturé ou archivé n'alerte plus (cycle-12) ;
 * « Modifié le » suit le contenu du projet, comme « Dernière activité » du portefeuille (coherence-15). Rendu statique, lectures données.
 */
import { createElement } from 'react';
import { ToastProvider } from '../../src/renderer/components/toast';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const project = (id: string, name: string, status: string) => ({
  id, name, status, code: null, description: '', methodKey: 'm', methodVersion: '1.0.0', methodName: 'Méthode', fields: {}, currentPhase: null,
  createdAt: '2026-12-01T08:00:00.000Z', createdBy: '', updatedAt: '2026-12-02T09:00:00.000Z', updatedBy: '', rev: 1, counts: { total: 9, todo: 8, active: 0, done: 1 },
});
const PROJECTS = [project('p1', 'Nouveau site', 'active'), project('p2', 'Ancien site', 'archived')];
const row = (projectId: string, status: string) => ({ projectId, status, blocked: { applicable: true, value: [{}] }, overdue: { applicable: true, value: [{}, {}, {}] }, lastActivity: { at: '2026-12-20T14:30:00.000Z' } });
let overview: unknown;
let filter = 'all';
/** Réglages d'affichage de la personne ; `null` : pas encore lus. */
let prefs: unknown = null;
/** Liste sous le filtre, puis liste complète (`undefined` : pas encore lue). */
let listed: unknown[] = PROJECTS;
let everyone: unknown[] | undefined = PROJECTS;
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => unknown) => {
    const src = String(fn);
    return { data: src.includes('portfolio.overview') ? overview : src.includes("deleted: 'only'") || src.includes('deleted: "only"') ? [] : src.includes('projects.list') ? (src.includes('status') ? listed : everyone) : undefined, loading: false, error: null, failed: false, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/features/projects/use-project-marks', () => ({
  useProjectMarks: () => ({ loading: false, canSave: true, cannotSaveReason: null, favorites: ['p2'], recent: [], isFavorite: (id: string) => id === 'p2', toggleFavorite: async () => 'added', clearRecent: async () => undefined }),
}));
vi.mock('../../src/renderer/shell/menu/usePreferences', async (orig) => ({ ...(await orig<object>()), usePrefs: () => prefs }));
vi.mock('../../src/renderer/features/projects/module-panels', () => ({ ModulePanels: () => null }));
vi.mock('../../src/renderer/shell/navigation', async (orig) => ({ ...(await orig<object>()), useNavigation: () => ({ navigate: () => undefined, route: { kind: 'projects', filter } }) }));

const { ProjectsPage } = await import('../../src/renderer/features/projects/ProjectsPage');
const { neutralDateTime } = await import('../../src/renderer/features/projects/copy-text');
/** La page, avec les avis de l'application comme dans la vraie fenêtre. */
const page = () => renderToStaticMarkup(createElement(ToastProvider, null, createElement(ProjectsPage)));
/** Texte de chaque carte (favoris compris), par nom de projet. */
const cards = (name: string) =>
  [...page().matchAll(/<button type="button" class="(?:project|mark)-card">([\s\S]*?)<\/button>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).filter((t) => t.includes(name));

beforeEach(() => {
  filter = 'all';
  prefs = null;
  listed = everyone = PROJECTS;
  overview = { rows: [row('p1', 'active'), row('p2', 'archived')] };
});

describe('carte d’un projet', () => {
  it('retards d’un projet actif seulement, dans la liste comme dans les favoris', () => {
    expect(cards('Nouveau site')).toHaveLength(1);
    expect(cards('Nouveau site')[0]).toContain('3 éléments en retard');
    expect(cards('Ancien site')).toHaveLength(2);
    for (const text of cards('Ancien site')) expect(text).not.toMatch(/en retard|bloqué/);
  });

  it('« Modifié le » est la date du dernier changement dans le projet', () => {
    expect(cards('Nouveau site')[0]).toContain(`Modifié le ${neutralDateTime('2026-12-20T14:30:00.000Z')}`);
    // Journal pas encore lu : aucune date plutôt qu'une date qui changerait sous les yeux.
    overview = undefined;
    expect(cards('Nouveau site')[0]).not.toContain('Modifié le');
  });
});

describe('aucun projet actif', () => {
  it('« premier projet » n’est dit qu’une fois la liste complète lue ; des projets archivés se retrouvent', () => {
    filter = 'active';
    listed = [];
    everyone = undefined;
    expect(page()).not.toMatch(/Créer mon premier projet|Aucun projet/);
    everyone = [PROJECTS[1]];
    expect(page()).toContain('Aucun projet actif pour l’instant');
    expect(page()).toContain('Filtrer les projets');
    everyone = [];
    expect(page()).toContain('Créer mon premier projet');
  });
});

describe('projet d’exemple (D-1102)', () => {
  it('proposé seulement une fois la liste complète lue : celui qui existe s’ouvre, il n’est pas créé deux fois', () => {
    prefs = { canSave: true, start: { example: 'p1' } };
    everyone = undefined;
    expect(page()).not.toMatch(/projet d’exemple/);
    everyone = PROJECTS;
    expect(page()).toContain('Ouvrir le projet d’exemple');
    expect(page()).not.toContain('Ouvrir un projet d’exemple');
    everyone = [PROJECTS[1]];
    expect(page()).toContain('Ouvrir un projet d’exemple');
  });
});
