/**
 * TL3 — le filtre commun ne fait rien avancer et ne change aucun nombre du projet (D-66, D-69, D-84) : appliquer la règle pure sur les
 * éléments d'un projet laisse le tableau de bord, le cockpit, les rappels, le portefeuille et la liste des projets identiques à
 * l'octet près, et n'écrit aucun événement au Journal. Balayages statiques (fichiers lus comme du texte, jamais importés) : aucun code
 * du noyau ni du serveur ne cite le filtre, et les trois vues passent par le hook commun sans appeler elles-mêmes les lectures.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { computeReminders } from '../../src/core/reminders/compute';
import { EMPTY_FILTER, applyToItems, makeFilterEnv, type KanbanFilter } from '../../src/renderer/features/projects/views/kanban-filter';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const TODAY = '2026-10-29';

function withoutActivity(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(withoutActivity);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'lastActivity').map(([k, x]) => [k, withoutActivity(x)]));
  return v;
}

describe('appliquer le filtre ne change aucun nombre du projet', () => {
  it('relevé avant, pendant et après plusieurs filtres : identique à l’octet près ; Journal inchangé', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const p = await app.call('projects.create', { name: 'À étapes', methodKey: 'builtin.simple' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'En retard', fields: { echeance: '2026-10-02' } });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'À venir', fields: { echeance: '2026-12-01' } });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Sans date' });
    const detail = await app.call('projects.get', { id: p.id });
    const def = detail.method.definition;
    const survey = async () => {
      const items = await app.call('items.list', { projectId: p.id, includeDeleted: true });
      return JSON.stringify({
        projects: await app.call('projects.list', {}),
        overview: withoutActivity(await app.call('portfolio.overview', { today: TODAY })),
        cockpit: computeCockpit(def, items, TODAY),
        reminders: computeReminders([{ id: p.id, name: p.name, definition: def, items }], TODAY),
        items,
        events: (await app.call('history.list', { projectId: p.id, limit: 500 })).length,
      });
    };
    const before = await survey();
    const items = await app.call('items.list', { projectId: p.id });
    const fenv = makeFilterEnv({ def, items, assignments: [], late: new Set(), today: TODAY, me: 'Camille' });
    const filters: KanbanFilter[] = [
      { ...EMPTY_FILTER, text: 'retard' },
      { ...EMPTY_FILTER, due: ['none'] },
      { ...EMPTY_FILTER, due: ['late', 'month'], mine: true },
      { ...EMPTY_FILTER, text: 'zzz' },
    ];
    for (const f of filters) {
      applyToItems(items, f, fenv);
      expect(await survey()).toBe(before);
    }
    expect(JSON.stringify(items)).toBe(JSON.stringify(await app.call('items.list', { projectId: p.id })));
  });
});

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|mjs|js)$/.test(name)) out.push(full);
  }
  return out;
}

describe('balayage des sources', () => {
  const root = process.cwd();
  const views = join(root, 'src/renderer/features/projects/views');
  const read = (f: string) => readFileSync(join(views, f), 'utf8');

  it('aucun fichier du noyau ni du serveur n’importe le filtre, son hook ni la mémoire de l’écran', () => {
    const offenders: string[] = [];
    for (const dir of ['src/core', 'src/backend']) {
      for (const file of walk(join(root, dir))) {
        if (/kanban-filter|use-shared-filter|projectNavAdapter/.test(readFileSync(file, 'utf8'))) offenders.push(relative(root, file).split(sep).join('/'));
      }
    }
    expect(offenders).toEqual([]);
  });

  for (const f of ['ListView.tsx', 'CalendarView.tsx', 'TimelineView.tsx']) {
    it(`${f} : hook commun et barre « éléments » ; aucune lecture ni écriture directe`, () => {
      const t = read(f);
      expect(t).toContain('useViewFilter');
      // F1 (D-384) : la Liste passe ses outils à la barre (`inline={…}`), dont le texte contient des `>` : la barre est cherchée par son ouverture.
      expect(t).toMatch(/<KanbanFilterBar\s+\{\.\.\.filter\.barProps\}/);
      expect(t).not.toMatch(/label\.get|board\.getDone|history\.|\bcall\(/);
    });
  }

  it('le hook commun n’écrit rien et ne cite aucune méthode du noyau', () => {
    const t = read('use-shared-filter.ts');
    expect(t).not.toMatch(/board\.getDone|label\.get|\bcall\(|summary/);
  });

  it('le filtre ne reçoit jamais d’identifiant à envoyer : le hook et la barre n’appellent aucune méthode', () => {
    for (const f of ['use-shared-filter.ts', 'KanbanFilterBar.tsx', 'kanban-filter.ts']) expect(read(f), f).not.toMatch(/(?<![.\w])call\(|invoke\(/);
  });
});
