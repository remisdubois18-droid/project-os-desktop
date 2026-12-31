/** D-1207 : l'annuaire des fournisseurs se tient avec un droit donné par un administrateur, et chaque changement est dit à qui suit des achats. */
import { describe, expect, it } from 'vitest';
import { admet, ana, equipeAssemblee, membre, ordinateur, projetPartage, tientLesFournisseurs, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const vide = { otherNames: [] as string[], contact: '', phone: '', email: '', address: '', notes: '' };
const annuaire = (o: Ordinateur) => o.call('suppliers.list', {});
const fiche = async (o: Ordinateur, nom: string) => (await annuaire(o)).suppliers.find((c) => c.name === nom);
const change = async (o: Ordinateur, nom: string, plus: Partial<typeof vide>) => {
  const { id, rev, name, otherNames, contact, phone, email, address, notes } = (await fiche(o, nom))!;
  return o.call('suppliers.update', { id, rev, name, otherNames, contact, phone, email, address, notes, ...plus });
};
const avis = async (o: Ordinateur) => (await o.call('suppliers.changes', {})).changes.map((c) => [c.name, c.what.join(', '), c.by.join(', ')]);
const vu = async (o: Ordinateur) => o.call('suppliers.changesSeen', { to: (await o.call('suppliers.changes', {})).to });

describe('le droit « Fournisseurs »', () => {
  it('se demande à un administrateur : un droit sur un projet, même le sien, n’y suffit pas', async () => {
    const { bo } = await projetPartage();
    await ana.call('suppliers.add', { ...vide, name: 'Nord', phone: '01' });
    const sien = (await bo.call('projects.create', { name: 'À Bo', code: 'BO', methodKey: 'builtin.simple' })).id;
    await bo.call('team.shareProject', { projectId: sien, access: [] });
    await tour(ana, bo, ana);
    expect(await annuaire(bo)).toMatchObject({ inTeam: true, mayWrite: false, admins: ['Ana'] });
    expect(await annuaire(ana)).toMatchObject({ mayWrite: true });
    await expect(change(bo, 'Nord', { phone: '02' })).rejects.toThrow('droit « Fournisseurs »');
    await expect(bo.call('suppliers.addNames', { names: ['Sud'] })).rejects.toThrow('droit « Fournisseurs »');
    await tour(bo, ana);
    expect((await fiche(ana, 'Nord'))!.phone).toBe('01');
  }, 90_000);

  it('se donne et se retire personne par personne ; ce qui a été écrit avec lui reste', async () => {
    const { bo } = await projetPartage();
    await ana.call('suppliers.add', { ...vide, name: 'Nord', phone: '01' });
    await tientLesFournisseurs(bo);
    for (const o of [ana, bo]) expect((await o.equipe()).members.map((m) => [m.name, m.suppliers])).toEqual([['Ana', true], ['Bo', true]]);
    // Ce n'est pas un profil de projet.
    expect((await ana.equipe()).profiles.map((p) => p.name).join()).not.toContain('Fournisseurs');
    await change(bo, 'Nord', { phone: '02' });
    await tour(bo, ana);
    expect((await fiche(ana, 'Nord'))!.phone).toBe('02');
    await tientLesFournisseurs(bo, false);
    expect((await annuaire(bo)).mayWrite).toBe(false);
    await expect(change(bo, 'Nord', { phone: '03' })).rejects.toThrow('droit « Fournisseurs »');
    await tour(bo, ana);
    expect((await fiche(ana, 'Nord'))!.phone).toBe('02');
    const cleo = await ordinateur('Cleo');
    await admet(ana, cleo);
    await tour(ana, cleo);
    expect((await fiche(cleo, 'Nord'))!.phone).toBe('02');
    const journal = async (o: Ordinateur) => o.s.db.all<{ t: string }>("SELECT json_extract(data, '$.summary') AS t FROM events WHERE entity_kind = 'team' AND action LIKE 'suppliers%' ORDER BY action").map((l) => l.t);
    for (const o of [ana, bo]) expect(await journal(o)).toEqual(['Ana a donné à Bo le droit « Fournisseurs »', 'Ana a retiré à Bo le droit « Fournisseurs »']);
  }, 90_000);

  it('ne se donne que par un administrateur', async () => {
    const { bo } = await projetPartage();
    await expect(bo.call('team.setSuppliersRight', { memberId: (await membre(bo)).id, given: true })).rejects.toThrow();
    expect((await annuaire(bo)).mayWrite).toBe(false);
  }, 90_000);
});

describe('ce que les autres changent', () => {
  it('se dit dans « Rappels » à qui suit des achats, jusqu’à ce que la personne l’ait vu', async () => {
    const { bo } = await projetPartage();
    await ana.call('suppliers.add', { ...vide, name: 'Nord', phone: '01' });
    await tientLesFournisseurs(bo);
    await change(bo, 'Nord', { phone: '02' });
    await change(bo, 'Nord', { notes: 'À payer autrement' });
    await bo.call('suppliers.add', { ...vide, name: 'Est' });
    await tour(bo, ana);
    expect(await avis(ana)).toEqual([['Nord', 'Téléphone, Notes', 'Bo']]);
    // Qui l'a fait le sait déjà.
    expect(await avis(bo)).toEqual([]);
    const avant = (await ana.call('suppliers.changes', {})).to;
    await change(bo, 'Nord', { email: 'nord@exemple.fr' });
    await tour(bo, ana);
    // Arrivé entre la lecture et « J'ai vu » : il reste à voir.
    await ana.call('suppliers.changesSeen', { to: avant });
    expect(await avis(ana)).toEqual([['Nord', 'Courriel', 'Bo']]);
    await vu(ana);
    expect(await avis(ana)).toEqual([]);
    await ana.call('workspace.close');
    await ana.demarre(false);
    expect(await avis(ana)).toEqual([]);
  }, 90_000);

  it('une fiche retirée puis refaite sous le même nom se dit aussi', async () => {
    const { bo } = await projetPartage();
    await ana.call('suppliers.add', { ...vide, name: 'Nord', phone: '01' });
    await tientLesFournisseurs(bo);
    const { id, rev } = (await fiche(bo, 'Nord'))!;
    await bo.call('suppliers.remove', { id, rev });
    await bo.call('suppliers.add', { ...vide, name: 'nord', phone: '02' });
    await tour(bo, ana);
    expect(await avis(ana)).toEqual([['nord', 'Fiche refaite', 'Bo']]);
  }, 90_000);

  it('une fiche changée puis retirée ne se dit plus : il n’y a plus rien à vérifier', async () => {
    const { bo } = await projetPartage();
    await ana.call('suppliers.add', { ...vide, name: 'Nord', phone: '01' });
    await ana.call('suppliers.add', { ...vide, name: 'Sud', phone: '01' });
    await tientLesFournisseurs(bo);
    for (const nom of ['Nord', 'Sud']) await change(bo, nom, { phone: '02' });
    const { id, rev } = (await fiche(bo, 'Nord'))!;
    await bo.call('suppliers.remove', { id, rev });
    await tour(bo, ana);
    expect(await avis(ana)).toEqual([['Sud', 'Téléphone', 'Bo']]);
  }, 90_000);

  it('une fiche neuve qui reprend un fournisseur connu parmi ses autres écritures se dit aussi', async () => {
    const { bo } = await projetPartage();
    await ana.call('suppliers.add', { ...vide, name: 'Nord', phone: '01' });
    await tientLesFournisseurs(bo);
    const { id, rev } = (await fiche(bo, 'Nord'))!;
    await bo.call('suppliers.remove', { id, rev });
    await bo.call('suppliers.add', { ...vide, name: 'Nord et fils', otherNames: ['NORD'], phone: '02' });
    await bo.call('suppliers.add', { ...vide, name: 'Ouest', phone: '03' });
    await tour(bo, ana);
    expect(await avis(ana)).toEqual([['Nord et fils', 'Fiche refaite', 'Bo']]);
  }, 90_000);

  it('une personne qui entre n’apprend pas ce qui était déjà là', async () => {
    const { bo } = await projetPartage();
    await ana.call('suppliers.add', { ...vide, name: 'Nord', phone: '01' });
    await tientLesFournisseurs(bo);
    await change(bo, 'Nord', { phone: '02' });
    await tour(bo, ana);
    const cleo = await ordinateur('Cleo');
    await admet(ana, cleo, true);
    await tour(ana, cleo);
    expect((await fiche(cleo, 'Nord'))!.phone).toBe('02');
    expect(await avis(cleo)).toEqual([]);
    await change(bo, 'Nord', { phone: '03' });
    await tour(bo, cleo);
    expect(await avis(cleo)).toEqual([['Nord', 'Téléphone', 'Bo']]);
  }, 90_000);

  it('qui ne suit aucun achat ne reçoit pas cet avis', async () => {
    const { bo, projet } = await projetPartage();
    const lecture = (await ana.equipe()).profiles.find((p) => p.name === 'Lecture')!.id;
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: lecture } });
    await ana.call('suppliers.add', { ...vide, name: 'Nord', phone: '01' });
    await tour(ana, bo);
    await change(ana, 'Nord', { phone: '02' });
    await tour(ana, bo);
    expect((await fiche(bo, 'Nord'))!.phone).toBe('02');
    expect(await avis(bo)).toEqual([]);
  }, 90_000);
});
