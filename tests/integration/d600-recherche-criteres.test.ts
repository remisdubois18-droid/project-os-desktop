/** D-600 : critères de la recherche sur l'API réelle (statut, responsable, échéance, type, mot à écarter) et recherches enregistrées. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SEARCH_RAW_MAX } from '../../src/core/domain/search-rank';
import type { SearchResult } from '../../src/core/contracts/api/search';
import { p as para, writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const run = (app: BackendApp, criteria: Record<string, unknown>, more: Record<string, unknown> = {}): Promise<SearchResult> => app.call('search.run', { query: '', criteria, ...more } as never);
const titles = (r: SearchResult) => r.hits.map((h) => h.title).sort();

async function monde() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const p = await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' });
  const s = app.requireSession();
  const today = s.today();
  const add = (title: string, fields: Record<string, unknown>) => app.call('items.create', { projectId: p.id, typeKey: 'action', title, fields: fields as never });
  const late = await add('Relire le devis', { responsable: 'Camille Martin', echeance: '2020-01-02' });
  const now = await add('Envoyer le devis', { responsable: 'Alex Petit', echeance: today });
  const free = await add('Trouver une salle', {});
  await app.call('meetings.schedule', { projectId: p.id, title: 'Point devis', date: today });
  return { app, p, late, now, free, today };
}

describe('D-600 — critères', () => {
  it('sans aucun mot, un critère suffit ; sans critère ni mot, refus', async () => {
    const { app } = await monde();
    expect(titles(await run(app, { status: 'late' }))).toEqual(['Relire le devis']);
    await expect(run(app, {})).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(run(app, { without: '  ' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
  it('responsable : une de ses écritures, ou personne', async () => {
    const { app } = await monde();
    expect(titles(await run(app, { people: ['C. Martin', 'Camille Martin'] }))).toEqual(['Relire le devis']);
    expect(titles(await run(app, { people: [], type: 'action' }))).toEqual(['Trouver une salle']);
  });
  it('échéance et type : la réunion du jour compte aussi, le type se choisit parmi ceux trouvés', async () => {
    const { app } = await monde();
    const day = await run(app, { due: 'today' });
    expect(titles(day)).toEqual(['Envoyer le devis', 'Point devis']);
    expect(day.types).toHaveLength(2);
    const only = await run(app, { due: 'today', type: 'ACTION' });
    expect(titles(only)).toEqual(['Envoyer le devis']);
    expect(only.types).toEqual(day.types);
    expect(titles(await run(app, { due: 'none', type: 'Action' }))).toEqual(['Trouver une salle']);
  });
  it('mots et critères se combinent ; un mot à écarter retire la ligne', async () => {
    const { app } = await monde();
    expect(titles(await app.call('search.run', { query: 'devis', criteria: { type: 'Action' } }))).toEqual(['Envoyer le devis', 'Relire le devis']);
    expect(titles(await app.call('search.run', { query: 'devis', criteria: { type: 'Action', without: 'relire' } }))).toEqual(['Envoyer le devis']);
    expect((await app.call('search.run', { query: 'x', criteria: { type: 'Action' } }).catch((e: { code: string }) => e.code))).toBe('VALIDATION');
  });
  it('ponctuation et guillemets collés aux mots : ni la recherche ni les mots à écarter n’en souffrent', async () => {
    const { app } = await monde();
    const find = async (query: string, criteria?: Record<string, unknown>) => titles(await app.call('search.run', { query, ...(criteria ? { criteria } : {}) } as never));
    expect(await find('« Relire », devis.')).toEqual(['Relire le devis']);
    expect(await find('"relire le devis"')).toEqual(['Relire le devis']);
    expect(await find('', { type: 'Action', without: 'relire, trouver' })).toEqual(['Envoyer le devis']);
  });
  it('une seule lettre à écarter n’est pas un critère ; « sans responsable » laisse les réunions de côté', async () => {
    const { app } = await monde();
    await expect(run(app, { without: 'a' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(titles(await run(app, { people: [] }))).toEqual(['Trouver une salle']);
  });
  it('au-delà du plafond : les archivées ne prennent pas de place, et l’ordre par échéance garde les plus proches', async () => {
    const { app, p } = await monde();
    const s = app.requireSession();
    const cols = s.db.all<{ name: string }>('PRAGMA table_info(items)').map((c) => c.name);
    const copy = (n: number, prefix: string) =>
      s.tx(() => {
        const pick = cols.map((c) => (c === 'id' ? `'0' || '${prefix}' || printf('%05d', k.n)` : c === 'ref' ? `'${prefix}-' || k.n` : c === 'title' ? `'${prefix} ' || k.n` : `i.${c}`));
        s.db.run(`WITH RECURSIVE k(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM k WHERE n < ${n}) INSERT INTO items (${cols.join(', ')}) SELECT ${pick.join(', ')} FROM k, (SELECT * FROM items WHERE project_id = ? AND title = 'Trouver une salle') i`, p.id);
      });
    copy(SEARCH_RAW_MAX + 50, 'sans');
    const due = await run(app, { type: 'Action' }, { sort: 'due' });
    expect(due.capped).toBe(true);
    expect(due.hits.slice(0, 2).map((h) => h.title)).toEqual(['Relire le devis', 'Envoyer le devis']);
  });
  it('ordre par échéance : la plus ancienne d’abord, sans date en dernier ; chaque ligne dit son statut, sa date et sa personne', async () => {
    const { app, today } = await monde();
    const r = await run(app, { type: 'Action' }, { sort: 'due' });
    expect(r.hits.map((h) => h.title)).toEqual(['Relire le devis', 'Envoyer le devis', 'Trouver une salle']);
    expect(r.hits[0]!.facts).toMatchObject({ late: true, open: true, done: false, blocked: false, due: '2020-01-02', assignee: 'Camille Martin' });
    expect(r.hits[1]!.facts).toMatchObject({ late: false, due: today });
  });
  it('la corbeille reste à part', async () => {
    const { app, late } = await monde();
    await app.call('items.delete', { id: late.id, rev: late.rev });
    expect(titles(await run(app, { status: 'late' }))).toEqual([]);
    expect(titles(await run(app, { status: 'late' }, { includeTrash: true }))).toEqual(['Relire le devis']);
  });
});

describe('D-600 — projets clôturés et archivés', () => {
  /** « Ancien » (méthode simple) et « Tableau » (tableau libre), à côté de « Refonte », seul projet actif une fois `fin` appelé. */
  async function mondeClos() {
    const m = await monde();
    const { app, today } = m;
    const old = await app.call('projects.create', { name: 'Ancien devis', methodKey: 'builtin.simple' });
    const board = await app.call('projects.create', { name: 'Tableau', methodKey: 'builtin.board' });
    const add = (title: string, fields: Record<string, unknown>) => app.call('items.create', { projectId: old.id, typeKey: 'action', title, fields: fields as never });
    const late = await add('Ancien devis en retard', { echeance: '2020-01-02' });
    const stuck = await add('Ancien devis bloqué', { echeance: today });
    const done = await add('Ancien devis fini', { echeance: today });
    const s = app.requireSession();
    s.db.run(`UPDATE items SET state = 'bloquee' WHERE id = ?`, stuck.id);
    s.db.run(`UPDATE items SET state = 'terminee' WHERE id = ?`, done.id);
    const { meeting } = await app.call('meetings.schedule', { projectId: old.id, title: 'Ancien point devis', date: today });
    await app.call('items.create', { projectId: board.id, typeKey: 'carte', title: 'Carte devis', fields: { echeance: today } as never });
    const file = join(env.root, 'devis.txt');
    writeFileSync(file, 'Texte');
    await app.call('comment.add', { itemId: late.id, text: 'Relancer pour le devis.' });
    await app.call('checklist.add', { itemId: late.id, text: 'Signer le devis' });
    await app.call('documents.importFile', { projectId: old.id, typeKey: 'document', sourcePath: writeDocx(join(env.root, 'note.docx'), para('Le devis est joint.'), 'En-tête'), title: 'Note' });
    await app.call('cardfile.add', { itemId: late.id, sourcePath: file });
    await app.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: file });
    const fin = (status: string) => s.db.run('UPDATE projects SET status = ? WHERE id IN (?, ?)', status, old.id, board.id);
    return { ...m, old, board, fin };
  }
  const projects = (r: SearchResult) => [...new Set(r.hits.map((h) => h.projectName))].sort();
  const ASKED = [{ status: 'open' }, { status: 'blocked' }, { status: 'late' }, { status: 'done' }, { due: 'today' }, { due: 'days7' }, { due: 'week' }, { due: 'month' }, { due: 'none' }];

  it.each(['closed', 'archived'])('un statut ou une échéance ne lit que les projets actifs (%s), carte de tableau et réunion comprises', async (status) => {
    const { app, fin } = await mondeClos();
    expect(projects(await run(app, { status: 'open' }))).toEqual(['Ancien devis', 'Refonte', 'Tableau']);
    expect(titles(await run(app, { status: 'blocked' }))).toEqual(['Ancien devis bloqué']);
    expect(titles(await run(app, { due: 'today' }))).toEqual(['Ancien devis bloqué', 'Ancien devis fini', 'Ancien point devis', 'Carte devis', 'Envoyer le devis', 'Point devis']);
    fin(status);
    for (const criteria of ASKED) {
      const r = await run(app, criteria);
      expect(projects(r).filter((n) => n !== 'Refonte'), JSON.stringify(criteria)).toEqual([]);
      // Avec un mot en plus, la règle est la même.
      expect(projects(await run(app, criteria, { query: 'devis' })).filter((n) => n !== 'Refonte'), JSON.stringify(criteria)).toEqual([]);
    }
    expect(titles(await run(app, { status: 'late' }))).toEqual(['Relire le devis']);
  });

  it.each(['closed', 'archived'])('case des éléments archivés cochée, ou projet choisi : ils sont lus, et le disent (%s)', async (status) => {
    const { app, old, fin } = await mondeClos();
    fin(status);
    const all = await run(app, { status: 'late' }, { includeArchived: true });
    expect(all.hits.map((h) => [h.title, h.projectState]).sort()).toEqual([['Ancien devis en retard', status], ['Relire le devis', undefined]]);
    const chosen = await run(app, { status: 'blocked' }, { projectId: old.id });
    expect(chosen.hits.map((h) => [h.title, h.projectState])).toEqual([['Ancien devis bloqué', status]]);
  });

  it.each(['closed', 'archived'])('par les mots, tout reste trouvé et chaque famille dit l’état du projet (%s)', async (status) => {
    const { app, fin } = await mondeClos();
    fin(status);
    const r = await app.call('search.run', { query: 'devis' });
    const ended = r.hits.filter((h) => h.projectName !== 'Refonte');
    expect([...new Set(ended.map((h) => h.kind))].sort()).toEqual(['card', 'case', 'comment', 'document', 'file', 'meeting', 'project']);
    expect(ended.map((h) => h.title)).toContain('Carte devis');
    for (const h of r.hits) expect(h.projectState, h.title).toBe(h.projectName === 'Refonte' ? undefined : status);
    // Un type ou une personne n'est ni un statut ni une date : même règle que les mots.
    expect((await run(app, { type: 'Action' })).hits.filter((h) => h.projectState === status)).toHaveLength(3);
    fin('active');
    expect((await app.call('search.run', { query: 'devis' })).hits.every((h) => h.projectState === undefined)).toBe(true);
  });
});

describe('D-600 — recherches enregistrées', () => {
  const search = { id: '0190a0a0-0000-7000-8000-000000000001', name: 'Mes retards', query: '', status: 'late', person: { kind: 'me' }, sort: 'due' } as const;
  const doc = (searches: unknown[]) => ({ scope: 'searches', data: { format: 'project-os/ui-searches', version: 1, searches } }) as never;
  it('gardées et relues ; deux mêmes noms, un critère inconnu et une autre portée sont refusés', async () => {
    const { app } = await monde();
    await app.call('ui.setPreferences', doc([search]));
    const entry = (await app.call('ui.getPreferences')).entries.find((e) => e.scope === 'searches');
    expect(entry?.data).toMatchObject({ searches: [search] });
    await expect(app.call('ui.setPreferences', doc([search, { ...search, id: '0190a0a0-0000-7000-8000-000000000002', name: 'MES RETARDS' }]))).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('ui.setPreferences', doc([{ ...search, colour: 'red' }]))).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('ui.setPreferences', { ...(doc([search]) as object), scope: 'menu' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
