/** D-1041 : le journal commun des fournisseurs et des salles dit à chacun qui a changé quoi, d'après les envois signés de l'équipe. */
import { describe, expect, it } from 'vitest';
import { testEnv } from '../helpers/backend';
import { ana, equipeAssemblee, projetPartage, tientLesFournisseurs, tour, type Ordinateur } from '../helpers/equipe-assemblee';

const vide = { otherNames: [] as string[], contact: '', phone: '', email: '', address: '', notes: '' };
const salle = { kind: 'room' as const, place: '', count: 1, notes: '' };
const dit = async (o: Ordinateur, quoi: 'suppliers.history' | 'bookings.history') => (await o.call(quoi, {})).lines.map((l) => [l.mine ? 'moi' : l.by, l.text]);

describe('en équipe', () => {
  equipeAssemblee();

  it('fournisseurs : les mêmes lignes chez les deux, chacune à son auteur, sans coordonnées recopiées', async () => {
    await ana.call('suppliers.addNames', { names: ['Ancien un', 'Ancien deux'] });
    await new Promise((fait) => setTimeout(fait, 5));
    const { bo } = await projetPartage();
    await tientLesFournisseurs(bo);
    const f = await ana.call('suppliers.add', { ...vide, name: 'Nord' });
    await tour(ana, bo);
    const chezBo = (await bo.call('suppliers.list', {})).suppliers.find((c) => c.id === f.id)!;
    const change = await bo.call('suppliers.update', { ...chezBo, name: 'Nord SA', phone: '0102030405' });
    const autre = await bo.call('suppliers.add', { ...vide, name: 'Sud' });
    await bo.call('suppliers.merge', { keepId: autre.id, keepRev: autre.rev, otherId: change.id, otherRev: change.rev });
    await tour(bo, ana);
    const [a, b] = [await dit(ana, 'suppliers.history'), await dit(bo, 'suppliers.history')];
    const recent = (lignes: string[][]) => lignes.slice(0, 5).map(([, texte]) => texte);
    expect(recent(a)).toEqual(recent(b));
    expect(a.slice(0, 5).map(([qui]) => qui)).toEqual(['Bo', 'Bo', 'Bo', 'Bo', 'moi']);
    expect(b.slice(0, 5).map(([qui]) => qui)).toEqual(['moi', 'moi', 'moi', 'moi', 'Ana']);
    expect(recent(a)).toContain('Fiche de « Nord » renommée « Nord SA », et modifiée (Autres écritures, Téléphone)');
    expect(recent(a)).toContain('Fiche de « Nord » ajoutée à l’annuaire');
    expect(recent(a).some((t) => /réunie avec/.test(t!))).toBe(true);
    // Ajoutées avant l'équipe : Bo les voit arriver en une ligne, de la part d'Ana.
    expect(b.some(([qui, t]) => qui === 'Ana' && /^2 fiches .* : Ancien un, Ancien deux$/.test(t!))).toBe(true);
    expect(JSON.stringify([a, b])).not.toContain('0102030405');
  }, 90_000);

  it('une horloge en retard ne range pas un changement avant ce qu’il change ; son heure est à vérifier (D-1209)', async () => {
    const { bo } = await projetPartage();
    await tientLesFournisseurs(bo);
    await ana.call('suppliers.add', { ...vide, name: 'Nord' });
    await tour(ana, bo);
    const chezBo = (await bo.call('suppliers.list', {})).suppliers[0]!;
    const { now, clockNow } = bo.s;
    Object.assign(bo.s, { now: () => '2024-01-05T09:00:00.000Z', clockNow: () => '2024-01-05T09:00:00.000Z' });
    await bo.call('suppliers.update', { ...chezBo, phone: '02' });
    Object.assign(bo.s, { now, clockNow });
    await ana.call('suppliers.add', { ...vide, name: 'Sud' });
    await tour(bo, ana, bo);
    for (const o of [ana, bo]) {
      const { lines } = await o.call('suppliers.history', {});
      expect(lines.map((l) => [l.text, l.late ?? false])).toEqual([
        ['Fiche de « Sud » ajoutée à l’annuaire', false],
        ['Fiche de « Nord » modifiée (Téléphone)', true],
        ['Fiche de « Nord » ajoutée à l’annuaire', false],
      ]);
    }
    expect((await ana.call('suppliers.changes', {})).changes).toMatchObject([{ name: 'Nord', late: true }]);
  }, 90_000);

  it('salles et réservations : ajout, réservation, déplacement, annulation par un autre', async () => {
    const { bo } = await projetPartage();
    const s = await ana.call('bookings.addThing', { ...salle, name: 'Salle bleue' });
    const base = { thingId: s.id, quantity: 1, label: 'Atelier', projectId: null };
    const r = (await ana.call('bookings.save', { ...base, itemId: null, startAt: '2027-03-01T09:00', endAt: '2027-03-01T10:00' })).saved!;
    await ana.call('bookings.save', { ...base, itemId: null, id: r.id, rev: r.rev, startAt: '2027-03-02T09:00', endAt: '2027-03-02T10:00' });
    await ana.call('bookings.saveSeries', { ...base, ifTaken: 'ask', slots: [8, 9].map((j) => ({ startAt: `2027-03-0${j}T09:00`, endAt: `2027-03-0${j}T10:00`, itemId: null })) });
    await tour(ana, bo);
    await bo.call('bookings.cancel', { id: r.id });
    await tour(bo, ana);
    expect(await dit(ana, 'bookings.history')).toEqual([
      ['Bo', 'Réservation annulée : Salle bleue, le 02/03/2027, de 9 h à 10 h (Atelier)'],
      ['moi', 'Réservations faites : Salle bleue, 2 dates, du 08/03/2027 au 09/03/2027 (Atelier)'],
      ['moi', 'Réservation déplacée : Salle bleue, le 02/03/2027, de 9 h à 10 h (Atelier) ; avant, le 01/03/2027, de 9 h à 10 h'],
      ['moi', 'Réservation faite : Salle bleue, le 01/03/2027, de 9 h à 10 h (Atelier)'],
      ['moi', '« Salle bleue » : ajouté au matériel et aux salles'],
    ]);
  }, 90_000);

  it('réservée pour un projet partagé, une salle ne se lit qu’une fois chez chacun', async () => {
    const { bo, projet } = await projetPartage();
    const s = await ana.call('bookings.addThing', { ...salle, name: 'Salle bleue' });
    await ana.call('bookings.saveSeries', { thingId: s.id, quantity: 1, label: 'Point', projectId: projet, ifTaken: 'ask', slots: [8, 9].map((j) => ({ startAt: `2027-03-0${j}T09:00`, endAt: `2027-03-0${j}T10:00`, itemId: null })) });
    await tour(ana, bo, ana);
    for (const [o, qui] of [[ana, 'moi'], [bo, 'Ana']] as const)
      expect(await dit(o, 'bookings.history')).toEqual([[qui, expect.stringMatching(/^Réservations faites : Salle bleue, 2 dates/)], [qui, '« Salle bleue » : ajouté au matériel et aux salles']]);
  }, 90_000);
});

it('sans équipe : le journal de cet ordinateur', async () => {
  const env = testEnv();
  try {
    const app = env.makeApp({ defaultUserName: 'Ana' });
    await app.call('workspace.create', { directory: `${env.root}/e`, name: 'E' });
    const f = await app.call('suppliers.add', { ...vide, name: 'Nord' });
    await app.call('suppliers.update', { ...f, notes: 'Vu' });
    const { lines, more } = await app.call('suppliers.history', {});
    expect(lines.map((l) => l.text)).toEqual(['Fiche de « Nord » modifiée (Notes)', 'Fiche de « Nord » ajoutée à l’annuaire']);
    expect(more).toBe(false);
  } finally {
    await env.cleanup();
  }
}, 60_000);
