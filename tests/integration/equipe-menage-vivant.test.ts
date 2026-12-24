/** D-532, D-535 : le ménage d'un objet effacé ne vide jamais une ligne vivante, et ne laisse rien d'un lot refusé qui le citait. */
import { afterEach, expect, it } from 'vitest';
import { teamScopeKey, type TeamCell, type TeamRow, type TeamScope } from '../../src/core/contracts/team';
import { newId } from '../../src/core/domain/ids';
import { teamLawOf } from '../../src/backend/modules/team/rights/law';
import { equipe, fabriquer, idDe, partout } from '../helpers/equipe-droits';
import { creer, echanger, effacer, fermerPostes, supprimer, regles, type Poste } from '../helpers/postes';
afterEach(fermerPostes);
const QUAND = '2027-01-10T08:00:00.000Z';
type V = Record<string, string | number | null>;
const ligneDe =
  (b: Poste) =>
  (table: string, key: (string | number)[], v: V, kind: 'insert' | 'update' = 'insert', sans: string[] = []): TeamRow => {
    const t = b.changes.catalog.byName.get(table)!;
    return {
      table,
      key,
      kind,
      cells: (kind === 'insert' ? t.columns : Object.keys(v))
        .filter((c) => !sans.includes(c))
        .map((column): TeamCell => ({ column, value: v[column] ?? (t.notNull.has(column) ? (t.numeric.has(column) ? 0 : 'x') : null) })),
    };
  };
const ranger = (p: Poste, autres: Poste[], cle: string) => {
  const vus = p.changes.received();
  return p.changes.tidy(cle, {
    deposited: 1e6,
    others: autres.map((q) => ({ deviceId: q.deviceId, received: { ...vus[cle]! }, made: vus[cle]![q.deviceId] ?? 0, teamMade: vus.team![q.deviceId] ?? 0 })),
  });
};
const avisDe = (p: Poste, b: Poste, scope: TeamScope, cle: string) => {
  const { register } = p.changes;
  return p.s.db.all<{ seq: number }>('SELECT seq FROM team_ops WHERE scope = ? AND device_id = ? ORDER BY seq', cle, b.deviceId).map(({ seq }) => {
    const ref = { deviceId: b.deviceId, seq };
    const op = register.op(cle, ref)!;
    const rows = register.rowsOf(cle, ref);
    return `${seq} ${[...new Set(rows.map((r) => `${r.table}:${r.kind}`))].join()} [${op.reason}] => ${teamLawOf(p.s).judge({ scope, refs: [ref], deviceId: b.deviceId, memberId: op.memberId, ...register.seensOf(cle, ref)!, rows, acts: op.acts }) ?? 'ACCEPTE'}`;
  });
};
const envoyerLots = async (m: Awaited<ReturnType<typeof equipe>>, lots: TeamRow[][]) => {
  const { a, b, c, fiche } = m;
  b.changes.useLaw(regles());
  for (const rows of lots) {
    const lot = await fabriquer(b, fiche, rows);
    for (const p of [a, c]) p.recevoir([lot]);
  }
  b.changes.useLaw(teamLawOf(b.s));
};

it('proposition vivante acceptée des deux côtés', async () => {
  const m = await equipe(partout('delete'));
  const { a, b, c, liste, scope, projet } = m;
  const cle = teamScopeKey(scope);
  const p = (await a.app.call('proposals.create', { projectId: projet, sourceKind: 'text', kind: 'create', targetTypeKey: 'action', payload: { title: 'Proposé', fields: {} } } as never)) as {
    id: string;
  };
  echanger(liste);
  const ra = ((await a.app.call('proposals.accept', { id: p.id } as never)) as { item: { id: string } }).item.id;
  const rb = ((await b.app.call('proposals.accept', { id: p.id } as never)) as { item: { id: string } }).item.id;
  echanger(liste);
  const montre = a.s.db.get<{ r: string }>('SELECT result_item_id AS r FROM proposals WHERE id = ?', p.id)!.r;
  const doublon = montre === ra ? rb : ra;
  await supprimer(a, doublon);
  await effacer(a, projet, doublon);
  echanger(liste);
  const lire = (q: Poste) => q.s.db.all('SELECT id, payload, result_item_id FROM proposals');
  const reg = () => a.s.db.all<{ kind: string; cells: string }>("SELECT kind, cells FROM team_rows WHERE tbl = 'proposals' AND key = ?", JSON.stringify([p.id]));
  expect(lire(a)).toHaveLength(1);
  expect(JSON.stringify(reg())).toContain('Proposé');
  expect(ranger(a, [b, c], cle)).toBe(true);
  // Une écriture suivante, sur la même proposition, venue d'un autre poste.
  m.donner(b, { reunions: 'edit' });
  a.changes.act([{ kind: 'access-set', project: scope, memberId: b.changes.register.writer()!.memberId, access: { kind: 'none' }, cut: { [cle]: {} } } as never]);
  echanger(liste);
  expect(lire(a)).toEqual(lire(c));
  expect(JSON.stringify(reg())).toContain('Proposé');
}, 90_000);

it('série : tableau changé', async () => {
  const m = await equipe({ pilotage: 'edit' });
  const { a, b, c, liste, scope, projet, fiche } = m;
  const cle = teamScopeKey(scope);
  const i = await a.app.call('items.get', { id: fiche });
  await a.app.call('items.update', { id: fiche, rev: i.rev, fields: { echeance: '2026-03-10' } });
  await a.app.call('automation.setDueRepeat', { projectId: projet, itemId: fiche, rule: { unit: 'month', every: 1, anchorDay: 10 } } as never);
  const s = a.s.db.get<{ series: string }>('SELECT series FROM automation_due_repeats')!.series;
  echanger(liste);
  await envoyerLots(m, [[ligneDe(b)('automation_due_repeats', [s], { view_key: 'autre_tableau', updated_at: QUAND, updated_by: 'Bao' }, 'update')]]);
  await supprimer(a, fiche);
  await effacer(a, projet, fiche);
  c.recevoir(a.envoyer());
  const avant = avisDe(a, b, scope, cle);
  expect(ranger(a, [b, c], cle)).toBe(true);
  expect(avisDe(a, b, scope, cle)).toEqual(avant);
}, 90_000);

it('exécution sans source_kind, faux identifiant', async () => {
  const m = await equipe(partout('delete'));
  const { a, b, c, scope, projet, fiche } = m;
  const cle = teamScopeKey(scope);
  const k = newId();
  await envoyerLots(m, [
    [
      ligneDe(b)('automation_runs', [k], { id: k, project_id: projet, source_id: newId(), target_card: fiche, occurrence_on: 'zz', status: 'done', effects: '', started_at: QUAND }, 'insert', [
        'source_kind',
      ]),
    ],
  ]);
  await supprimer(a, fiche);
  await effacer(a, projet, fiche);
  c.recevoir(a.envoyer());
  await a.app.call('projects.delete', { id: projet, rev: a.s.projects.get(projet).rev });
  await a.app.call('trash.purgeProject', { projectId: projet, confirmName: 'Site public' });
  c.recevoir(a.envoyer());
  const avant = avisDe(a, b, scope, cle);
  expect(ranger(a, [b, c], cle)).toBe(true);
  expect(avisDe(a, b, scope, cle)).toEqual(avant);
}, 90_000);

it('paused = 2, projet effacé', async () => {
  const m = await equipe(partout('delete'));
  const { a, b, c, scope, projet } = m;
  const cle = teamScopeKey(scope);
  await envoyerLots(m, [[ligneDe(b)('automation_settings', [projet], { project_id: projet, paused: 2, updated_at: QUAND, updated_by: 'Bao' })]]);
  await a.app.call('projects.delete', { id: projet, rev: a.s.projects.get(projet).rev });
  await a.app.call('trash.purgeProject', { projectId: projet, confirmName: 'Site public' });
  c.recevoir(a.envoyer());
  const avant = avisDe(a, b, scope, cle);
  expect(ranger(a, [b, c], cle)).toBe(true);
  expect(avisDe(a, b, scope, cle)).toEqual(avant);
}, 90_000);

it('événement au contenu illisible', async () => {
  const m = await equipe(partout('delete'));
  const { a, b, c, scope, projet, fiche } = m;
  const cle = teamScopeKey(scope);
  const k = idDe(b);
  await envoyerLots(m, [
    [ligneDe(b)('events', [k], { id: k, at: QUAND, project_id: projet, entity_kind: 'item', entity_id: newId(), action: 'updated', actor_name: 'Bao', changes: '[]', data: 'pas du JSON' })],
  ]);

  await supprimer(a, fiche);
  await effacer(a, projet, fiche);
  c.recevoir(a.envoyer());
  expect(ranger(a, [b, c], cle)).toBe(true);
}, 90_000);

it('proposition vivante, lot refusé qui la recopie en citant la fiche effacée', async () => {
  const m = await equipe({ pilotage: 'edit' });
  const { a, b, c, liste, scope, projet, fiche } = m;
  const cle = teamScopeKey(scope);
  const p = (await a.app.call('proposals.create', { projectId: projet, sourceKind: 'text', kind: 'create', targetTypeKey: 'action', payload: { title: 'Proposé', fields: {} } } as never)) as {
    id: string;
  };
  echanger(liste);
  await envoyerLots(m, [[ligneDe(b)('proposals', [p.id], { result_item_id: fiche }, 'update')]]);
  await supprimer(a, fiche);
  await effacer(a, projet, fiche);
  c.recevoir(a.envoyer());
  expect(a.s.db.all('SELECT id FROM proposals')).toHaveLength(1);
  expect(ranger(a, [b, c], cle)).toBe(true);
  expect(JSON.stringify(a.s.db.all("SELECT cells FROM team_rows WHERE tbl = 'proposals'"))).toContain('Proposé');
}, 90_000);

it('exécution refusée sur une fiche effacée : texte restant', async () => {
  const m = await equipe({ pilotage: 'edit' });
  const { a, b, c, scope, projet, fiche } = m;
  const cle = teamScopeKey(scope);
  const k = newId();
  await envoyerLots(m, [
    [
      ligneDe(b)('automation_runs', [k], {
        id: k,
        project_id: projet,
        source_kind: 'button',
        source_id: newId(),
        target_card: fiche,
        occurrence_on: '',
        status: 'done',
        effects: '[{"x":"Texte-Confidentiel"}]',
        started_at: QUAND,
      }),
    ],
  ]);
  await supprimer(a, fiche);
  await effacer(a, projet, fiche);
  c.recevoir(a.envoyer());
  expect(ranger(a, [b, c], cle)).toBe(true);
  expect(a.s.db.all("SELECT tbl FROM team_rows WHERE cells LIKE '%Confidentiel%'")).toEqual([]);
}, 90_000);

it('commentaire vivant, lot refusé qui le recrée sur la fiche effacée', async () => {
  const m = await equipe({ pilotage: 'edit' });
  const { a, b, c, liste, scope, projet, fiche } = m;
  const cle = teamScopeKey(scope);
  const autre = await creer(a, projet, 'Autre fiche');
  await a.app.call('comment.add', { itemId: autre.id, text: 'Texte vivant' } as never);
  echanger(liste);
  const k = a.s.db.get<{ id: string }>('SELECT id FROM card_comments')!.id;
  await envoyerLots(m, [[ligneDe(b)('card_comments', [k], { id: k, project_id: projet, item_id: fiche, text: 'Texte-Confidentiel', author_id: b.s.actor.id, created_by: 'Bao', created_at: QUAND })]]);
  expect(avisDe(a, b, scope, cle)[0]).not.toContain('ACCEPTE');
  await supprimer(a, fiche);
  await effacer(a, projet, fiche);
  c.recevoir(a.envoyer());
  expect(a.s.db.all('SELECT id FROM card_comments')).toHaveLength(1);
  expect(ranger(a, [b, c], cle)).toBe(true);
  expect(JSON.stringify(a.s.db.all("SELECT cells FROM team_rows WHERE tbl = 'card_comments'"))).toMatch(/^(?!.*Confidentiel).*Texte vivant/);
}, 90_000);
