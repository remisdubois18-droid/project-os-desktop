/** Une personne en Lecture commente, corrige et retire ses commentaires, et rien d'autre (D-535). */
import { afterEach, describe, expect, it } from 'vitest';
import type { TeamRow } from '../../src/core/contracts/team';
import { newId } from '../../src/core/domain/ids';
import { sha256 } from '../../src/backend/util/hash';
import { admet, ana, equipeAssemblee, membre, ordinateur, profil, tour } from '../helpers/equipe-assemblee';
import { equipe, partout, refus, verdicts } from '../helpers/equipe-droits';
import { echanger, fermerPostes, modifier, type Envoi, type Poste } from '../helpers/postes';

const textes = (p: Poste) => p.s.db.all<{ text: string }>('SELECT text FROM card_comments ORDER BY id').map((c) => c.text);
const titre = (p: Poste, id: string) => p.s.db.get<{ title: string }>('SELECT title FROM items WHERE id = ?', id)!.title;

describe('trois vrais ordinateurs', () => {
  equipeAssemblee();
  it('Ana mentionne Bo ; il répond, corrige, retire ; la fiche ne change pas', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
    const fiche = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Travail' })).id;
    const acces = { memberId: (await membre(bo)).id, access: { kind: 'profile' as const, profileId: (await profil('Lecture')).id } };
    await ana.call('team.shareProject', { projectId: projet, access: [acces] });
    await tour(ana, bo);
    const avant = await ana.call('items.get', { id: fiche });
    await ana.call('comment.add', { itemId: fiche, text: '@Bo ton avis ?' });
    await tour(ana, bo);
    const vus = async () => (await ana.call('comment.list', { itemId: fiche })).comments.map((c) => c.text);

    const reponse = (await bo.call('comment.add', { itemId: fiche, text: '@Ana d’accord' })).comments.find((c) => c.text === '@Ana d’accord')!;
    await tour(bo, ana);
    expect(await vus()).toContain('@Ana d’accord');
    await bo.call('comment.edit', { id: reponse.id, text: '@Ana d’accord, lundi' });
    await tour(bo, ana);
    expect(await vus()).toContain('@Ana d’accord, lundi');
    await bo.call('comment.remove', { id: reponse.id });
    await tour(bo, ana);
    expect(await vus()).not.toContain('@Ana d’accord, lundi');
    expect(await ana.call('items.get', { id: fiche })).toEqual(avant);

    const { rev } = await bo.call('items.get', { id: fiche });
    await expect(bo.call('items.update', { id: fiche, rev, title: 'Changé' })).rejects.toThrow(/ouvert en Lecture/);
    await ana.call('team.setAccess', { projectId: projet, memberId: acces.memberId, access: { kind: 'none' } });
    await tour(ana, bo);
    await expect(bo.call('comment.add', { itemId: fiche, text: 'Encore' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 120_000);

  it('projet clôturé, fiche à la corbeille : le refus dit sa raison, pas la Lecture', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
    const fiche = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Travail' })).id;
    const autre = await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Retirée' });
    await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } }] });
    await ana.call('items.delete', { id: autre.id, rev: (await ana.call('items.get', { id: autre.id })).rev });
    await ana.call('projects.close', { id: projet, rev: ana.s.projects.get(projet).rev, kind: 'approved', comment: 'Terminé' });
    await tour(ana, bo);
    for (const itemId of [fiche, autre.id]) await expect(bo.call('comment.add', { itemId, text: 'Trop tard' })).rejects.toThrow(/^(?!.*ouvert en Lecture)/);
    expect(bo.s.db.all('SELECT id FROM card_comments')).toEqual([]);
  }, 120_000);
});

describe('programme modifié, et ordre d’arrivée', () => {
  afterEach(fermerPostes);
  /** Un vrai commentaire de ce poste, dont les lignes sont remplacées. */
  async function faux(p: Poste, itemId: string, lignes: (vraies: TeamRow[]) => TeamRow[]): Promise<Envoi> {
    await p.app.call('comment.add', { itemId, text: 'Prétexte' });
    const [lot] = p.envoyer() as [Envoi];
    return { ...lot, op: { ...lot.op, rows: lignes(lot.op.rows), files: [] }, sha256: sha256(newId()) };
  }
  const pose = (r: TeamRow, column: string, value: string): TeamRow => ({ ...r, cells: r.cells.map((c) => (c.column === column ? { column, value } : c)) });
  const sur = (table: string, f: (r: TeamRow) => TeamRow) => (rows: TeamRow[]) => rows.map((r) => (r.table === table ? f(r) : r));

  /** La trace d'une suppression définitive, telle que la Corbeille l'écrit. */
  function effacement(rows: TeamRow[]): TeamRow {
    const id = newId();
    const project = rows.find((r) => r.table === 'events')!.cells.find((c) => c.column === 'project_id')!;
    const cells = Object.entries({ id, at: new Date().toISOString(), by: 'Bao', counts: '{}', events: 1 }).map(([column, value]) => ({ column, value }));
    return { table: 'trash_purges', kind: 'insert', key: [id], cells: [...cells, project] };
  }
  const purge = (id: string): TeamRow => ({ table: 'events', kind: 'purge', key: [id], cells: [] });

  const TRICHES: [string, (rows: TeamRow[], id: string, autre: string, trace: string) => TeamRow[]][] = [
    ['le titre de la fiche glissé avec', (rows, id) => [...rows, { table: 'items', kind: 'update', key: [id], cells: [{ column: 'title', value: 'Glissé' }] }]],
    ['le commentaire d’Ana réécrit', (rows, _, autre) => [...rows.filter((r) => r.table === 'events'), { table: 'card_comments', kind: 'update', key: [autre], cells: [{ column: 'text', value: 'Refait' }] }]],
    ['signé du nom d’Ana', (rows) => sur('card_comments', (r) => pose(r, 'created_by', 'Ana'))(rows)],
    ['une trace d’un autre genre', (rows) => sur('events', (r) => pose(r, 'entity_kind', 'item'))(rows)],
    ['une trace seule, sans commentaire', (rows) => rows.filter((r) => r.table === 'events')],
    ['une trace de suppression définitive', (rows) => [...rows, effacement(rows)]],
    ['un événement effacé pour de bon', (rows, _id, _autre, trace) => [...rows, purge(trace)]],
    ['les deux ensemble', (rows, _id, _autre, trace) => [...rows, effacement(rows), purge(trace)]],
    ['une fiche inconnue', (rows) => rows.map((r) => pose(pose(r, 'item_id', newId()), 'entity_id', newId()))],
  ];
  it.each(TRICHES)('%s : refusé partout pareil', async (_, triche) => {
    const { a, b, c, liste, fiche } = await equipe({});
    const autre = (await a.app.call('comment.add', { itemId: fiche, text: 'D’Ana' })).comments[0]!.id;
    const trace = a.s.db.get<{ id: string }>("SELECT id FROM events WHERE entity_kind = 'comment' ORDER BY rowid DESC")!.id;
    echanger(liste);
    const lot = await faux(b, fiche, (rows) => triche(rows, fiche, autre, trace));
    for (const p of [a, c]) p.recevoir([lot]);
    for (const p of [a, c]) {
      expect(refus(p), p.nom).toHaveLength(1);
      expect(textes(p), p.nom).toEqual(['D’Ana']);
      expect(titre(p, fiche), p.nom).toBe('Écrire le cahier des charges');
    }
    expect(verdicts(a)).toEqual(verdicts(c));
  }, 90_000);

  it('passé en Lecture sans le savoir : son commentaire reste, son titre non, dans les deux ordres', async () => {
    const { a, b, c, fiche, donner } = await equipe(partout('edit'));
    donner(b, {});
    const acte = a.envoyer();
    await b.app.call('comment.add', { itemId: fiche, text: 'Un avis' });
    await modifier(b, fiche, { title: 'Titre de Bao' });
    const lots = b.envoyer();
    a.recevoir(lots);
    c.recevoir(lots);
    c.recevoir(acte);
    b.recevoir(acte);
    for (const p of [a, b, c]) {
      expect(textes(p), p.nom).toEqual(['Un avis']);
      expect(titre(p, fiche), p.nom).toBe('Écrire le cahier des charges');
    }
    expect(verdicts(a)).toEqual(verdicts(c));
  }, 90_000);
});
