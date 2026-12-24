/** D-532, D-535 : le ménage d'un objet effacé ne vide jamais une ligne vivante, et ne laisse rien d'un lot refusé qui le citait. */
import { afterEach, expect, it } from 'vitest';
import { teamScopeKey, type TeamCell, type TeamRow, type TeamScope } from '../../src/core/contracts/team';
import { newId } from '../../src/core/domain/ids';
import { timeScopeOf } from '../../src/backend/modules/team/changes/time-scope';
import { teamLawOf } from '../../src/backend/modules/team/rights/law';
import { sha256 } from '../../src/backend/util/hash';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { equipe, fabriquer, idDe, membre, partout } from '../helpers/equipe-droits';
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
    return `${seq} ${[...new Set(rows.map((r) => `${r.table}:${r.kind}`))].join()} [${op.reason}] => ${teamLawOf(p.s).judge({ scope, refs: [ref], deviceId: b.deviceId, memberId: op.memberId, stamp: op.stamp, ...register.seensOf(cle, ref)!, rows, acts: op.acts }) ?? 'ACCEPTE'}`;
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

it('les temps d’un projet effacé : même avis après le ménage, sans quantité ni nom gardés', async () => {
  const m = await equipe(partout('delete'), async (p) => (await p.app.call('methods.importDefinition', { definition: pilotageSimpleMethod() })).record.key, { avecFiches: true });
  const { a, b, c, scope, projet, fiche } = m;
  const temps = timeScopeOf(scope);
  const cle = teamScopeKey(temps);
  const ligne = ligneDe(b);
  const [bao, cleo] = [membre(b), membre(c)];
  const saisie = (quantity: number | string, day = '2026-11-10'): TeamRow =>
    ligne('timesheets_entries', [fiche, bao, day], { item_id: fiche, person_id: bao, day, project_id: projet, quantity, unit: 'days' });
  const visa = (debut: string, valeurs: V, kind: 'insert' | 'update' = 'insert', qui = cleo): TeamRow =>
    ligne(
      'timesheets_visas',
      [projet, qui, debut, plus6(debut)],
      { ...(kind === 'insert' ? { project_id: projet, person_id: qui, period_start: debut, period_end: plus6(debut), state: 'approved', created_at: QUAND } : {}), ...valeurs },
      kind,
    );
  const retrait = (debut: string): TeamRow => ({ ...visa(debut, {}, 'update', bao), kind: 'delete', cells: [] });
  const lots: TeamRow[][] = [
    [saisie(1.25)],
    [saisie(-3, '2026-11-11')],
    [saisie('Texte-Confidentiel', '2026-11-12')],
    [visa('2026-11-02', { created_by: 'Bao' })],
    [visa('2026-11-09', { created_by: 'Cleo' })],
    [visa('2026-11-16', { created_by: 'Zoé-Confidentielle' })],
    [visa('2026-11-23', { created_by: 'Bao', state: 'Texte-Confidentiel' })],
    [visa('2026-11-02', { reason: 'Texte-Confidentiel' }, 'update')],
    [visa('2026-11-02', { state: 'refused', reason: 'Texte-Confidentiel', created_by: 'Bao' }, 'update')],
    [visa('2026-11-30', { created_by: 'Bao' }, 'insert', bao)],
    [retrait('2026-12-07')],
    [retrait('2026-12-14')],
  ];
  // Cleo valide, puis refuse, une période de Bao : Bao ne retire que le refus.
  const deCleo = [visa('2026-12-07', { created_by: 'Cleo' }, 'insert', bao), visa('2026-12-14', { created_by: 'Cleo', state: 'refused' }, 'insert', bao)];
  const envoyer = (p: Poste, rows: TeamRow[], jour: string): void => {
    p.s.tx(() =>
      p.s.db.run(
        "INSERT INTO timesheets_entries (item_id, person_id, day, project_id, quantity, unit, updated_at, updated_by) VALUES (?, ?, ?, ?, 1, 'days', ?, ?)",
        fiche,
        membre(p),
        jour,
        projet,
        QUAND,
        p.nom,
      ),
    );
    const lot = p.envoyer().find((e) => e.header.scope.kind === 'time')!;
    const forge = { ...lot, op: { ...lot.op, rows, files: [] }, sha256: sha256(newId()) };
    for (const q of [a, b, c]) if (q !== p) q.recevoir([forge]);
  };
  envoyer(c, deCleo, '2026-10-01');
  for (const [i, rows] of lots.entries()) envoyer(b, rows, `2026-10-${String(i + 2).padStart(2, '0')}`);
  const avant = avisDe(a, b, temps, cle);
  expect(avant.filter((x) => x.endsWith('ACCEPTE')).length).toBeGreaterThan(3);
  expect(avant.filter((x) => !x.endsWith('ACCEPTE')).length).toBeGreaterThan(5);
  await a.app.call('projects.delete', { id: projet, rev: a.s.projects.get(projet).rev });
  await a.app.call('trash.purgeProject', { projectId: projet, confirmName: 'Site public' });
  const envois = a.envoyer();
  for (const p of [b, c]) p.recevoir(envois);
  expect(ranger(a, [b, c], teamScopeKey(scope))).toBe(true);
  expect(ranger(a, [b, c], cle)).toBe(true);
  expect(avisDe(a, b, temps, cle)).toEqual(avant);
  const restes = JSON.stringify(a.s.db.all('SELECT cells FROM team_rows WHERE scope = ?', cle));
  expect(restes).not.toContain('Confidentiel');
  expect(restes).not.toContain('1.25');
  expect(ranger(a, [b, c], cle)).toBe(false);
}, 90_000);
const plus6 = (jour: string): string => new Date(Date.parse(`${jour}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10);
