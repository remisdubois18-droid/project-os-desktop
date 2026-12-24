/** D-532, D-535 : après le ménage d'un objet effacé, chaque lot garde l'avis qu'il avait, et deux postes montrent la même chose que l'un l'ait fait ou non. */
import { afterEach, expect, it } from 'vitest';
import { teamScopeKey, type TeamAct, type TeamCell, type TeamRow, type TeamScope } from '../../src/core/contracts/team';
import { runIdFor } from '../../src/core/domain/automation-steps';
import { newId } from '../../src/core/domain/ids';
import { teamLawOf } from '../../src/backend/modules/team/rights/law';
import { sha256 } from '../../src/backend/util/hash';
import { equipe, fabriquer, idDe, membre, partout, fiche as membreDe } from '../helpers/equipe-droits';
import { echanger, effacer, etat, fermerPostes, supprimer, regles, type Poste } from '../helpers/postes';
import type { TeamProfileCells } from '../../src/core/team/profiles';

afterEach(fermerPostes);
const QUAND = '2027-01-10T08:00:00.000Z';
type Valeurs = Record<string, string | number | null>;
type Monde = Awaited<ReturnType<typeof equipe>> & { ligne: (t: string, key: string, v: Valeurs, kind?: 'insert' | 'update', plus?: TeamCell[]) => TeamRow };

async function essai(cells: TeamProfileCells, prep: (m: Monde) => Promise<TeamRow[][]>) {
  const e = await equipe(cells);
  const { a, b, c, scope, projet, fiche: id } = e;
  const ligne: Monde['ligne'] = (table, key, valeurs, kind = 'insert', plus = []) => {
    const t = b.changes.catalog.byName.get(table)!;
    const colonnes = kind === 'insert' ? t.columns : Object.keys(valeurs);
    return {
      table,
      key: [key],
      kind,
      cells: [
        ...colonnes.filter((x) => !plus.some((p) => p.column === x)).map((column) => ({ column, value: valeurs[column] ?? (t.notNull.has(column) ? (t.numeric.has(column) ? 0 : 'x') : null) })),
        ...plus,
      ],
    };
  };
  const lots = await prep({ ...e, ligne });
  b.changes.useLaw(regles());
  for (const rows of lots) {
    const lot = await fabriquer(b, id, rows);
    const larges = rows.flatMap((r) => r.cells.flatMap((x) => ('large' in x ? [{ sha256: x.large, size: 1 }] : [])));
    for (const p of [a, c]) p.recevoir([{ ...lot, op: { ...lot.op, files: larges } }]);
  }
  b.changes.useLaw(teamLawOf(b.s));
  await supprimer(a, id);
  await effacer(a, projet, id);
  c.recevoir(a.envoyer());
  const cle = teamScopeKey(scope);
  const avis = (p: Poste) => {
    const { register } = p.changes;
    return p.s.db.all<{ seq: number }>('SELECT seq FROM team_ops WHERE scope = ? AND device_id = ? ORDER BY seq', cle, b.deviceId).map(({ seq }) => {
      const ref = { deviceId: b.deviceId, seq };
      const op = register.op(cle, ref)!;
      return {
        raison: op.reason,
        avis: teamLawOf(p.s).judge({ scope, refs: [ref], deviceId: b.deviceId, memberId: op.memberId, stamp: op.stamp, ...register.seensOf(cle, ref)!, rows: register.rowsOf(cle, ref), acts: op.acts }),
      };
    });
  };
  const menage = () => {
    const vus = a.changes.received();
    return a.changes.tidy(cle, {
      deposited: 1e6,
      others: [b, c].map((p) => ({ deviceId: p.deviceId, received: { ...vus[cle]! }, made: vus[cle]![p.deviceId] ?? 0, teamMade: vus.team![p.deviceId] ?? 0 })),
    });
  };
  return { ...e, avis, menage, cle };
}
async function compare(cells: TeamProfileCells, prep: (m: Monde) => Promise<TeamRow[][]>) {
  const w = await essai(cells, prep);
  const avant = w.avis(w.a);
  expect(w.menage()).toBe(true);
  const apres = w.avis(w.a);
  expect(apres).toEqual(avant);
}
const serie = async ({ a, projet, fiche, liste }: Monde, archive = false) => {
  const it = await a.app.call('items.get', { id: fiche });
  await a.app.call('items.update', { id: fiche, rev: it.rev, fields: { echeance: '2026-03-10' } });
  await a.app.call('automation.setDueRepeat', { projectId: projet, itemId: fiche, rule: { unit: 'month', every: 1, anchorDay: 10 } } as never);
  const s = a.s.db.get<{ series: string }>('SELECT series FROM automation_due_repeats')!.series;
  if (archive) a.s.tx(() => a.s.db.run('UPDATE automation_due_repeats SET archived_at = ?, archived_by = ? WHERE series = ?', QUAND, 'Ana', s));
  echanger(liste);
  return s;
};

it(
  'même avis : cadence d’une série changée sans droit sur les tâches',
  () =>
    compare({ pilotage: 'edit' }, async (m) => {
      const s = await serie(m);
      return [[m.ligne('automation_due_repeats', s, { every: 2, updated_at: QUAND, updated_by: 'Bao' }, 'update')]];
    }),
  90_000,
);
it(
  'même avis : série remise en service sans droit sur les tâches',
  () =>
    compare({ pilotage: 'delete' }, async (m) => {
      const s = await serie(m, true);
      return [[m.ligne('automation_due_repeats', s, { archived_at: null, archived_by: null }, 'update')]];
    }),
  90_000,
);
it(
  'même avis : occurrence au faux identifiant',
  () =>
    compare(partout('delete'), async (m) => {
      const s = await serie(m);
      const k = newId();
      return [
        [
          m.ligne('automation_due_occurrences', k, {
            id: k,
            project_id: m.projet,
            series: s,
            card: m.fiche,
            next_card: m.fiche,
            due_on: '2026-03-10',
            undone: 0,
            created_at: QUAND,
            created_by: 'Bao',
            account: 'x',
          }),
        ],
      ];
    }),
  90_000,
);
it(
  'même avis : exécution au faux identifiant',
  () =>
    compare(partout('delete'), async (m) => {
      const k = newId();
      return [
        [
          m.ligne('automation_runs', k, {
            id: k,
            project_id: m.projet,
            source_kind: 'button',
            source_id: newId(),
            target_card: m.fiche,
            occurrence_on: 'zz',
            status: 'done',
            effects: '',
            started_at: QUAND,
            started_by: 'Bao',
            started_account: 'x',
            started_station: 'x',
          }),
        ],
      ];
    }),
  90_000,
);
const circuit = async (m: Monde) => {
  const { a, b, projet, fiche: id, liste } = m;
  const version = idDe(a);
  a.s.tx(() =>
    a.s.db.run(
      "INSERT INTO document_versions (id, document_id, version, source, file_name, relative_path, size, sha256, created_at, created_by, project_id) VALUES (?, ?, 1, 'imported', 'v1-n.docx', 'files/documents/' || ? || '/versions/v1-n.docx', 1, ?, ?, 'Ana', ?)",
      version,
      id,
      id,
      sha256('x'),
      QUAND,
      projet,
    ),
  );
  echanger(liste);
  const c = idDe(b);
  return {
    c,
    row: m.ligne('doc_review_circuits', c, {
      id: c,
      project_id: projet,
      document_id: id,
      version_id: version,
      version: 1,
      in_turn: 0,
      state: 'open',
      created_by_actor_id: newId(),
      created_at: QUAND,
      rev: 1,
    }),
  };
};
it(
  'même avis : visa donné pour un autre, mis à part en texte long',
  () =>
    compare(partout('delete'), async (m) => {
      const { c, row } = await circuit(m);
      const r = idDe(m.b);
      const sha = m.a.changes.register.keepText('favorable');
      m.c.changes.register.keepText('favorable');
      return [
        [row],
        [
          m.ligne('doc_review_reviewers', r, { id: r, circuit_id: c, project_id: m.projet, position: 1, reviewer_name: 'Cleo', inscribed: 0, reviewer_account_id: null }, 'insert', [
            { column: 'verdict', large: sha },
          ]),
        ],
      ];
    }),
  90_000,
);
it(
  'même avis : un membre nommé « · »',
  () =>
    compare(partout('delete'), async (m) => {
      m.a.changes.act([{ kind: 'member-add', member: { ...membreDe(m.c, false), id: newId(), name: '·' } }]);
      echanger(m.liste);
      const k = idDe(m.b);
      return [
        [
          m.ligne('card_comments', k, {
            id: k,
            project_id: m.projet,
            item_id: m.fiche,
            text: 't',
            author_id: m.b.s.actor.id,
            created_at: QUAND,
            created_by: 'Zoé Dehors',
            updated_at: QUAND,
            updated_by: 'Zoé Dehors',
          }),
        ],
      ];
    }),
  90_000,
);

it(
  'même avis : exécution déjà faite, renvoyée sous le même identifiant avec une autre date',
  () =>
    compare(partout('delete'), async (m) => {
      const src = newId();
      const k = runIdFor('button', src, '');
      const { a, c } = m;
      a.s.tx(() =>
        a.s.db.run(
          "INSERT INTO automation_runs (id, project_id, source_kind, source_id, target_card, occurrence_on, status, effects, started_at, started_by, started_account, started_station) VALUES (?, ?, 'button', ?, ?, '', 'done', '', ?, 'Ana', 'x', 'x')",
          k,
          m.projet,
          src,
          m.fiche,
          QUAND,
        ),
      );
      c.recevoir(a.envoyer());
      return [
        [
          m.ligne('automation_runs', k, {
            id: k,
            project_id: m.projet,
            source_kind: 'button',
            source_id: src,
            target_card: m.fiche,
            occurrence_on: 'zz',
            status: 'done',
            effects: '',
            started_at: QUAND,
            started_by: 'Bao',
            started_account: 'x',
            started_station: 'x',
          }),
        ],
      ];
    }),
  90_000,
);

const ligneDe =
  (b: Poste) =>
  (table: string, key: (string | number)[], valeurs: Valeurs, kind: 'insert' | 'update' = 'insert', plus: TeamCell[] = []): TeamRow => {
    const t = b.changes.catalog.byName.get(table)!;
    const colonnes = kind === 'insert' ? t.columns : Object.keys(valeurs);
    return {
      table,
      key,
      kind,
      cells: [
        ...colonnes.filter((x) => !plus.some((p) => p.column === x)).map((column) => ({ column, value: valeurs[column] ?? (t.notNull.has(column) ? (t.numeric.has(column) ? 0 : 'x') : null) })),
        ...plus,
      ],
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
    return `${seq} ${[...new Set(rows.map((r) => `${r.table}:${r.kind}`))].join()} => ${teamLawOf(p.s).judge({ scope, refs: [ref], deviceId: b.deviceId, memberId: op.memberId, stamp: op.stamp, ...register.seensOf(cle, ref)!, rows, acts: op.acts }) ?? 'ACCEPTE'}`;
  });
};
const changerAcces = (m: Awaited<ReturnType<typeof equipe>>, cells: TeamProfileCells, cut: Record<string, Record<string, never>>) => {
  const id = newId();
  m.a.changes.act([
    { kind: 'profile-set', profile: { id, name: `P ${id}`, cells }, cut },
    { kind: 'access-set', project: m.scope, memberId: membre(m.b), access: { kind: 'profile', profileId: id }, cut } as TeamAct,
  ]);
};

it('deux postes divergent après un changement d’accès si un seul a fait le ménage', async () => {
  const m = await equipe({ pilotage: 'edit' });
  const { a, b, c, liste, scope, projet, fiche } = m;
  const cle = teamScopeKey(scope);
  const it0 = await a.app.call('items.get', { id: fiche });
  await a.app.call('items.update', { id: fiche, rev: it0.rev, fields: { echeance: '2026-03-10' } });
  await a.app.call('automation.setDueRepeat', { projectId: projet, itemId: fiche, rule: { unit: 'month', every: 1, anchorDay: 10 } } as never);
  const s = a.s.db.get<{ series: string }>('SELECT series FROM automation_due_repeats')!.series;
  echanger(liste);
  const ligne = ligneDe(b);
  b.changes.useLaw(regles());
  const lot = await fabriquer(b, fiche, [ligne('automation_due_repeats', [s], { every: 2 }, 'update'), ligne('projects', [projet], { name: 'Nom venu du lot refusé' }, 'update')]);
  b.changes.useLaw(teamLawOf(b.s));
  for (const p of [a, c]) p.recevoir([lot]);
  await supprimer(a, fiche);
  await effacer(a, projet, fiche);
  c.recevoir(a.envoyer());
  expect(etat(a, scope).projects).toEqual(etat(c, scope).projects);
  expect(ranger(a, [b, c], cle)).toBe(true);
  expect(etat(a, scope).projects).toEqual(etat(c, scope).projects);
  changerAcces(m, { pilotage: 'edit', reunions: 'edit' }, { [cle]: {} });
  c.recevoir(a.envoyer());
  const nom = (p: Poste) => p.s.db.get<{ name: string }>('SELECT name FROM projects')!.name;
  expect(nom(a)).toBe(nom(c));
}, 90_000);

it('projet entier effacé', async () => {
  const m = await equipe({ ...partout('delete') } as TeamProfileCells);
  const { a, b, c, liste, scope, projet, fiche } = m;
  const cle = teamScopeKey(scope);
  const ligne = ligneDe(b);
  await b.app.call('items.create', { projectId: projet, typeKey: 'reunion', title: 'Point', fields: { date_reunion: '2026-12-24' } });
  echanger(liste);
  b.changes.useLaw(regles());
  const k = idDe(b),
    e = idDe(b),
    tpl = idDe(b);
  const lots: TeamRow[][] = [
    [ligne('automation_rules', [k], { id: k, project_id: projet, view_key: 'tableau', name: 'R', spec: '{"when":{},"then":[{"kind":"archive"}]}', enabled: 1 })],
    [ligne('board_extra', [e], { id: e, project_id: projet, view_key: 'tableau_faux', type_keys: '["action"]' })],
    [
      ligne('board_card_templates', [tpl], { id: tpl, project_id: projet, type_key: 'reunion', name: 'Modèle' }),
      ligne('board_card_template_labels', [tpl, 'Etiquette-Confidentielle'], { card_template_id: tpl, label_name: 'Etiquette-Confidentielle' }),
    ],
  ];
  for (const rows of lots) {
    const lot = await fabriquer(b, fiche, rows);
    for (const p of [a, c]) p.recevoir([lot]);
  }
  b.changes.useLaw(teamLawOf(b.s));
  await a.app.call('projects.delete', { id: projet, rev: a.s.projects.get(projet).rev });
  await a.app.call('trash.purgeProject', { projectId: projet, confirmName: 'Site public' });
  c.recevoir(a.envoyer());
  const avant = avisDe(a, b, scope, cle);
  expect(ranger(a, [b, c], cle)).toBe(true);
  const apres = avisDe(a, b, scope, cle);
  expect(apres).toEqual(avant);
  expect(JSON.stringify(a.s.db.all('SELECT key, cells FROM team_rows'))).not.toContain('Confidentiel');
}, 90_000);

it('proposition honnête refusée après coup, puis fiche effacée : le texte reste', async () => {
  const m = await equipe(partout('delete'));
  const { a, b, c, liste, scope, projet, fiche } = m;
  const cle = teamScopeKey(scope);
  const it0 = await b.app.call('items.get', { id: fiche });
  await b.app.call('proposals.create', { projectId: projet, sourceKind: 'text', kind: 'update', itemId: fiche, baseRev: it0.rev, payload: { title: 'Texte-Confidentiel' } } as never);
  echanger(liste);
  changerAcces(m, { reunions: 'edit' }, { [cle]: {} });
  c.recevoir(a.envoyer());
  await supprimer(a, fiche);
  await effacer(a, projet, fiche);
  c.recevoir(a.envoyer());
  expect(ranger(a, [b, c], cle)).toBe(true);
  const reste = a.s.db.all<{ tbl: string }>("SELECT tbl FROM team_rows WHERE cells LIKE '%Confident%'");
  expect(reste).toEqual([]);
}, 90_000);
