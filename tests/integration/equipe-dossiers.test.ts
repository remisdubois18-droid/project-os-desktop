/** D-532, D-591 : dossiers de documents rangés par deux personnes en même temps. Un dossier cite un dossier de la même table. */
import { afterEach, describe, expect, it } from 'vitest';
import { echanger, fermerPostes, memeEtat, partage, type Poste } from '../helpers/postes';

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
});
