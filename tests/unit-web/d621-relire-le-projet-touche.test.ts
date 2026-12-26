/** D-621 : « Mon travail » ne relit, après une écriture, que le projet touché et ceux qui dépendent de lui. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ made: [] as { method: string; projectId?: string }[], failing: null as string | null, self: 'Lou' }));
const def = { key: 'm', version: '1', name: 'M', phases: [], objectTypes: [{ key: 'jalon', label: 'Jalon', traits: ['milestone'], fields: [], roles: {} }], workflows: [], views: [], projectFields: [] };
vi.mock('../../src/renderer/api/client', async (original) => ({
  ...(await original<object>()),
  call: async (method: string, p?: { id?: string; projectId?: string }) => {
    const projectId = p?.projectId ?? p?.id;
    calls.made.push({ method, ...(projectId ? { projectId } : {}) });
    if (calls.failing === `${method} ${projectId}`) throw Object.assign(new Error('lecture impossible'), { code: 'INTERNAL' });
    if (method === 'projects.list') return ['a', 'b', 'c'].map((id) => ({ id, name: id, code: null, status: 'active' }));
    if (method === 'projects.get') return { method: { definition: def } };
    if (method === 'items.list') return [{ id: `i-${projectId}`, projectId, typeKey: 'jalon', ref: 'J-1', title: 'J', state: null, fields: {}, deletedAt: null }];
    if (method === 'workcal.get') return { team: null, people: [], projects: [] };
    if (method === 'portfolio.dependencies') return { edges: projectId === 'b' ? [{ linkId: 'l', upstream: { projectId: 'a' }, downstream: { projectId: 'b' }, conflicts: [] }] : [] };
    if (method === 'people.list') return { people: [{ id: 'p', name: calls.self, me: true, aliases: [] }] };
    if (method === 'profile.get') return { name: 'Lou' };
    if (method === 'timesheets.week') return { configured: true, unit: 'h', days: [], self: null, rows: [] };
    return [];
  },
}));

import { ProjectCache } from '../../src/renderer/api/project-cache';
import { loadMyWork, type ProjectWork } from '../../src/renderer/features/my-work/data';
import { WorkCache } from '../../src/renderer/features/my-work/work-cache';
import { loadWeekAll } from '../../src/renderer/features/timesheets/week-all';

const read = (method: string): string[] => calls.made.filter((c) => c.method === method).map((c) => c.projectId!).sort();

describe('« Mon travail » : relecture du seul projet touché', () => {
  beforeEach(() => {
    calls.made = [];
    calls.failing = null;
  });
  const load = async (cache: WorkCache<ProjectWork>, me = 'Lou') => {
    calls.made = [];
    return loadMyWork(async () => ({ name: me }), { stageExits: true, milestones: true, cache });
  };

  it('relit le projet touché et celui dont un élément l’attend, pas les autres', async () => {
    const cache = new WorkCache<ProjectWork>();
    const first = await load(cache);
    expect(read('items.list')).toEqual(['a', 'b', 'c']);
    cache.changed([{ projectId: 'c', entityKind: 'item' }]);
    const second = await load(cache);
    expect(read('items.list')).toEqual(['c']);
    expect(second.projects.map((p) => p.project.id)).toEqual(['a', 'b', 'c']);
    expect(second.projects[0]).toEqual(first.projects[0]);
    cache.changed([{ projectId: 'a', entityKind: 'item' }]);
    await load(cache);
    expect(read('items.list')).toEqual(['a', 'b']);
  });

  it('relit tout après un changement sans projet, un lien, ou une autre personne', async () => {
    const cache = new WorkCache<ProjectWork>();
    for (const notice of [{ projectId: null, entityKind: 'method' as const }, { projectId: 'a', entityKind: 'link' as const }]) {
      await load(cache);
      cache.changed([notice]);
      await load(cache);
      expect(read('items.list')).toEqual(['a', 'b', 'c']);
    }
    await load(cache, 'Sam');
    expect(read('items.list')).toEqual(['a', 'b', 'c']);
  });

  it('relit tout quand un projet qui n’était plus lu revient de la corbeille', async () => {
    const cache = new WorkCache<ProjectWork>();
    await load(cache);
    cache.changed([{ projectId: 'c', entityKind: 'project' }]);
    await load(cache);
    expect(read('items.list')).toEqual(['c']);
    cache.changed([{ projectId: 'corbeille', entityKind: 'project' }]);
    await load(cache);
    expect(read('items.list')).toEqual(['a', 'b', 'c']);
  });

  it('refait à la relecture suivante ce qui n’a pas pu être lu', async () => {
    const cache = new WorkCache<ProjectWork>();
    calls.failing = 'meetings.list b';
    expect((await load(cache)).projects[1]!.failed).toEqual(['meetings.list']);
    calls.failing = null;
    expect((await load(cache)).projects[1]!.failed).toEqual([]);
    expect(read('items.list')).toEqual(['b']);
  });

  it('ne garde pas une lecture pendant laquelle un projet dont elle dépend a changé', async () => {
    const cache = new WorkCache<string>();
    const others = new Set(['a']);
    await cache.get('b', '', async () => {
      cache.changed([{ projectId: 'a', entityKind: 'item' }]);
      return { value: 'ancien', others, whole: true };
    });
    expect(await cache.get('b', '', async () => ({ value: 'neuf', others, whole: true }))).toBe('neuf');
  });

  it('temps de la semaine : seul le projet touché est relu, une autre semaine relit tout', async () => {
    const cache = new ProjectCache<Awaited<ReturnType<typeof loadWeekAll>>['projects'][number]['week']>();
    const week = async (day: string) => {
      calls.made = [];
      await loadWeekAll(day, undefined, cache);
      return read('timesheets.week');
    };
    expect(await week('2026-12-21')).toEqual(['a', 'b', 'c']);
    cache.changed([{ projectId: 'b', entityKind: 'item' }]);
    expect(await week('2026-12-21')).toEqual(['b']);
    expect(await week('2026-12-28')).toEqual(['a', 'b', 'c']);
    // Fiche « moi » inscrite pendant l'écriture d'un élément : aucun avis n'est émis, la semaine de chaque projet change pourtant.
    calls.self = 'Lou Martin';
    expect(await week('2026-12-28')).toEqual(['a', 'b', 'c']);
    cache.changed([{ projectId: 'a', entityKind: 'workspace' }]);
    expect(await week('2026-12-28')).toEqual(['a', 'b', 'c']);
  });
});
