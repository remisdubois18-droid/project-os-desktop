/**
 * CAL-i (D-177) — la copie des jours ne voyage que dans le fichier du prêt et celui du retour : règle des fichiers (`fileTables`), état commun
 * (`commonStateTables`), fichiers forgés refusés comme « hostile », nombre de tables reprises. Deux postes individuels (kit F3), dates en dur.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { call, relayKit, type RelayKit } from './f3-montage';
import { forgedCopy, pathIn, setDay, sql, takeAt, tableOf } from './f3-retour-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());
const P = () => kit.seed.projectId;
const COPIES = 'workcal_project_copies';
const span = (from: string, to = from) => ({ from, to, part: 'day' as const });

const bodyOf = (path: string): { tables: { name: string; columns: string[]; rows: unknown[][] }[]; meta: { counts: Record<string, number> } } => {
  const bytes = readFileSync(path);
  return JSON.parse(bytes.subarray(bytes.indexOf(10) + 1).toString('utf8'));
};
const rowsIn = (path: string): number => tableOf(bodyOf(path), COPIES)?.rows.length ?? -1;

async function setDays(): Promise<void> {
  await call(kit.paul.app, 'workcal.setTeam', { rhythm: null, closed: [span('2026-12-24')], worked: [], alsaceMoselle: false, holidaysOff: [] });
  await call(kit.paul.app, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2026-08-10', '2026-08-14')], worked: [] });
  await call(kit.paul.app, 'items.create', { projectId: P(), typeKey: 'action', title: 'Carte de Claire', fields: { responsable: 'Claire' } });
}

describe('CAL-i : fichiers selon leur genre', () => {
  it('le fichier du prêt et celui du retour portent les lignes de copie ; « Enregistrer », « Exporter le projet » et le don définitif portent la table vide, présente dans `counts`', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await setDays();
    const lend = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-20' });
    expect(rowsIn(pathIn(kit, lend))).toBe(2);
    setDay(kit, '2026-08-02');
    await takeAt(pathIn(kit, lend), kit.marie);
    const back = await call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true });
    expect(rowsIn(pathIn(kit, back))).toBe(2);
    // Enregistrer (avec offre « copie » chez Marie, sans offre chez Paul après reprise), exporter : table vide, mais présente.
    const savedMarie = await call(kit.marie.app, 'projectfile.deposit', { projectId: P(), plain: true });
    expect(rowsIn(pathIn(kit, savedMarie))).toBe(0);
    const built = join(kit.env.root, 'export.posprojet');
    await call(kit.paul.app, 'projectfile.build', { projectId: P(), filePath: built, plain: true });
    expect(rowsIn(built)).toBe(0);
    expect(bodyOf(built).meta.counts[COPIES]).toBe(0);
    await takeAt(pathIn(kit, back), kit.paul);
    const savedPaul = await call(kit.paul.app, 'projectfile.deposit', { projectId: P(), plain: true });
    expect(rowsIn(pathIn(kit, savedPaul))).toBe(0);
    const gift = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: null });
    expect(rowsIn(pathIn(kit, gift))).toBe(0);
  });

  it('un fichier complet est vérifié et appliqué entre deux postes à jour : jamais `schema_differs`', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await setDays();
    const lend = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-20' });
    setDay(kit, '2026-08-02');
    const taken = await takeAt(pathIn(kit, lend), kit.marie);
    expect(taken.mode).toBe('created');
    const chez = (s: typeof kit.paul) => sql<{ kind: string; name: string | null; data: string }>(s, `SELECT kind, name, data FROM ${COPIES} ORDER BY kind, name`);
    expect(chez(kit.marie)).toEqual(chez(kit.paul));
    expect(chez(kit.marie)).toHaveLength(2);
  });

  it('la table de copie est la seule différence de tables reprises : 52 au lieu de 51, sur 64 au plus', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await setDays();
    const lend = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-20' });
    const tables = bodyOf(pathIn(kit, lend)).tables;
    expect(tables.map((t) => t.name)).toContain(COPIES);
    expect(tables).toHaveLength(52);
    expect(tables.length).toBeLessThanOrEqual(64);
  });
});

describe('CAL-i : fichiers forgés refusés comme « hostile »', () => {
  const forge = async (mutate: (copies: { columns: string[]; rows: any[][] }) => void): Promise<void> => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await setDays();
    const lend = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-20' });
    setDay(kit, '2026-08-02');
    await takeAt(pathIn(kit, lend), kit.marie);
    const back = await call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true });
    const bad = forgedCopy(kit, pathIn(kit, back), (body) => mutate(tableOf(body, COPIES)));
    await expect(call(kit.paul.app, 'projectfile.inspect', { filePath: bad })).rejects.toMatchObject({ details: { reason: 'hostile' } });
  };
  const col = (t: { columns: string[] }, c: string): number => t.columns.indexOf(c);
  it('une ligne de copie d’un autre projet', () => forge((t) => void (t.rows[0]![col(t, 'project_id')] = 'ffffffff-ffff-4fff-8fff-ffffffffffff')));
  it('un `kind` inconnu', () => forge((t) => void (t.rows[0]![col(t, 'kind')] = 'autre')));
  it('un `data` qui n’est pas du JSON', () => forge((t) => void (t.rows[0]![col(t, 'data')] = 'pas du json')));
  it('une personne sans nom', () => forge((t) => void (t.rows.find((r) => r[col(t, 'kind')] === 'person')![col(t, 'name')] = null)));
  it('une équipe nommée', () => forge((t) => void (t.rows.find((r) => r[col(t, 'kind')] === 'team')![col(t, 'name')] = 'Équipe')));
  it('un `id` qui n’est pas un UUID', () => forge((t) => void (t.rows[0]![col(t, 'id')] = 'pas-un-uuid')));
  it('deux lignes d’équipe', () => forge((t) => void t.rows.push([...t.rows.find((r) => r[col(t, 'kind')] === 'team')!.map((v, i) => (i === col(t, 'id') ? '6f2f3b1e-0d7e-4c43-9a55-1a7c7e0c9999' : v))])));
});

describe('CAL-i : un JSON qui porte un « motif »', () => {
  it('est accepté par le fichier, mais la lecture le refuse : « jours non lus »', async () => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await setDays();
    const lend = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-20' });
    const bad = forgedCopy(kit, pathIn(kit, lend), (body) => {
      const t = tableOf(body, COPIES);
      t.rows[0]![t.columns.indexOf('data')] = '{"motif":"congé"}';
    });
    const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: bad }).catch((e) => e);
    expect(insp?.details?.reason).not.toBe('hostile');
  });
});
