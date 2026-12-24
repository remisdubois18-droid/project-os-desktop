/** D-532, D-591 : dossiers de documents rangés par deux personnes en même temps. Un dossier cite un dossier de la même table. */
import { afterEach, describe, expect, it } from 'vitest';
import type { TeamRow } from '../../src/core/contracts/team';
import { echanger, fermerPostes, memeEtat, partage, type Envoi, type Poste } from '../helpers/postes';

afterEach(fermerPostes);

const dossier = async (p: Poste, projectId: string, name: string, parentId: string | null = null): Promise<string> => (await p.app.call('documents.createShelf', { projectId, name, parentId })).id;
const dessus = (p: Poste, id: string): string | null | undefined => p.s.db.get<{ parent_id: string | null }>('SELECT parent_id FROM document_folders WHERE id = ?', id)?.parent_id;

describe('dossiers de documents', () => {
  it('un dossier créé dans un dossier supprimé au même moment remonte au premier niveau, et les échanges continuent', async () => {
    const { postes: [a, b], scope, projet } = await partage('Ana', 'Bao');
    const plans = await dossier(a!, projet, 'Plans');
    echanger([a!, b!]);
    await a!.app.call('documents.removeShelf', { folderId: plans });
    const lots = await dossier(b!, projet, 'Lots', plans);
    echanger([a!, b!]);
    for (const p of [a!, b!]) expect([dessus(p, plans), dessus(p, lots)]).toEqual([undefined, null]);
    const suite = await dossier(b!, projet, 'Suite');
    echanger([a!, b!]);
    expect(dessus(a!, suite)).toBeNull();
    memeEtat([a!, b!], scope);
  });

  it('deux dossiers rangés l’un dans l’autre au même moment : le dernier rangement est mis de côté', async () => {
    const { postes: [a, b], scope, projet } = await partage('Ana', 'Bao');
    const plans = await dossier(a!, projet, 'Plans');
    const lots = await dossier(a!, projet, 'Lots');
    echanger([a!, b!]);
    await a!.app.call('documents.updateShelf', { folderId: plans, parentId: lots });
    await b!.app.call('documents.updateShelf', { folderId: lots, parentId: plans });
    echanger([a!, b!]);
    for (const p of [a!, b!]) expect([dessus(p, plans), dessus(p, lots)]).toEqual([lots, null]);
    memeEtat([a!, b!], scope);
  });

  it('un dossier que la base refuse n’arrête ni celui qu’il contient, ni la suite', async () => {
    const { postes: [a, b], projet } = await partage('Ana', 'Bao');
    const plans = await dossier(b!, projet, 'Plans');
    const lots = await dossier(b!, projet, 'Lots', plans);
    // Les deux dossiers dans un seul lot, le premier sans nom.
    const [premier, second] = b!.envoyer() as [Envoi, Envoi];
    const duDossier = (r: TeamRow): boolean => r.table === 'document_folders';
    const sansNom = premier.op.rows.filter(duDossier).map((r) => ({ ...r, cells: r.cells.filter((c) => c.column !== 'name') }));
    expect(sansNom).toHaveLength(1);
    a!.recevoir([
      { ...premier, op: { ...premier.op, rows: premier.op.rows.filter((r) => !duDossier(r)) } },
      { ...second, op: { ...second.op, rows: [...sansNom, ...second.op.rows] } },
    ]);
    expect([dessus(a!, plans), dessus(a!, lots)]).toEqual([undefined, null]);
    expect(a!.s.db.all("SELECT reason FROM team_ops WHERE state = 'waiting'")).toEqual([]);
  });
});
