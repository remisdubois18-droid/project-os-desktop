/** D-532, D-535 : le ménage d'un objet effacé pour de bon retire ce qui a été saisi, et ne change l'avis des droits sur aucun lot. */
import { afterEach, expect, it } from 'vitest';
import { teamScopeKey, type TeamCell, type TeamRow } from '../../src/core/contracts/team';
import { newId } from '../../src/core/domain/ids';
import type { TeamActOp } from '../../src/core/team/acts';
import { teamLawOf } from '../../src/backend/modules/team/rights/law';
import { provideTeam } from '../../src/backend/modules/team/rights/port';
import { sha256 } from '../../src/backend/util/hash';
import { equipe, fabriquer, fiche as membreDe, idDe, membre, partout, stateOf } from '../helpers/equipe-droits';
import { echanger, effacer, fermerPostes, supprimer, type Poste } from '../helpers/postes';

afterEach(fermerPostes);
const QUAND = '2027-01-10T08:00:00.000Z';
type Valeurs = Record<string, string | number | null>;

it('chaque lot se juge de même avant et après le ménage, accès ouvert ou coupé', async () => {
  const { a, b, c, liste, scope, projet, fiche: id } = await equipe(partout('delete'));
  // Un membre retiré garde son nom : personne ne signe à sa place.
  a.changes.act([{ kind: 'member-add', member: { ...membreDe(c, false), id: newId(), name: 'Dao Partie' } }]);
  echanger(liste);
  const ligne = (table: string, valeurs: Valeurs, kind: 'insert' | 'update' = 'insert', plus: TeamCell[] = []): TeamRow => {
    const t = b.changes.catalog.byName.get(table)!;
    const colonnes = kind === 'insert' ? t.columns : Object.keys(valeurs).filter((x) => x !== 'id');
    return { table, key: [valeurs.id!], kind, cells: [...colonnes.filter((x) => !plus.some((p) => p.column === x)).map((column) => ({ column, value: valeurs[column] ?? null })), ...plus] };
  };
  const mot = (signe: string, plus: TeamCell[] = []): TeamRow => ligne('card_comments', { id: idDe(b), project_id: projet, item_id: id, text: 'Texte-Confidentiel', author_id: b.s.actor.id, created_at: QUAND, created_by: signe, updated_at: QUAND, updated_by: signe }, 'insert', plus);
  const version = idDe(a);
  a.s.tx(() => a.s.db.run("INSERT INTO document_versions (id, document_id, version, source, file_name, relative_path, size, sha256, created_at, created_by, project_id) VALUES (?, ?, 1, 'imported', 'v1-n.docx', 'files/documents/' || ? || '/versions/v1-n.docx', 1, ?, ?, 'Ana', ?)", version, id, id, sha256('x'), QUAND, projet));
  echanger(liste);
  const circuit = idDe(b);
  const relecteur = (nom: string, autre: Valeurs = {}): Valeurs => ({ id: idDe(b), circuit_id: circuit, project_id: projet, position: 1, reviewer_name: nom, inscribed: 0, ...autre });
  const [cleo, dehors] = [relecteur('Cleo'), relecteur('Zoé-Confidentielle')];
  const visa = (de: Valeurs, inscribed: number): TeamRow => ligne('doc_review_reviewers', { id: de.id!, verdict: 'favorable', reason: 'Texte-Confidentiel', inscribed, given_at: QUAND }, 'update');
  const lots: TeamRow[][] = [
    [mot('Bao')], [mot('Cleo')], [mot('  CLEO ')], [mot('Dao Partie')], [mot('Personne-Confidentielle')],
    [mot('Bao', [{ column: 'created_by', key: 'x', value: 'Bao' }])],
    [ligne('doc_review_circuits', { id: circuit, project_id: projet, document_id: id, version_id: version, version: 1, in_turn: 0, state: 'open', created_by_actor_id: newId(), created_at: QUAND, rev: 1 })],
    [ligne('doc_review_reviewers', cleo)], [ligne('doc_review_reviewers', dehors)],
    [visa(cleo, 0)], [visa(cleo, 1)], [visa(dehors, 0)], [visa(dehors, 1)],
    [ligne('doc_review_reviewers', relecteur('Cleo', { verdict: 'favorable' }))],
    [ligne('doc_review_reviewers', relecteur('Zoé-Confidentielle', { verdict: 'favorable' }))],
    [ligne('doc_review_reviewers', relecteur('Zoé-Confidentielle', { verdict: 'favorable', inscribed: 1 }))],
    [ligne('doc_review_reviewers', relecteur('Zoé-Confidentielle', { reviewer_account_id: 'compte' }))],
    [ligne('doc_review_circuits', { id: circuit, state: 'closed', ended_at: QUAND }, 'update')],
    [ligne('doc_review_circuits', { id: circuit, state: 'open' }, 'update')],
  ];
  for (const rows of lots) {
    const lot = await fabriquer(b, id, rows);
    for (const p of [a, c]) p.recevoir([lot]);
  }
  await supprimer(a, id);
  await effacer(a, projet, id);
  c.recevoir(a.envoyer());

  const cle = teamScopeKey(scope);
  const avis = (p: Poste, ops: readonly TeamActOp[]): (string | null)[] => {
    provideTeam(p.s, () => ({ state: stateOf(ops), memberId: membre(p), deviceId: p.deviceId, stateOf, nextRef: () => null }) as never);
    const { register } = p.changes;
    return p.s.db.all<{ seq: number }>('SELECT seq FROM team_ops WHERE scope = ? AND device_id = ? ORDER BY seq', cle, b.deviceId).map(({ seq }) => {
      const ref = { deviceId: b.deviceId, seq };
      const op = register.op(cle, ref)!;
      return teamLawOf(p.s).judge({ scope, refs: [ref], deviceId: b.deviceId, memberId: op.memberId, stamp: op.stamp, ...register.seensOf(cle, ref)!, rows: register.rowsOf(cle, ref), acts: op.acts });
    });
  };
  const tous = a.changes.teamOps();
  const acces = { ouvert: tous, coupe: tous.filter((op) => !op.acts.some((x) => x.kind === 'access-set' && x.memberId === membre(b))), sansDao: tous.filter((op) => !JSON.stringify(op.acts).includes('Dao Partie')) };
  const avant = Object.values(acces).map((ops) => avis(a, ops));
  expect(avant[0]!.filter((x) => x !== null).length).toBeGreaterThan(8);
  expect(avant[0]!.filter((x) => x === null).length).toBeGreaterThan(6);
  const vus = a.changes.received();
  expect(a.changes.tidy(cle, { deposited: 1e6, others: [b, c].map((p) => ({ deviceId: p.deviceId, received: vus[cle]!, made: vus[cle]![p.deviceId] ?? 0, teamMade: vus.team![p.deviceId] ?? 0 })) })).toBe(true);
  expect(JSON.stringify(a.s.db.all('SELECT cells FROM team_rows'))).not.toContain('Confidentiel');
  expect(Object.values(acces).map((ops) => avis(a, ops))).toEqual(avant);
  expect(Object.values(acces).map((ops) => avis(c, ops))).toEqual(avant);
}, 90_000);
