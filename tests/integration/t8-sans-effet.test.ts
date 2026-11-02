/**
 * T8 — les vues ne font rien avancer et ne changent aucun nombre du projet (D-66, D-69 ; leçons 1 et 3). Les lectures de T8 sont
 * celles de l'écran (`items.list`, `label.get`, `board.get`, `board.getArchive`) plus les règles pures de T8 appliquées aux
 * résultats ; le relevé complet (étape, cockpit, rappels, portefeuille, Journal) est pris avant et après, identique à l'octet près,
 * hors « dernière activité ». Un compte à lecture partielle ne reçoit aucun nom qu'il ne lit pas. Fichier `.ts`, aucun import d'un
 * `.tsx`. Complété à chaque lot (T8a Calendrier et Liste, T8b Planning).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { dayLongName, shiftMonths, shiftWeeks, weekOf, weekTitle } from '../../src/core/domain/calendar-weeks';
import { distinctCount, groupCards } from '../../src/core/domain/card-groups';
import { graduations, monthSegments, planScale, scaleAvailable } from '../../src/core/domain/timeline-scale';
import { labelsOfItem, sortLabels } from '../../src/core/domain/labels';
import { computeReminders } from '../../src/core/reminders/compute';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const TODAY = '2026-11-02';
const WS = { kind: 'workspace' } as const;

function withoutActivity(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(withoutActivity);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'lastActivity').map(([k, x]) => [k, withoutActivity(x)]));
  return v;
}

async function survey(app: BackendApp, projectId: string) {
  const detail = await app.call('projects.get', { id: projectId });
  const items = await app.call('items.list', { projectId, includeDeleted: true });
  const def = detail.method.definition;
  return JSON.stringify({
    projects: withoutActivity(await app.call('projects.list', {})),
    overview: withoutActivity(await app.call('portfolio.overview', { today: TODAY })),
    project: detail.project,
    items,
    cockpit: computeCockpit(def, items, TODAY),
    reminders: computeReminders([{ id: projectId, name: detail.project.name, definition: def, items }], TODAY),
    closure: await app.call('projects.closureOverview', { id: projectId }),
    events: (await app.call('history.list', { projectId, limit: 1000 })).length,
  });
}

async function world() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const p = await app.call('projects.create', { name: 'À étapes', methodKey: 'builtin.simple' });
  const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Secrète A', fields: { echeance: '2026-11-05' } });
  const b = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Autre B', fields: { echeance: '2026-11-05' } });
  const lab = await app.call('label.create', { projectId: p.id, name: 'Étiquette privée', color: 'rouge' });
  const labelId = lab.labels.find((l) => l.name === 'Étiquette privée')!.id;
  await app.call('label.attach', { itemId: a!.id, labelId });
  return { app, p, a: a!, b: b! };
}

describe('lire pour afficher ne change rien (T8a Calendrier et Liste, T8b Planning)', () => {
  it('toutes les lectures de l’écran et les règles de semaine : relevé identique, Journal inchangé', async () => {
    const { app, p } = await world();
    const before = await survey(app, p.id);
    for (let k = 0; k < 3; k++) {
      await app.call('items.list', { projectId: p.id });
      await app.call('label.get', { projectId: p.id });
      for (const iso of ['2026-11-05', '2026-03-29', '2026-12-31']) {
        weekOf(iso);
        weekTitle(iso);
        dayLongName(iso);
        shiftWeeks(iso, 1);
        shiftMonths(iso, -1);
      }
      expect(await survey(app, p.id)).toBe(before);
    }
  });

  it('les règles d’échelle et de regroupement appliquées aux lectures : relevé identique, un seul décompte des éléments, Journal inchangé (T8b)', async () => {
    const { app, p, a, b } = await world();
    const before = await survey(app, p.id);
    const items = await app.call('items.list', { projectId: p.id });
    const state = await app.call('label.get', { projectId: p.id });
    const second = await app.call('label.create', { projectId: p.id, name: 'Autre', color: 'vert' });
    const otherId = second.labels.find((l) => l.name === 'Autre')!.id;
    await app.call('label.attach', { itemId: a.id, labelId: otherId });
    const afterWrites = await survey(app, p.id);
    const fresh = await app.call('label.get', { projectId: p.id });
    for (let k = 0; k < 3; k++) {
      const labels = sortLabels(fresh.labels);
      const groups = groupCards({ cards: items, by: 'label', labels, labelsOf: (id) => labelsOfItem(fresh.labels, fresh.assignments, id) });
      expect(groups.map((g) => g.label)).toEqual(['Autre', 'Étiquette privée', '']);
      expect(groups.reduce((n, g) => n + g.ids.length, 0)).toBe(3);
      expect(distinctCount(groups)).toBe(2);
      const days = 400;
      for (const scale of ['auto', 'day', 'week', 'month'] as const) {
        const plan = planScale(scale, days);
        monthSegments(20_000, plan.drawnDays, plan.dayWidth);
        graduations(20_000, plan);
        scaleAvailable(scale, days);
      }
      expect(await survey(app, p.id)).toBe(afterWrites);
    }
    expect(state.labels).toHaveLength(1);
    expect(b.id).not.toBe(a.id);
    void before;
  });

  it('un compte qui ne lit pas les étiquettes ne reçoit aucun nom d’étiquette, et son usage n’écrit rien au Journal', async () => {
    const { app, p } = await world();
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    const readAll: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } };
    const acc = await app.call('access.createAccount', { name: 'Lectrice' });
    const role = await app.call('access.createRole', { name: 'Lecture des actions', permissions: [readAll] });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    const countEvents = async () => {
      await app.call('access.selectAccount', { accountId: owner });
      const n = (await app.call('history.list', { projectId: p.id, limit: 1000 })).length;
      await app.call('access.selectAccount', { accountId: acc.id });
      return n;
    };
    await app.call('access.selectAccount', { accountId: acc.id });
    const before = await countEvents();
    const seen: string[] = [];
    // Comme l'écran : le droit est demandé sans trace (`access.myPermissions`), l'appel ne part que s'il est acquis.
    const mine = await app.call('access.myPermissions', { projectId: p.id });
    const allowed = (m: string) => ['always', 'granted'].includes(mine.capabilities.find((c) => c.method === m)?.decision ?? 'no');
    expect(allowed('label.get')).toBe(false);
    if (allowed('items.list')) seen.push(JSON.stringify(await app.call('items.list', { projectId: p.id })));
    if (allowed('label.get')) seen.push(JSON.stringify(await app.call('label.get', { projectId: p.id })));
    expect(seen.join('\n')).not.toContain('Étiquette privée');
    expect(await countEvents()).toBe(before);
  });
});

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(full);
  }
  return out;
}

describe('balayage des sources : ce que le tableau décrit n’entre dans aucun nombre du projet (T8c)', () => {
  const root = process.cwd();
  const T8_NAMES = /card-groups|calendar-weeks|timeline-scale|BoardSpreadSection|board-spread|board-columns-view|view-display-memory/;
  it('cockpit.ts, rappels, portefeuille et view-table.ts n’importent aucun fichier de T8', () => {
    const files = [
      join(root, 'src/core/domain/cockpit.ts'),
      join(root, 'src/core/domain/view-table.ts'),
      join(root, 'src/core/domain/view-columns.ts'),
      ...walk(join(root, 'src/core/reminders')),
      ...walk(join(root, 'src/core/portfolio')),
    ];
    const offenders = files.filter((f) => T8_NAMES.test(readFileSync(f, 'utf8'))).map((f) => relative(root, f).split(sep).join('/'));
    expect(offenders).toEqual([]);
  });
  it('aucun fichier du serveur n’importe un fichier de T8 ; les règles du noyau de T8 n’importent rien de l’écran', () => {
    const offenders: string[] = [];
    for (const f of walk(join(root, 'src/backend'))) if (T8_NAMES.test(readFileSync(f, 'utf8'))) offenders.push(relative(root, f).split(sep).join('/'));
    expect(offenders).toEqual([]);
    for (const f of ['calendar-weeks', 'timeline-scale', 'card-groups']) {
      const text = readFileSync(join(root, `src/core/domain/${f}.ts`), 'utf8');
      expect(text, f).not.toMatch(/from '\.\.\/\.\.\/renderer|from 'react|node:/);
    }
  });
  it('l’export des vues (view-table.ts) ne cite aucune étiquette ni aucun regroupement', () => {
    const text = readFileSync(join(root, 'src/core/domain/view-table.ts'), 'utf8');
    expect(text).not.toMatch(/label\.|Étiquettes|groupCards/);
  });
  it('la section de répartition n’importe aucun .tsx par un essai : ce fichier-ci est du .ts et ne cite que des fichiers du noyau', () => {
    const own = readFileSync(join(root, 'tests/integration/t8-sans-effet.test.ts'), 'utf8');
    expect(own).not.toMatch(/from '[^']*\.tsx'|renderer\/features\/projects\/(Board|Cockpit)/);
  });
});
