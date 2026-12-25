/** D-549 : un programme modifié qui tait un nouveau nom ne répond pas à la place de la personne renommée. */
import { afterEach, expect, it } from 'vitest';
import type { TeamRow } from '../../src/core/contracts/team';
import { sha256 } from '../../src/backend/util/hash';
import { equipe, fabriquer, idDe, membre, partout, refus } from '../helpers/equipe-droits';
import { echanger, fermerPostes, modifier, type Envoi } from '../helpers/postes';

afterEach(fermerPostes);
const QUAND = '2026-01-01T00:00:00.000Z';

it('un lot qui tait le nouveau nom, mais répond à un lot qui le connaît, est jugé avec', async () => {
  const { a, b, c, projet, fiche, liste } = await equipe(partout('edit'));
  const avant = b.changes.received().team![a.deviceId]!;
  a.changes.act([{ kind: 'rename', target: { kind: 'member', id: membre(c) }, name: 'Max' }]);
  const doc = (await a.app.call('items.create', { projectId: projet, typeKey: 'document', title: 'Note' })).id;
  const [version, circuit, relecteur] = [idDe(a), idDe(a), idDe(a)];
  a.s.tx(() => {
    a.s.db.run("INSERT INTO document_versions (id, document_id, version, source, file_name, relative_path, size, sha256, created_at, created_by, project_id) VALUES (?, ?, 1, 'imported', 'n.docx', 'files/documents/' || ? || '/versions/n.docx', 1, ?, ?, 'Ana', ?)", version, doc, doc, sha256('x'), QUAND, projet);
    a.s.db.run("INSERT INTO doc_review_circuits (id, project_id, document_id, version, version_id, state, created_by_actor_id, created_at, rev) VALUES (?, ?, ?, 1, ?, 'open', 'ana', ?, 1)", circuit, projet, doc, version, QUAND);
    a.s.db.run('INSERT INTO doc_review_reviewers (id, circuit_id, project_id, position, reviewer_name, inscribed) VALUES (?, ?, ?, 1, ?, 0)', relecteur, circuit, projet, 'Max');
  });
  echanger(liste);
  for (const p of liste) expect(refus(p), p.nom).toEqual([]);

  // Comme un visa reçu d'une personne hors de l'équipe : sans rien savoir du nouveau nom, il passerait.
  const visa: TeamRow = { table: 'doc_review_reviewers', kind: 'update', key: [relecteur], cells: [{ column: 'verdict', value: 'favorable' }, { column: 'given_at', value: QUAND }, { column: 'given_by_actor_id', value: 'bao' }] };
  const recu: TeamRow = { ...visa, cells: [...visa.cells, { column: 'inscribed', value: 1 }, { column: 'source', value: 'courriel' }] };
  const lot = await fabriquer(b, fiche, [recu]);
  expect(lot.header.teamSeen[a.deviceId]!.seq).toBeGreaterThan(avant);
  const { sha256: digest } = a.s.db.get<{ sha256: string }>("SELECT sha256 FROM team_ops WHERE scope = 'team' AND device_id = ? AND seq = ?", a.deviceId, avant)!;
  const triche: Envoi = { ...lot, header: { ...lot.header, teamSeen: { ...lot.header.teamSeen, [a.deviceId]: { seq: avant, sha256: digest } } } };
  for (const p of [a, c]) {
    p.recevoir([triche]);
    expect(refus(p), p.nom).toEqual([expect.stringContaining('rights:')]);
    expect(p.s.db.get('SELECT verdict FROM doc_review_reviewers WHERE id = ?', relecteur), p.nom).toEqual({ verdict: null });
  }
  // La personne renommée, elle, répond.
  await modifier(c, fiche, { title: 'Suite' });
  const [sien] = c.envoyer() as [Envoi];
  a.recevoir([{ ...sien, op: { ...sien.op, rows: [visa], files: [] }, sha256: sha256('sien') }]);
  expect(refus(a)).toHaveLength(1);
  expect(a.s.db.get('SELECT verdict FROM doc_review_reviewers WHERE id = ?', relecteur)).toEqual({ verdict: 'favorable' });
}, 90_000);
