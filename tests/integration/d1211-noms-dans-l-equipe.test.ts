/** D-1211 : prendre le nom d'un autre membre se fait en le sachant, et une fiche fournisseur nomme qui l'a vraiment changée. */
import { describe, expect, it } from 'vitest';
import { admet, ana, equipeAssemblee, ordinateur, tientLesFournisseurs, tour } from '../helpers/equipe-assemblee';

equipeAssemblee();

describe('changer son nom', () => {
  it('prévient quand un autre membre le porte, sans l’interdire', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    await expect(bo.call('profile.update', { name: ' ana ' })).rejects.toMatchObject({ code: 'CONFLICT', details: { reason: 'shared_name' } });
    expect((await bo.call('profile.get')).name).toBe('Bo');
    expect((await bo.call('profile.update', { name: 'Ana', sharedName: true })).name).toBe('Ana');
    // Son propre nom, et un nom que personne ne porte, passent sans rien demander.
    expect((await bo.call('profile.update', { name: 'Bo' })).name).toBe('Bo');
    expect((await bo.call('profile.update', { name: 'Bo Martin' })).name).toBe('Bo Martin');
  }, 60_000);

  it('refuse un nom qui mêle des alphabets semblables, dans une équipe ou non', async () => {
    const seule = await ordinateur('Zoé');
    await expect(seule.call('profile.update', { name: '\u0410na', sharedName: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await seule.call('profile.get')).name).toBe('Zoé');
  }, 60_000);

  it('une fiche fournisseur nomme le membre qui l’a changée, pas le nom écrit dessus', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    await tientLesFournisseurs(bo);
    const vide = { otherNames: [], contact: '', phone: '', email: '', address: '', notes: '' };
    await ana.call('suppliers.add', { name: 'Nord', ...vide });
    await tour(ana, bo);
    await bo.call('profile.update', { name: 'Bo Martin' });
    const fiche = (await bo.call('suppliers.list', {})).suppliers[0]!;
    await bo.call('suppliers.update', { id: fiche.id, rev: fiche.rev, name: 'Nord', ...vide, phone: '01 02 03 04 05' });
    await tour(bo, ana);
    expect((await ana.call('suppliers.list', {})).suppliers).toMatchObject([{ phone: '01 02 03 04 05', updatedBy: 'Bo' }]);
  }, 60_000);
});
