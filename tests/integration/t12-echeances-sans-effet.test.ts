/**
 * T12c (D-66, D-69) — « le Kanban ne fait jamais avancer le projet » pour les règles d'échéance : un tour qui agit (étiquette, commentaire, rangement, Terminé,
 * archivage) ne change **ni l'échéance, ni le responsable, ni l'étape, ni la phase, ni aucun nombre** du cockpit, du portefeuille, de la charge ou de la clôture ;
 * l'autre projet (à étapes) ne bouge pas ; **aucune lecture n'est ajoutée au tableau de bord** (aucun module de portefeuille, de cockpit ni de tableau de bord ne
 * nomme les règles ni leurs marques). On ne vérifie que ce que le lot change (aucun total de tout le produit). Horloge injectée ; jamais le jour courant.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { addRule, dueRule, firedOf, setDue, setup, tour, TODAY, type RulesWorld } from './t12-echeances-montage';

let w: RulesWorld | undefined;
afterEach(() => {
  w?.env.cleanup();
  w = undefined;
});
const withoutActivity = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(withoutActivity);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'lastActivity').map(([k, x]) => [k, withoutActivity(x)]));
  return v;
};
async function survey(app: BackendApp, ids: string[]) {
  const out: Record<string, unknown> = {};
  out.overview = withoutActivity(await app.call('portfolio.overview', { today: TODAY }));
  out.dependencies = await app.call('portfolio.dependencies', { today: TODAY });
  for (const id of ids) {
    out[`project:${id}`] = (await app.call('projects.get', { id })).project;
    out[`workload:${id}`] = await app.call('finance.workload', { projectId: id });
    out[`closure:${id}`] = await app.call('projects.closureOverview', { id });
  }
  return JSON.parse(JSON.stringify(out)) as Record<string, unknown>;
}

describe('T12c : les règles d’échéance ne font pas avancer le projet', () => {
  it('toutes les actions sur 4 cartes : étape, phase, titre, type, échéance, responsable intacts ; fiche du projet, portefeuille, charge, clôture identiques ; l’autre projet ne bouge pas', async () => {
    w = await setup(4);
    const other = await w.app.call('projects.create', { name: 'À étapes', methodKey: 'builtin.simple' });
    await w.app.call('items.create', { projectId: other.id, typeKey: 'action', title: 'Étape', fields: { echeance: TODAY } });
    const dues = [TODAY, TODAY, '2026-03-12', '2026-03-01'];
    for (const [k, i] of w.items.entries()) await w.app.call('items.update', { id: i.id, rev: (await w.app.call('items.get', { id: i.id })).rev, fields: { echeance: dues[k]!, responsable: 'Nina' } });
    const ids = [w.projectId, other.id];
    const was = await survey(w.app, ids);
    const itemsBefore = await w.app.call('items.list', { projectId: w.projectId });
    const otherBefore = JSON.stringify(await w.app.call('items.list', { projectId: other.id }));
    const cockpitOf = async (items: typeof itemsBefore) => {
      const { nextAction, ...counters } = computeCockpit((await w!.app.call('projects.get', { id: w!.projectId })).method.definition, items, TODAY);
      return JSON.stringify({ ...counters, nextActionId: nextAction?.id ?? null });
    };
    const cockpitBefore = await cockpitOf(itemsBefore);
    await addRule(w.app, w.projectId, 'Aujourd’hui', dueRule({ kind: 'dueToday' }, [{ kind: 'label', mode: 'add', label: w.semaine }, { kind: 'comment', text: 'Pour aujourd’hui' }, { kind: 'done', done: true }]));
    await addRule(w.app, w.projectId, 'Bientôt', dueRule({ kind: 'dueIn', days: 3 }, [{ kind: 'move', column: w.doing }]));
    await addRule(w.app, w.projectId, 'En retard', dueRule({ kind: 'overdue' }, [{ kind: 'move', column: w.fait }, { kind: 'archive' }]));
    const r = await tour(w);
    expect(r.wrote).toBe(true);
    expect(firedOf(w.app).length).toBeGreaterThanOrEqual(4);
    const now = await survey(w.app, ids);
    expect(now).toEqual(was);
    const itemsAfter = await w.app.call('items.list', { projectId: w.projectId });
    expect(itemsAfter).toHaveLength(itemsBefore.length);
    for (const i of itemsAfter) {
      const b = itemsBefore.find((x) => x.id === i.id)!;
      expect([i.state, i.phase, i.typeKey, i.title, i.ref, i.deletedAt, i.origin]).toEqual([b.state, b.phase, b.typeKey, b.title, b.ref, b.deletedAt, b.origin]);
      expect([i.fields.echeance, i.fields.responsable], 'jamais l’échéance ni le responsable').toEqual([b.fields.echeance, 'Nina']);
      expect(i.rev).toBe(b.rev); // aucune écriture de la fiche de la carte elle-même
    }
    expect(await cockpitOf(itemsAfter)).toBe(cockpitBefore);
    expect(JSON.stringify(await w.app.call('items.list', { projectId: other.id }))).toBe(otherBefore);
  }, 300_000);

  it('statique : le tour n’appelle que des méthodes de gestes autorisés et de traces ; jamais d’écriture de l’échéance, du responsable ou de l’étape', () => {
    const src = ['rules-due.ts', 'use-due-rules.ts'].map((f) => readFileSync(join('src/renderer/features/projects/views', f), 'utf8')).join('\n');
    const methods = [...new Set([...src.matchAll(/'((?:board|label|comment|rule|items|projects|finance|phases|automation|projectfile)\.[A-Za-z]+)'/g)].map((m) => m[1]!))].sort();
    expect(methods).toEqual(['projectfile.relays', 'rule.begin', 'rule.claimFired', 'rule.finish', 'rule.list', 'rule.listFired', 'rule.skip', 'items.list', 'board.get', 'board.getArchive', 'board.placeCard', 'board.setDone', 'board.archiveCards', 'comment.add', 'label.attach', 'label.detach', 'label.get', 'board.getDone'].sort());
  });

  it('aucune lecture ajoutée au tableau de bord : ni le portefeuille, ni le cockpit, ni le tableau de bord, ni les rappels ne nomment les règles ou leurs marques', () => {
    const roots = ['src/backend/modules/portfolio', 'src/core/portfolio', 'src/core/reminders', 'src/renderer/features/portfolio', 'src/renderer/features/my-work', 'src/renderer/features/reminders'];
    const files = [...roots.flatMap((r) => readdirSync(r, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && /\.(ts|tsx)$/.test(e.name)).map((e) => join(e.parentPath, e.name))), 'src/core/domain/cockpit.ts', 'src/core/domain/dashboard.ts', 'src/renderer/features/projects/CockpitView.tsx'];
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/rule_fired|rule_runs|automation_rules|['"`]rule\.|rules-due|rules-run/);
    }
  });
});
