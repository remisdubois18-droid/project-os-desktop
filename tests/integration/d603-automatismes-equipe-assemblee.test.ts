/** D-603 avec l'équipe assemblée : vraies clés, vrai dossier partagé, vraie boucle d'échange. Une absence, un remplaçant, un retour. */
import { describe, expect, it } from 'vitest';
import { toIsoDate } from '../../src/core/domain/dates';
import { ana, equipeAssemblee, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const dater = async (o: Ordinateur, id: string) => o.call('items.update', { id, rev: (await o.call('items.get', { id })).rev, fields: { echeance: toIsoDate(new Date()) } });
const commentaires = async (o: Ordinateur, itemId: string) => (await o.call('comment.list', { itemId })).comments.map((c) => c.text);

describe('D-603 — équipe assemblée', () => {
  it('Bo remplace Ana absente ; à son retour, Ana attend l’échange et ne refait rien', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await dater(ana, fiche);
    await ana.call('flow.save', { projectId: projet, name: 'Le jour dit', spec: { typeKey: 'action', when: { kind: 'due', days: 0 }, only: [], then: [{ kind: 'comment', text: 'C’est aujourd’hui' }] } });
    await tour(ana, bo);
    expect(await bo.call('flow.runDue', {})).toEqual({ done: 0, failed: 0, waiting: false });
    await ana.app.call('workspace.close');

    const f = (await bo.call('flow.list', { projectId: projet })).flows[0]!;
    expect(f.duty).toEqual({ by: 'other', owner: 'Ana', label: 'Portable' });
    await bo.call('flow.takeOver', { projectId: projet, id: f.id, rev: f.rev });
    expect(await bo.call('flow.runDue', {})).toEqual({ done: 1, failed: 0, waiting: false });
    await bo.echange();

    await ana.demarre(false);
    expect(await ana.call('flow.runDue', {})).toEqual({ done: 0, failed: 0, waiting: true });
    await tour(ana, bo);
    expect(await ana.call('flow.runDue', {})).toEqual({ done: 0, failed: 0, waiting: false });
    expect(await commentaires(ana, fiche)).toEqual(['C’est aujourd’hui']);
    expect((await ana.call('flow.list', { projectId: projet })).flows[0]!.duty).toEqual({ by: 'other', owner: 'Bo', label: 'Poste Bo' });
  }, 90_000);
});
