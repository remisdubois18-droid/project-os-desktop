/** D-532 : une fiche abîmée dans la base ne ferme qu'elle ; ce qui fige ou écrit dans un fichier refuse de l'ignorer. */
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { creer, fermerPostes, postes, type Poste } from '../helpers/postes';
afterEach(fermerPostes);
const tente = async (f: () => Promise<unknown>): Promise<unknown> => {
  try {
    const r = await f();
    return { ok: JSON.stringify(r)?.slice(0, 200) };
  } catch (e) {
    return { code: (e as { code?: string }).code, message: (e as Error).message };
  }
};
const abimer = (a: Poste, id: string): void => a.s.db.run(`UPDATE items SET fields = '{"description":{"a":1}}' WHERE id = ?`, id) as never;

describe('une fiche abîmée, les écrans du reste du projet', () => {
  it('comparer à une référence', async () => {
    const [a] = (await postes('Ana')) as [Poste];
    const projet = (await a.app.call('projects.create', { name: 'P', code: 'P', methodKey: 'builtin.simple' })).id;
    const f = await creer(a, projet, 'Abîmée');
    const r = (await a.app.call('baselines.capture', { projectId: projet, label: 'R1' } as never)) as { id: string };
    await expect(a.app.call('baselines.compare', { projectId: projet, baselineId: r.id } as never)).resolves.toBeTruthy();
    abimer(a, f.id);
    expect(await tente(() => a.app.call('baselines.compare', { projectId: projet, baselineId: r.id } as never))).toHaveProperty('ok');
  }, 90_000);

  it('ouvrir une réunion dont un point cite la fiche', async () => {
    const [a] = (await postes('Ana')) as [Poste];
    const projet = (await a.app.call('projects.create', { name: 'P', code: 'P', methodKey: 'builtin.simple' })).id;
    const f = await creer(a, projet, 'Abîmée');
    const m = (await a.app.call('items.create', { projectId: projet, typeKey: 'reunion', title: 'Point', fields: { date_reunion: '2026-12-24' } })).id;
    await a.app.call('meetings.addAgendaPoint', { meetingId: m, title: 'Suivi', itemId: f.id } as never);
    await a.app.call('meetings.generateMinutes', { meetingId: m } as never);
    abimer(a, f.id);
    expect(await tente(() => a.app.call('meetings.get', { meetingId: m } as never))).toHaveProperty('ok');
  }, 90_000);

  it('valider un document sans rapport avec elle', async () => {
    const [a] = (await postes('Ana')) as [Poste];
    const projet = (await a.app.call('projects.create', { name: 'P', code: 'P', methodKey: 'builtin.phases' })).id;
    const f = await creer(a, projet, 'Abîmée');
    const def = a.s.projects.methodOf(a.s.projects.get(projet));
    const type = def.objectTypes.find((t) => t.traits.includes('document'))!;
    const d = (await a.app.call('items.create', { projectId: projet, typeKey: type.key, title: 'Doc' } as never)) as { id: string };
    abimer(a, f.id);
    const wf = def.workflows.find((w) => w.key === type.workflow)!;
    const fin = wf.states.find((s) => s.category === 'done')!.key;
    a.s.db.run('UPDATE items SET state = ? WHERE id = ?', (wf.transitions?.find((t) => t.to === fin)?.from as unknown as string[] | string | undefined)?.toString().split(',')[0] ?? a.s.items.get(d.id).state, d.id);
    const r = await tente(() => a.app.call('items.transition', { id: d.id, rev: a.s.items.get(d.id).rev, to: fin, comment: 'ok' } as never));
    expect(r).toHaveProperty('ok');
  }, 90_000);

  it('les écrans qui listent ou comptent', async () => {
    const [a] = (await postes('Ana')) as [Poste];
    const projet = (await a.app.call('projects.create', { name: 'P', code: 'P', methodKey: 'builtin.simple' })).id;
    const f = await creer(a, projet, 'Abîmée');
    const r = await a.app.call('items.create', { projectId: projet, typeKey: 'reunion', title: 'Point', fields: { date_reunion: '2026-12-24' } });
    a.s.db.run("INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES ('l1', ?, ?, ?, 'produced_by', '2026-01-01T00:00:00.000Z', 'Ana')", projet, f.id, r.id);
    abimer(a, f.id);
    const fermes: string[] = [];
    for (const m of ['phases.overview', 'finance.budget', 'finance.workload', 'risks.register', 'meetings.list', 'documents.list', 'meetings.followUps', 'timesheets.summary', 'resources.project', 'connectors.list', 'surveys.list', 'survey.list', 'phases.closure', 'documents.export-view', 'deliverables.status', 'quality.overview', 'procurement.summary', 'docreviews.pending', 'documents.syncExternal', 'documents.templates', 'baselines.list', 'agile.overview', 'raid.register', 'history.list', 'proposals.list', 'links.list']) {
      const r = (await tente(() => a.app.call(m as never, { projectId: projet } as never))) as { code?: string };
      if (r.code === 'WORKSPACE_INVALID') fermes.push(m);
    }
    expect(fermes).toEqual([]);
  }, 90_000);
});

describe('ce qui se fige', () => {
  it('un point de situation ne se fige pas en ignorant la fiche abîmée', async () => {
    const [a] = (await postes('Ana')) as [Poste];
    const projet = (await a.app.call('projects.create', { name: 'P', code: 'P', methodKey: 'builtin.simple' })).id;
    const f = await creer(a, projet, 'Abîmée');
    const autre = await creer(a, projet, 'Saine');
    a.s.db.run("UPDATE items SET type_key = 'disparu' WHERE id = ?", f.id);
    const r = (await tente(async () => {
      const x = (await a.app.call('report.create', { projectId: projet, reportDate: '2026-12-24', weather: 'good', weatherNote: '' } as never)) as { snapshot: { id: string }[] };
      return x.snapshot.map((i) => i.id === f.id ? 'abîmée' : i.id === autre.id ? 'saine' : '?');
    })) as { ok?: string; code?: string; message?: string };
    expect(r).toMatchObject({ code: 'WORKSPACE_INVALID' });
  }, 90_000);
});

describe('ce qui s’écrit dans un fichier', () => {
  it('ni budget, ni tableau de bord, ni registre incomplet sans le dire', async () => {
    const [a] = (await postes('Ana')) as [Poste];
    const projet = (await a.app.call('projects.create', { name: 'P', code: 'P', methodKey: 'builtin.phases' })).id;
    const f = await creer(a, projet, 'Abîmée');
    a.s.db.run("UPDATE items SET type_key = 'disparu' WHERE id = ?", f.id);
    const dossier = mkdtempSync(join(tmpdir(), 'exports-'));
    try {
      const commun = { projectId: projet, today: '2026-12-24', format: 'xlsx' };
      const exports: [string, object][] = [['finance.exportBudget', { projectId: projet, format: 'xlsx' }], ['documents.exportDashboard', { ...commun, sections: ['budget'] }], ['documents.exportRegister', { ...commun, register: 'risks' }]];
      for (const [m, p] of exports) expect(await tente(() => a.app.call(m as never, { ...p, targetPath: join(dossier, 'e.xlsx') } as never)), m).toMatchObject({ code: 'WORKSPACE_INVALID' });
      expect(readdirSync(dossier)).toEqual([]);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 90_000);
});

describe('réunions', () => {
  it('une réunion abîmée d’une série ne ferme pas les autres', async () => {
    const [a] = (await postes('Ana')) as [Poste];
    const projet = (await a.app.call('projects.create', { name: 'P', code: 'P', methodKey: 'builtin.phases' })).id;
    const def = a.s.projects.methodOf(a.s.projects.get(projet));
    const type = def.objectTypes.find((t) => t.traits.includes('meeting'))!;
    const m1 = ((await a.app.call('meetings.schedule', { projectId: projet, typeKey: type.key, title: 'P1', date: '2026-12-22' } as never)) as { meeting: { id: string } }).meeting.id;
    await a.app.call('meetings.repeat', { meetingId: m1, repeat: { unit: 'week', interval: 1, count: 3 } } as never);
    const autre = a.s.db.get<{ id: string }>('SELECT meeting_id AS id FROM meeting_details WHERE meeting_id <> ? AND series_id IS NOT NULL', m1)!.id;
    a.s.db.run(`UPDATE items SET fields = '{"date_reunion":{"a":1}}' WHERE id = ?`, autre);
    for (const m of ['meetings.get', 'meetings.preparation']) expect(await tente(() => a.app.call(m as never, { meetingId: m1 } as never)), m).toHaveProperty('ok');
  }, 90_000);
});

describe('une fiche abîmée se dit', () => {
  it('avec sa référence, la raison, et si elle est encore dans les listes', async () => {
    const [a] = (await postes('Ana')) as [Poste];
    const projet = (await a.app.call('projects.create', { name: 'P', code: 'P', methodKey: 'builtin.simple' })).id;
    const [champ, type, saine, jetee] = await Promise.all(['Champ', 'Type', 'Saine', 'Jetée'].map((t) => creer(a, projet, t)));
    const dites = () => a.app.call('items.unreadable', { projectId: projet });
    expect(await dites()).toEqual([]);
    abimer(a, champ!.id);
    a.s.db.run("UPDATE items SET type_key = 'disparu' WHERE id = ?", type!.id);
    a.s.db.run("UPDATE items SET type_key = 'disparu', deleted_at = created_at WHERE id = ?", jetee!.id);
    const vues = (await a.app.call('items.list', { projectId: projet })).map((i) => i.id);
    expect(vues.sort()).toEqual([champ!.id, saine!.id].sort());
    expect(await dites()).toEqual([
      { id: champ!.id, ref: champ!.ref, title: 'Champ', reason: 'values', shown: true },
      { id: type!.id, ref: type!.ref, title: 'Type', reason: 'type', shown: false },
    ]);
  }, 90_000);
});
