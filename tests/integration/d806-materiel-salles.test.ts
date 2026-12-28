/** D-806 et D-807 : matériel et salles communs à tous les projets, réservations à l'heure, conflits, projet supprimé ou clôturé. */
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projet: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: `${env.root}/espace`, name: 'Essai' });
  projet = (await app.call('projects.create', { name: 'Déménagement', code: 'DEM', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const salle = (name = 'Salle A') => app.call('bookings.addThing', { name, kind: 'room', place: '1er étage', count: 1, notes: '' });
const valeurs = (thingId: string, from = '09:00', to = '10:00') => ({ thingId, startAt: `2027-01-12T${from}`, endAt: `2027-01-12T${to}`, quantity: 1, label: '', projectId: null as string | null, itemId: null as string | null });
const reserve = async (p: ReturnType<typeof valeurs> & { anyway?: boolean }) => (await app.call('bookings.save', p)).saved!;
const jour = () => app.call('bookings.list', { from: '2027-01-12T00:00', to: '2027-01-13T00:00' });

describe('D-806, fiches', () => {
  it('ajoute, change, retire et remet ; une salle n’a qu’un exemplaire', async () => {
    const a = await app.call('bookings.addThing', { name: ' Salle A ', kind: 'room', place: '', count: 8, notes: '' });
    expect(a).toMatchObject({ name: 'Salle A', count: 1, retired: false, upcoming: 0, rev: 1 });
    const v = await app.call('bookings.updateThing', { id: a.id, rev: 1, name: 'Véhicule', kind: 'equipment', place: 'Parking', count: 3, notes: 'Clé à l’accueil' });
    expect(v).toMatchObject({ kind: 'equipment', count: 3, rev: 2 });
    await expect(app.call('bookings.updateThing', { id: a.id, rev: 1, name: 'X', kind: 'room', place: '', count: 1, notes: '' })).rejects.toMatchObject({ code: 'CONFLICT' });
    await app.call('bookings.retireThing', { id: a.id, retired: true });
    expect((await app.call('bookings.things', {})).things).toEqual([]);
    expect((await app.call('bookings.things', { includeRetired: true })).things).toHaveLength(1);
    await expect(app.call('bookings.save', valeurs(a.id))).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('bookings.retireThing', { id: a.id, retired: false });
    expect((await app.call('bookings.things', {})).things[0]!.name).toBe('Véhicule');
    expect((await app.call('history.list', { entityId: a.id })).map((e) => e.action)).toEqual(['shared_thing.restored', 'shared_thing.retired', 'shared_thing.updated', 'shared_thing.created']);
  });
});

describe('D-807, réservations', () => {
  it('une salle déjà prise n’est réservée qu’après un second accord, et le conflit se voit des deux côtés', async () => {
    const { id } = await salle();
    await reserve({ ...valeurs(id), label: 'Atelier' });
    const refus = await app.call('bookings.save', valeurs(id, '09:30', '11:00'));
    expect(refus).toMatchObject({ saved: null, free: 0, clashes: [{ label: 'Atelier' }] });
    expect(await jour()).toHaveLength(1);
    expect((await reserve(valeurs(id, '10:00', '11:00'))).clash).toBe(false);
    expect((await reserve({ ...valeurs(id, '09:30', '10:00'), anyway: true })).clash).toBe(true);
    expect((await jour()).map((b) => b.clash)).toEqual([true, true, false]);
  });
  it('compte les exemplaires, et dit ce qui reste libre', async () => {
    const t = await app.call('bookings.addThing', { name: 'Tablette', kind: 'equipment', place: '', count: 5, notes: '' });
    const une = await reserve({ ...valeurs(t.id), quantity: 3 });
    const span = { startAt: '2027-01-12T09:30', endAt: '2027-01-12T12:00' };
    expect(await app.call('bookings.free', span)).toEqual([{ thingId: t.id, free: 2 }]);
    expect(await app.call('bookings.free', { ...span, except: une.id })).toEqual([{ thingId: t.id, free: 5 }]);
    expect((await app.call('bookings.save', { ...valeurs(t.id), quantity: 3 })).saved).toBeNull();
    await expect(app.call('bookings.save', { ...valeurs(t.id), quantity: 6, anyway: true })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
  it('se change et s’annule ; un écran en retard est refusé', async () => {
    const { id } = await salle();
    const b = await reserve({ ...valeurs(id), projectId: projet });
    const c = (await app.call('bookings.save', { ...valeurs(id, '14:00', '15:00'), projectId: projet, id: b.id, rev: b.rev })).saved!;
    expect(c).toMatchObject({ id: b.id, rev: 2, startAt: '2027-01-12T14:00' });
    await expect(app.call('bookings.save', { ...valeurs(id), id: b.id, rev: 1 })).rejects.toMatchObject({ code: 'CONFLICT' });
    await app.call('bookings.cancel', { id: b.id });
    expect(await jour()).toEqual([]);
    expect((await app.call('history.list', { projectId: projet })).filter((e) => e.entityKind === 'booking').map((e) => e.action)).toEqual(['booking.cancelled', 'booking.updated', 'booking.created']);
  });
  it('« Annuler » remet la réservation, même si la fiche est retirée ou son élément à la corbeille', async () => {
    const { id } = await salle();
    const action = await app.call('items.create', { projectId: projet, typeKey: 'action', title: 'Atelier' });
    const b = await reserve({ ...valeurs(id), projectId: projet, itemId: action.id });
    await app.call('items.delete', { id: action.id, rev: action.rev });
    // L'élément à la corbeille garde son lien quand la réservation change.
    const c = (await app.call('bookings.save', { ...valeurs(id), id: b.id, rev: b.rev, projectId: projet, itemId: b.itemId, label: 'Revu' })).saved!;
    expect(c).toMatchObject({ item: null, itemId: action.id });
    await app.call('bookings.cancel', { id: b.id });
    await app.call('bookings.retireThing', { id, retired: true });
    expect((await app.call('bookings.save', { ...valeurs(id), projectId: projet, itemId: c.itemId, label: 'Revu', restoring: true })).saved).toMatchObject({ label: 'Revu', itemId: action.id });
    // Sans début : tout, passé compris (fiche d'un élément, réservations passées du projet).
    expect(await app.call('bookings.list', { projectId: projet, itemId: action.id })).toHaveLength(1);
    expect(await app.call('bookings.list', {})).toHaveLength(1);
  });
  it('refuse des moments impossibles, un élément sans projet ou d’un autre projet', async () => {
    const { id } = await salle();
    await expect(app.call('bookings.save', valeurs(id, '10:00', '09:00'))).rejects.toMatchObject({ code: 'VALIDATION' });
    const action = await app.call('items.create', { projectId: projet, typeKey: 'action', title: 'Atelier' });
    await expect(app.call('bookings.save', { ...valeurs(id), itemId: action.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    const autre = (await app.call('projects.create', { name: 'Autre', code: 'AUT', methodKey: 'builtin.simple' })).id;
    await expect(app.call('bookings.save', { ...valeurs(id), projectId: autre, itemId: action.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await reserve({ ...valeurs(id), projectId: projet, itemId: action.id })).item).toMatchObject({ id: action.id, title: 'Atelier' });
    expect(await app.call('bookings.list', { from: '2027-01-01T00:00', itemId: action.id })).toHaveLength(1);
  });
});

const rev = async () => (await app.call('projects.get', { id: projet })).project.rev;

describe('D-807, projet supprimé, clôturé, effacé', () => {
  it('à la corbeille, un projet garde ses salles ; sa réservation s’annule, sans se changer', async () => {
    const { id } = await salle();
    await reserve({ ...valeurs(id), projectId: projet });
    const supprime = await app.call('projects.delete', { id: projet, rev: await rev() });
    const [b] = await jour();
    expect(b).toMatchObject({ may: 'cancel', project: { name: 'Déménagement' } });
    expect((await app.call('bookings.save', valeurs(id))).saved).toBeNull();
    await expect(app.call('bookings.save', { ...valeurs(id), id: b!.id, rev: b!.rev })).rejects.toThrow();
    await app.call('projects.restore', { id: projet, rev: supprime.rev });
    expect((await jour())[0]!.may).toBe('change');
    await app.call('projects.delete', { id: projet, rev: await rev() });
    await app.call('bookings.cancel', { id: b!.id });
    expect(await jour()).toEqual([]);
  });
  it('clôturé, sa réservation compte encore et ne se change plus', async () => {
    const { id } = await salle();
    const b = await reserve({ ...valeurs(id), projectId: projet });
    await app.call('projects.close', { id: projet, rev: await rev(), kind: 'approved', comment: 'Terminé' });
    expect((await app.call('bookings.save', valeurs(id))).saved).toBeNull();
    await expect(app.call('bookings.save', { ...valeurs(id), id: b.id, rev: b.rev })).rejects.toThrow();
    await app.call('bookings.cancel', { id: b.id });
    expect(await jour()).toEqual([]);
  });
  it('un projet prêté se change encore : le geste demande l’accord', async () => {
    const { id } = await salle();
    const b = await reserve({ ...valeurs(id), projectId: projet });
    await app.call('documents.setFolder', { folderPath: mkdtempSync(join(env.root, 'partage-')) });
    await app.call('projectfile.createSigner', {});
    await app.call('projectfile.give', { projectId: projet, plain: true });
    expect((await jour())[0]!.may).toBe('change');
    await expect(app.call('bookings.cancel', { id: b.id })).rejects.toMatchObject({ code: 'FORBIDDEN', details: { reason: 'lent_confirmation_required' } });
    expect(await jour()).toHaveLength(1);
  });
  it('effacer l’élément garde la salle ; effacer le projet la rend', async () => {
    const { id } = await salle();
    const action = await app.call('items.create', { projectId: projet, typeKey: 'action', title: 'Atelier' });
    await reserve({ ...valeurs(id), projectId: projet, itemId: action.id });
    await app.call('items.delete', { id: action.id, rev: action.rev });
    expect((await jour())[0]!.item).toBeNull();
    await app.call('trash.purge', { projectId: projet, targets: [{ kind: 'item', id: action.id }] });
    expect(await jour()).toHaveLength(1);
    expect((await app.call('projects.get', { id: projet })).moduleData.bookings).toBe(true);
    await app.call('projects.delete', { id: projet, rev: await rev() });
    await app.call('trash.purgeProject', { projectId: projet, confirmName: 'Déménagement' });
    expect(app.requireSession().db.get<{ n: number }>('SELECT count(*) AS n FROM bookings_slots')!.n).toBe(0);
    expect((await app.call('bookings.things', {})).things).toHaveLength(1);
  });
});
