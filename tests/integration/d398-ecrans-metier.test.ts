/**
 * D-398 (audit du 16/12/2026, lot D « écrans métier ») — par l'API réelle du produit :
 * - UX-N14 : la recherche trouve un marché par son numéro (« 2026-DSI-014 », « DSI-014 ») ;
 * - FUN-N20 : une décision inscrite avant la séance, enregistrée « prise en séance » depuis l'ordre du jour (date, transition ordinaire,
 *   lien `decided_in`), porte la réunion dans le registre du projet et de l'espace, et le brouillon du compte rendu la reprend dans
 *   « Décisions et actions validées » ;
 * - FUN-N23 : la liste des projets compte le même travail que l'avancement du tableau de bord et du portefeuille.
 * Valeurs attendues écrites à la main.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
});
afterEach(() => env.cleanup());

describe('UX-N14 — un marché se retrouve par son numéro', () => {
  it('numéro entier et partie du numéro', async () => {
    const p = await app.call('projects.create', { name: 'Achats', methodKey: 'builtin.phases' });
    await app.call('items.create', { projectId: p.id, typeKey: 'marche', title: 'Maintenance des copieurs', fields: { numero: '2026-DSI-014' } });
    const found = async (query: string) => (await app.call('search.run', { query })).hits.map((h) => `${h.kind}:${h.title}`);
    expect(await found('2026-DSI-014')).toContain('card:Maintenance des copieurs');
    expect(await found('DSI-014')).toContain('card:Maintenance des copieurs');
    expect(await found('dsi 014')).toContain('card:Maintenance des copieurs');
  });
});

describe('FUN-N20 — décision inscrite, prise en séance', () => {
  it('registre du projet et de l’espace : la réunion est dite ; compte rendu : ligne dans « Décisions et actions validées »', async () => {
    const p = await app.call('projects.create', { name: 'Hébergement', methodKey: 'builtin.simple' });
    let d = await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Choisir l’hébergeur', fields: { decideur: 'Claire Martin' } });
    const r = await app.call('items.create', { projectId: p.id, typeKey: 'reunion', title: 'Comité de pilotage', fields: { date_reunion: '2027-01-14' } });
    await app.call('meetings.addAgendaPoint', { meetingId: r.id, itemId: d.id });
    // Gestes de « Enregistrer la décision prise en séance » (DecideInSession.tsx), dans le même ordre : date, transition, lien.
    d = await app.call('items.update', { id: d.id, rev: d.rev, fields: { date_decision: '2027-01-14' } });
    const options = await app.call('items.availableTransitions', { id: d.id });
    expect(options.find((o) => o.to === 'prise')).toMatchObject({ allowed: true, commentRequired: false });
    d = await app.call('items.transition', { id: d.id, rev: d.rev, to: 'prise' });
    await app.call('links.create', { projectId: p.id, fromId: d.id, toId: r.id, kind: 'decided_in' });

    for (const reg of [await app.call('decisions.register', { projectId: p.id }), await app.call('decisions.register', {})]) {
      const row = reg.entries.find((e) => e.ref === d.ref)!;
      expect(row).toMatchObject({ outcome: 'taken', outcomeLabel: 'Prise', date: '2027-01-14', meetings: [{ ref: r.ref, title: 'Comité de pilotage' }] });
    }

    const draft = await app.call('meetings.generateMinutes', { meetingId: r.id });
    const validated = draft.sections.find((s) => s.kind === 'validated')!;
    expect(validated.title).toBe('Décisions et actions validées');
    expect(validated.body).toContain(`- ${d.ref} [Décision] Choisir l’hébergeur`);
    expect(validated.body).toContain('— prise en séance (Prise)');
  });

  it('une décision née d’une proposition acceptée n’est pas répétée', async () => {
    const p = await app.call('projects.create', { name: 'Hébergement', methodKey: 'builtin.simple' });
    const r = await app.call('items.create', { projectId: p.id, typeKey: 'reunion', title: 'Comité', fields: { date_reunion: '2027-01-14' } });
    const prop = await app.call('meetings.createProposal', { meetingId: r.id, targetTypeKey: 'decision', title: 'Retenir l’offre B' });
    await app.call('meetings.acceptProposal', { id: prop.proposal.id });
    const draft = await app.call('meetings.generateMinutes', { meetingId: r.id });
    const body = draft.sections.find((s) => s.kind === 'validated')!.body;
    expect(body.match(/Retenir l’offre B/g)).toHaveLength(1);
    expect(body).not.toContain('prise en séance');
  });
});

describe('FUN-N23 — même compte du travail partout', () => {
  it('liste des projets, tableau de bord et portefeuille : parties prenantes et décisions hors de l’avancement', async () => {
    const p = await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' });
    const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Cadrer' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Réaliser' });
    await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: 'Choisir' });
    await app.call('items.create', { projectId: p.id, typeKey: 'partie_prenante', title: 'Direction des finances' });
    await app.call('items.transition', { id: a.id, rev: a.rev, to: 'terminee' });
    const card = (await app.call('projects.list', {})).find((x) => x.id === p.id)!;
    expect(card.counts.total).toBe(4);
    expect(card.work).toEqual({ open: 1, done: 1, cancelled: 0 });
    const row = (await app.call('portfolio.overview', { today: '2026-12-17' })).rows.find((x) => x.projectId === p.id)!;
    expect(row.progress).toMatchObject({ applicable: true, value: { done: 1, counted: 2 } });
  });
});
