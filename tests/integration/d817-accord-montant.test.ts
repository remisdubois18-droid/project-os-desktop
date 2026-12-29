/** D-817 — un montant changé après l'accord est signalé, et l'accord se redonne ; méthode fournie « par phases ». */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import { passerCommande } from '../helpers/achats';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Achats' });
  projectId = (await app.call('projects.create', { name: 'Écrans', methodKey: 'builtin.phases', methodVersion: '1.16.0' })).id;
});
afterEach(() => env.cleanup());

const any = (m: string, q: unknown) => app.call(m as never, q as never) as Promise<unknown>;
const create = (typeKey: string, fields: FieldValues): Promise<Item> => app.call('items.create', { projectId, typeKey, title: 'Écrans', fields });
const write = async (id: string, fields: FieldValues) => app.call('items.update', { id, rev: (await app.call('items.get', { id })).rev, fields });
const go = async (id: string, to: string, extra: object = {}) => app.call('items.transition', { id, rev: (await app.call('items.get', { id })).rev, to, ...extra });
const summary = () => app.call('procurement.summary', { projectId });
const order = async () => (await summary()).orders[0]!.agreementChange;
const invoice = async () => (await summary()).invoices[0]!.agreementChange;
const alerts = async () => (await summary()).alerts.filter((a) => a.kind === 'agreement_changed');
const confirm = async (itemId: string, amount: number | null) => app.call('procurement.confirmAmount', { itemId, rev: (await app.call('items.get', { id: itemId })).rev, amount });

describe('D-817, commande', () => {
  it('changée après l’accord : signalée, puis plus rien une fois l’accord redonné ; un nouveau changement la signale encore', async () => {
    const { id } = await create('commande', { montant: 1500 });
    await write(id, { montant: 1600 });
    await passerCommande(any, id);
    expect(await order()).toBeNull();
    await expect(confirm(id, 1600)).rejects.toMatchObject({ code: 'VALIDATION' });
    await write(id, { montant: 1800 });
    await write(id, { montant: 1900 });
    expect(await order()).toMatchObject({ agreed: 1600, now: 1900 });
    expect((await alerts())[0]!.message).toMatch(/1.600.* accordé, 1.900.* maintenant/);
    // Le montant que la personne a sous les yeux n'est plus celui de la fiche.
    await expect(confirm(id, 1800)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await confirm(id, 1900)).reserve).toBeNull();
    expect(await order()).toBeNull();
    expect(await alerts()).toEqual([]);
    await write(id, { montant: 1000 });
    expect(await order()).toMatchObject({ agreed: 1900, now: 1000 });
    // Revenue au montant accordé : rien à redemander.
    await write(id, { montant: 1900 });
    expect(await order()).toBeNull();
  });

  it('renvoyée en préparation ou close : aucun accord n’est comparé', async () => {
    const { id } = await create('commande', { montant: 100 });
    await go(id, 'accord_demande');
    await go(id, 'accordee');
    await write(id, { montant: 200 });
    expect(await order()).not.toBeNull();
    await go(id, 'en_preparation', { comment: 'À revoir' });
    expect(await order()).toBeNull();
    await passerCommande(any, id);
    expect(await order()).toBeNull();
    await write(id, { montant: 300 });
    await go(id, 'close');
    expect(await order()).toBeNull();
  });
});

describe('D-817, facture', () => {
  it('compare ce qui est dû : acompte et pénalités comptent, un autre champ non', async () => {
    const { id } = await create('facture', { montant: 1000 });
    await go(id, 'bon_a_payer');
    await write(id, { retenue_garantie: 50 });
    expect(await invoice()).toBeNull();
    await write(id, { penalites: 100 });
    expect(await invoice()).toMatchObject({ agreed: 1000, now: 900 });
    await confirm(id, 900);
    expect(await invoice()).toBeNull();
    // « Annuler » le bon à payer retire aussi l'accord.
    await go(id, 'en_cours', { comment: 'Reprise' });
    await write(id, { montant: 5000 });
    expect(await invoice()).toBeNull();
  });

  it('une contestation annulée ne vaut pas un nouvel accord ; un montant effacé ne s’accorde pas', async () => {
    const { id } = await create('facture', { montant: 1000 });
    await go(id, 'bon_a_payer');
    await write(id, { montant: 5000 });
    await go(id, 'contestee', { comment: 'Montant faux' });
    await app.call('items.undoTransition', { id, rev: (await app.call('items.get', { id })).rev });
    expect((await app.call('items.get', { id })).state).toBe('bon_a_payer');
    expect(await invoice()).toMatchObject({ agreed: 1000, now: 5000 });
    await write(id, { montant: null });
    await expect(confirm(id, null)).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
