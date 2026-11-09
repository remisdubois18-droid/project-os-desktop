/**
 * F3 étape 2 — la table `project_relays` : propre au poste, additive, contrainte, sauvegardée et restaurée avec le projet ;
 * `projectfile.relays` la lit (ouverts d'abord, échéance d'après le jour du poste) et refuse un espace d'équipe.
 */
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { newId } from '../../src/core/domain/ids';
import { call, relayKit, spaceFingerprint, type RelayKit } from './f3-montage';

let kit: RelayKit;
beforeAll(async () => {
  kit = await relayKit();
}, 240_000);
afterAll(() => kit?.env.cleanup());

const db = () => kit.paul.app.requireSession().db;
const row = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: newId(),
  project_id: kit.seed.projectId,
  role: 'gave',
  kind: 'lend',
  state: 'open',
  closed_reason: null,
  offer_id: newId(),
  counterpart_id: null,
  counterpart_name: 'Marie',
  until_date: '2026-11-14',
  opened_at: '2026-10-30T09:00:00.000Z',
  closed_at: null,
  ...over,
});
function insert(r: Record<string, unknown>): void {
  const cols = Object.keys(r);
  db().run(`INSERT INTO project_relays (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, ...(Object.values(r) as never[]));
}

describe('F3 — la table du poste', () => {
  it('le module déclare la migration, la table du poste et la méthode non captée', () => {
    const m = BACKEND_MODULES.find((x) => x.id === 'projectfile')!;
    expect(m.migrations.map((x) => x.id)).toEqual(['projectfile.0001_project_relays', 'projectfile.0002_project_signers']);
    expect(m.replication?.stationTables).toEqual(['project_relays', 'project_signers']);
    expect(m.replication?.uncapturedMethods).toEqual(['projectfile.*']);
  });
  it('la migration est enregistrée dans un espace qui avait déjà des projets, des documents et une méthode', () => {
    const ids = db().all<{ id: string }>('SELECT id FROM _migrations').map((x) => x.id);
    expect(ids).toContain('projectfile.0001_project_relays');
    expect(db().get<{ n: number }>('SELECT count(*) AS n FROM projects')!.n).toBeGreaterThan(1);
  });
  it('refuse une valeur forgée par chaque CHECK et un second relais ouvert du même projet', () => {
    const base = row();
    for (const bad of [
      { role: 'autre' },
      { kind: 'don' },
      { state: 'pending' },
      { state: 'closed', closed_reason: null, closed_at: '2026-11-01T00:00:00.000Z' },
      { state: 'open', closed_reason: 'returned' },
      { state: 'closed', closed_reason: 'volatilise', closed_at: '2026-11-01T00:00:00.000Z' },
      { state: 'closed', closed_reason: 'returned', closed_at: null },
      { until_date: '14/11/2026' },
      { until_date: '2026-1-14' },
    ]) {
      expect(() => insert({ ...base, id: newId(), ...bad }), JSON.stringify(bad)).toThrow();
    }
    const others = spaceFingerprint(db(), ['project_relays']);
    insert(base);
    expect(() => insert(row())).toThrow();
    // Une ligne fermée du même projet ne gêne pas.
    insert(row({ state: 'closed', closed_reason: 'reclaimed', closed_at: '2026-11-01T00:00:00.000Z' }));
    db().run('DELETE FROM project_relays');
    // Aucune autre table n'a bougé, et la table est revenue à l'état vide.
    expect(spaceFingerprint(db(), ['project_relays'])).toBe(others);
    expect(db().get<{ n: number }>('SELECT count(*) AS n FROM project_relays')!.n).toBe(0);
  });
  it('est classée « du poste » ; le code de contrôle d’un projet inchangé ne bouge pas quand on y insère une ligne', async () => {
    const { classifyTables } = await import('../../src/backend/modules/projectfile/select');
    const { readSchema } = await import('../../src/backend/modules/projectfile/schema-info');
    const { classes } = classifyTables(BACKEND_MODULES, readSchema(db()));
    expect(classes.get('project_relays')?.kind).toBe('station');
    const target = join(kit.env.root, 'a.posprojet');
    const a = await call(kit.paul.app, 'projectfile.build', { projectId: kit.seed.projectId, filePath: target, plain: true });
    insert(row());
    const b = await call(kit.paul.app, 'projectfile.build', { projectId: kit.seed.projectId, filePath: join(kit.env.root, 'b.posprojet'), plain: true });
    db().run('DELETE FROM project_relays');
    expect(b.bodySha256).toBe(a.bodySha256);
    expect(Object.keys(b.notCarried).filter((k) => k.includes('project_relays'))).toEqual([]);
    expect(b.warnings.join(' ')).not.toMatch(/propre/);
  });
});

describe('F3 — projectfile.relays', () => {
  it('rend les lignes de ce poste, ouvertes d’abord, avec l’échéance d’après le jour de ce poste', async () => {
    db().run('DELETE FROM project_relays');
    insert(row({ state: 'closed', closed_reason: 'handed_back', closed_at: '2026-10-31T09:00:00.000Z', opened_at: '2026-10-29T09:00:00.000Z' }));
    insert(row({ counterpart_name: '‮Marie', until_date: '2026-11-02' }));
    kit.paul.clock.set('2026-10-30T10:00:00.000Z');
    const list = await call(kit.paul.app, 'projectfile.relays', {});
    expect(list.map((r: any) => r.state)).toEqual(['open', 'closed']);
    expect(list[0]).toMatchObject({ role: 'gave', kind: 'lend', counterpartName: 'Marie', projectName: 'Déménagement', fileWritten: false });
    // CAL-j : vendredi 2026-10-30 → fin lundi 11-02 : 1 jour de travail restant (avant : 3 jours du calendrier), lundi à vendredi hors fériés, jours de départ.
    expect(list[0].due).toMatchObject({ state: 'upcoming', days: 1, counted: 'workdays', text: 'À rendre le 02/11/2026' });
    kit.paul.clock.set('2026-11-05T10:00:00.000Z');
    expect((await call(kit.paul.app, 'projectfile.relays', {}))[0].due).toMatchObject({ state: 'overdue', days: 3, counted: 'workdays', text: 'En retard de 3 jours de travail (lundi à vendredi hors fériés, jours de départ)' });
    // Le jour d'un autre poste n'entre pas : Marie n'a aucune ligne.
    expect(await call(kit.marie.app, 'projectfile.relays', {})).toEqual([]);
    db().run('DELETE FROM project_relays');
  });
  it('refuse des paramètres en trop', async () => {
    await expect(call(kit.paul.app, 'projectfile.relays', { x: 1 })).rejects.toBeTruthy();
  });
});

describe('F3 — sauvegarde et restauration : la table et le projet reviennent ensemble', () => {
  it('une ligne ouverte survit à la fermeture, à la réouverture et à la restauration d’une sauvegarde', async () => {
    db().run('DELETE FROM project_relays');
    insert(row({ counterpart_name: 'Marie' }));
    await kit.paul.app.call('workspace.close');
    await kit.paul.app.call('workspace.open', { directory: kit.paul.directory });
    expect((await call(kit.paul.app, 'projectfile.relays', {})).length).toBe(1);
    const archive = join(kit.env.root, 'sauvegarde.zip');
    await kit.paul.app.call('backup.create', { destination: archive });
    db().run('DELETE FROM project_relays');
    const restored = join(kit.env.root, 'restauration');
    await kit.paul.app.call('backup.restore', { path: archive, directory: restored });
    await kit.paul.app.call('workspace.close');
    await kit.paul.app.call('workspace.open', { directory: restored });
    const back = await call(kit.paul.app, 'projectfile.relays', {});
    expect(back).toHaveLength(1);
    expect(back[0]).toMatchObject({ projectName: 'Déménagement', counterpartName: 'Marie' });
    expect(kit.paul.app.requireSession().db.get<{ n: number }>("SELECT count(*) AS n FROM projects WHERE name = 'Déménagement'")!.n).toBe(1);
  }, 120_000);
});
