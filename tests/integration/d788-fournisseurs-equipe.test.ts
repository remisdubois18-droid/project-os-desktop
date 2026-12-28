/** D-788 avec l'équipe assemblée : l'annuaire est à toute l'équipe. */
import { describe, expect, it } from 'vitest';
import { ana, equipeAssemblee, membre, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const vide = { otherNames: [] as string[], contact: '', phone: '', email: '', address: '', notes: '' };
const lues = async (o: Ordinateur) => (await o.call('suppliers.list', {})).suppliers;

describe('D-788, équipe assemblée', () => {
  it('une fiche arrive chez l’autre, qui la complète et la retire ; deux saisies différentes se gardent toutes les deux', async () => {
    const { bo } = await projetPartage();
    const f = await ana.call('suppliers.add', { ...vide, name: 'Nord' });
    await tour(ana, bo);
    expect((await bo.call('suppliers.list', {})).inTeam).toBe(true);
    const [chezBo] = await lues(bo);
    await ana.call('suppliers.update', { ...f, phone: '01' });
    await bo.call('suppliers.update', { ...chezBo!, email: 'nord@exemple.fr' });
    await tour(ana, bo, ana);
    for (const o of [ana, bo]) expect(await lues(o)).toMatchObject([{ name: 'Nord', phone: '01', email: 'nord@exemple.fr' }]);
    const [c] = await lues(bo);
    await bo.call('suppliers.remove', { id: c!.id, rev: c!.rev });
    await tour(bo, ana);
    expect(await lues(ana)).toEqual([]);
  }, 90_000);

  it('la même fiche ajoutée des deux côtés : les deux restent, puis se réunissent', async () => {
    const { bo } = await projetPartage();
    await ana.call('suppliers.add', { ...vide, name: 'Nord', phone: '01' });
    await bo.call('suppliers.add', { ...vide, name: 'nord', email: 'nord@exemple.fr' });
    await tour(ana, bo, ana);
    const [a, b] = await lues(ana);
    expect(b).toBeDefined();
    // Une fiche en double se corrige quand même.
    await ana.call('suppliers.update', { ...a!, notes: 'Vu' });
    const [c] = (await lues(ana)).filter((x) => x.id === a!.id);
    await ana.call('suppliers.merge', { keepId: a!.id, keepRev: c!.rev, otherId: b!.id, otherRev: b!.rev });
    await tour(ana, bo);
    for (const o of [ana, bo]) expect(await lues(o)).toMatchObject([{ phone: '01', email: 'nord@exemple.fr', notes: 'Vu' }]);
  }, 90_000);

  it('chacun réunit les deux mêmes fiches en gardant l’autre : il en reste une, pas zéro', async () => {
    const { bo } = await projetPartage();
    await ana.call('suppliers.add', { ...vide, name: 'Nord', phone: '01' });
    await bo.call('suppliers.add', { ...vide, name: 'Nord', phone: '01' });
    await tour(ana, bo, ana);
    for (const [o, garde] of [[ana, 0], [bo, 1]] as const) {
      const deux = (await lues(o)).sort((a, b) => (a.id < b.id ? -1 : 1));
      await o.call('suppliers.merge', { keepId: deux[garde]!.id, keepRev: deux[garde]!.rev, otherId: deux[1 - garde]!.id, otherRev: deux[1 - garde]!.rev });
    }
    await tour(ana, bo, ana, bo);
    for (const o of [ana, bo]) expect(await lues(o)).toMatchObject([{ name: 'Nord', phone: '01' }]);
    // Une fiche en double retirée par erreur revient, elle aussi.
    await ana.call('suppliers.add', { ...vide, name: 'nord', phone: '02', restoring: true });
    expect(await lues(ana)).toHaveLength(2);
  }, 90_000);

  it('en Lecture partout, l’annuaire se lit et ne se change pas pour l’équipe', async () => {
    const { bo, projet } = await projetPartage();
    await ana.call('suppliers.add', { ...vide, name: 'Nord' });
    const lecture = (await ana.equipe()).profiles.find((p) => p.name === 'Lecture')!.id;
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: lecture } });
    await tour(ana, bo);
    const [f] = await lues(bo);
    expect(f!.name).toBe('Nord');
    await bo.call('suppliers.update', { ...f!, phone: '99' }).catch(() => undefined);
    await tour(bo, ana, bo);
    expect((await lues(ana))[0]!.phone).toBe('');
  }, 90_000);
});
