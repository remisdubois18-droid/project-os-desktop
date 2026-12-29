import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ChangeNotice } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet test', code: 'PT', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

describe('actions dans plusieurs vues (UC-16)', () => {
  it('une modification produit un seul objet, même identifiant, nouvelle révision, historique', async () => {
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Rédiger', fields: { responsable: 'Alex' } });
    const u = await app.call('items.update', { id: a.id, rev: a.rev, title: 'Rédiger la note', fields: { echeance: '2026-11-02' } });
    expect(u.id).toBe(a.id);
    expect(u.rev).toBe(2);
    const t = await app.call('items.transition', { id: a.id, rev: u.rev, to: 'en_cours' });
    expect(t.state).toBe('en_cours');
    const all = await app.call('items.list', { projectId });
    expect(all).toHaveLength(1);
    const hist = await app.call('history.list', { entityId: a.id });
    expect(hist.map((h) => h.action)).toEqual(['transitioned', 'updated', 'created']);
    expect(hist[1]!.changes).toEqual([
      { field: 'title', before: 'Rédiger', after: 'Rédiger la note' },
      { field: 'fields.echeance', before: null, after: '2026-11-02' },
    ]);
  });

  it('refuse une révision obsolète (modification concurrente)', async () => {
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'X' });
    await app.call('items.update', { id: a.id, rev: 1, title: 'Y' });
    await expect(app.call('items.update', { id: a.id, rev: 1, title: 'Z' })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await app.call('items.get', { id: a.id })).title).toBe('Y');
  });

  it('valide les champs selon la méthode et n’écrit rien en cas d’erreur', async () => {
    await expect(
      app.call('items.create', { projectId, typeKey: 'action', title: 'X', fields: { echeance: '2026-02-30' } }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(
      app.call('items.create', { projectId, typeKey: 'action', title: 'X', fields: { priorite: 'urgentissime' } }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('items.create', { projectId, typeKey: 'action', title: 'X', fields: { inconnu: 'v' } })).rejects.toMatchObject({
      code: 'VALIDATION',
    });
    await expect(app.call('items.create', { projectId, typeKey: 'inexistant', title: 'X' })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Réunion : date obligatoire.
    await expect(app.call('items.create', { projectId, typeKey: 'reunion', title: 'Copil' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('items.list', { projectId })).toHaveLength(0);
  });

  it('attribue des références lisibles par type et stables', async () => {
    const a1 = await app.call('items.create', { projectId, typeKey: 'action', title: 'a1' });
    const d1 = await app.call('items.create', { projectId, typeKey: 'decision', title: 'd1' });
    const a2 = await app.call('items.create', { projectId, typeKey: 'action', title: 'a2' });
    await app.call('items.delete', { id: a2.id, rev: a2.rev });
    const a3 = await app.call('items.create', { projectId, typeKey: 'action', title: 'a3' });
    expect([a1.ref, d1.ref, a2.ref, a3.ref]).toEqual(['A-1', 'D-1', 'A-2', 'A-3']);
    const visible = await app.call('items.list', { projectId });
    expect(visible.map((i) => i.ref).sort()).toEqual(['A-1', 'A-3', 'D-1']);
    const withDeleted = await app.call('items.list', { projectId, includeDeleted: true });
    expect(withDeleted).toHaveLength(4);
  });

  it('notifie les vues après validation de chaque écriture', async () => {
    const notices: ChangeNotice[][] = [];
    app.onChange((n) => notices.push(n));
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'N' });
    await app.call('items.transition', { id: a.id, rev: a.rev, to: 'terminee' });
    expect(notices).toEqual([
      [{ entityKind: 'item', entityId: a.id, projectId, action: 'created' }],
      [{ entityKind: 'item', entityId: a.id, projectId, action: 'transitioned' }],
    ]);
    // Une erreur ne notifie rien.
    await expect(app.call('items.transition', { id: a.id, rev: 1, to: 'a_faire' })).rejects.toBeTruthy();
    expect(notices).toHaveLength(2);
  });
});

describe('workflow configurable (UC-10)', () => {
  it('les statuts possibles de plusieurs éléments en une lecture : les mêmes qu’un par un, un élément introuvable est absent', async () => {
    const d = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Choisir' });
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Faire' });
    const alone = await Promise.all([d.id, a.id].map(async (id) => ({ id, options: await app.call('items.availableTransitions', { id }) })));
    expect(await app.call('items.listTransitions', { ids: [d.id, 'ailleurs', a.id, d.id] })).toEqual(alone);
  });

  it('bloque une transition dont les conditions échouent et explique pourquoi', async () => {
    const d = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Choisir l’hébergeur' });
    const options = await app.call('items.availableTransitions', { id: d.id });
    const prise = options.find((o) => o.to === 'prise')!;
    expect(prise.allowed).toBe(false);
    expect(prise.reasons).toEqual([
      'Le champ « Décideur » doit être renseigné.',
      'Le champ « Date de décision » doit être renseigné.',
    ]);
    await expect(app.call('items.transition', { id: d.id, rev: d.rev, to: 'prise' })).rejects.toMatchObject({
      code: 'TRANSITION_BLOCKED',
      details: { reasons: prise.reasons },
    });
    const filled = await app.call('items.update', { id: d.id, rev: d.rev, fields: { decideur: 'Comité', date_decision: '2026-10-01' } });
    const done = await app.call('items.transition', { id: d.id, rev: filled.rev, to: 'prise' });
    expect(done.state).toBe('prise');
  });

  it('exige un commentaire lorsque la transition le demande et le trace', async () => {
    const d = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Option B' });
    await expect(app.call('items.transition', { id: d.id, rev: d.rev, to: 'abandonnee' })).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED' });
    const r = await app.call('items.transition', { id: d.id, rev: d.rev, to: 'abandonnee', comment: 'Hors budget' });
    expect(r.state).toBe('abandonnee');
    const [ev] = await app.call('history.list', { entityId: d.id, limit: 1 });
    expect(ev!.data).toMatchObject({ comment: 'Hors budget' });
  });

  it('refuse une transition non prévue', async () => {
    const d = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Z' });
    const ab = await app.call('items.transition', { id: d.id, rev: d.rev, to: 'abandonnee', comment: 'x' });
    await expect(app.call('items.transition', { id: d.id, rev: ab.rev, to: 'prise' })).rejects.toMatchObject({ code: 'TRANSITION_BLOCKED' });
  });
});

describe('historique (UC-37, socle)', () => {
  it('est en ajout seul au niveau de la base', async () => {
    await app.call('items.create', { projectId, typeKey: 'action', title: 'h' });
    const db = app.requireSession().db;
    expect(() => db.run(`UPDATE events SET action = 'falsifie'`)).toThrow(/IMMUTABLE/);
    expect(() => db.run('DELETE FROM events')).toThrow(/IMMUTABLE/);
  });
});

describe('propositions et validation humaine (D-08, socle UC-33/35)', () => {
  it('une proposition n’entre au registre qu’après acceptation, avec provenance et lien vers la source', async () => {
    const meeting = await app.call('items.create', { projectId, typeKey: 'reunion', title: 'Point hebdo', fields: { date_reunion: '2026-10-05' } });
    const p = await app.call('proposals.create', {
      projectId,
      sourceKind: 'meeting',
      sourceId: meeting.id,
      sourceExcerpt: 'Alex prépare le devis pour le 12.',
      targetTypeKey: 'action',
      payload: { title: 'Préparer le devis', fields: { responsable: 'Alex' } },
    });
    expect(await app.call('items.list', { projectId, typeKeys: ['action'] })).toHaveLength(0);
    const { item, proposal } = await app.call('proposals.accept', { id: p.id, overrides: { fields: { echeance: '2026-10-12' } } });
    expect(proposal.status).toBe('accepted');
    expect(proposal.resultItemId).toBe(item.id);
    expect(item.origin).toMatchObject({ kind: 'proposal', proposalId: p.id, sourceId: meeting.id, validatedBy: 'Testeur', modified: true });
    const links = await app.call('links.list', { projectId, itemId: item.id });
    expect(links).toMatchObject([{ fromId: item.id, toId: meeting.id, kind: 'produced_by' }]);
    await expect(app.call('proposals.accept', { id: p.id })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('refuse de traiter une proposition dans un projet clôturé', async () => {
    const p = await app.call('proposals.create', { projectId, sourceKind: 'import', targetTypeKey: 'action', payload: { title: 'Importée' } });
    app.requireSession().db.run(`UPDATE projects SET status = 'closed' WHERE id = ?`, projectId);
    await expect(app.call('proposals.reject', { id: p.id, note: 'x' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('proposals.accept', { id: p.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await app.call('proposals.list', { projectId }))[0]!.status).toBe('pending');
  });

  it('une proposition rejetée ne crée rien', async () => {
    const p = await app.call('proposals.create', { projectId, sourceKind: 'ai', targetTypeKey: 'decision', payload: { title: 'Tout arrêter' } });
    const r = await app.call('proposals.reject', { id: p.id, note: 'Hors sujet' });
    expect(r).toMatchObject({ status: 'rejected', decisionNote: 'Hors sujet', decidedBy: 'Testeur' });
    expect(await app.call('items.list', { projectId })).toHaveLength(0);
  });
});

describe('corrélation des événements d’une opération d’ensemble (demande H-4)', () => {
  it('mise à jour et transition acceptent un correlationId côté service ; l’API publique le refuse', async () => {
    const a = await app.call('items.create', { projectId, typeKey: 'action', title: 'Importée' });
    const items = app.requireSession().items;
    const u = items.update({ id: a.id, rev: a.rev, title: 'Importée et complétée', correlationId: 'lot-1' });
    items.transition({ id: a.id, rev: u.rev, to: 'en_cours', correlationId: 'lot-1' });
    const hist = await app.call('history.list', { entityId: a.id });
    expect(hist.map((h) => [h.action, h.correlationId])).toEqual([
      ['transitioned', 'lot-1'],
      ['updated', 'lot-1'],
      ['created', null],
    ]);
    // Sans l'option, rien ne change ; et l'API n'expose pas ce paramètre.
    const t = await app.call('items.update', { id: a.id, rev: 3, title: 'Titre final' });
    expect((await app.call('history.list', { entityId: a.id }))[0]!.correlationId).toBeNull();
    await expect(app.call('items.update', { id: a.id, rev: t.rev, title: 'X', correlationId: 'lot-2' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    // Suppression logique corrélée (annulation d'un lot) ; l'API publique n'expose pas l'option.
    await expect(app.call('items.delete', { id: a.id, rev: t.rev, correlationId: 'lot-1' } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    items.delete({ id: a.id, rev: t.rev, correlationId: 'lot-1' });
    const last = (await app.call('history.list', { entityId: a.id }))[0]!;
    expect([last.action, last.correlationId]).toEqual(['deleted', 'lot-1']);
  });
});
