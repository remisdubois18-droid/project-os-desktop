/**
 * Registre unique des décisions (audit du 2026-12-11, FUN-07, US-032 ; D-317) sur l'API réelle : `decisions.register` réunit les
 * décisions-éléments (avec la réunion où elles ont été prises), les décisions de jalon et les visas de documents, pour un projet et
 * pour tout l'espace ; projets supprimés exclus ; lecture seule (aucun événement, aucune écriture).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { decisionCounts } from '../../src/core/decisions';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const rev = async (app: BackendApp, id: string) => (await app.call('projects.get', { id })).project.rev;
const count = (app: BackendApp, sql: string) => app.requireSession().db.get<{ n: number }>(sql)!.n;

async function base() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const alpha = await app.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: 'builtin.phases' });
  const beta = await app.call('projects.create', { name: 'Beta', code: 'BET', methodKey: 'builtin.phases' });
  return { app, alpha, beta };
}

describe('registre unique des décisions (FUN-07)', () => {
  it('réunit décisions, jalons et visas d’un projet, avec la réunion et le pourquoi, triés (non datées d’abord, puis les plus récentes)', async () => {
    const { app, alpha, beta } = await base();
    // Une décision à instruire, sans date.
    await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Choisir l’hébergeur' });
    // Une décision prise, datée, motivée, prise en comité.
    let taken = await app.call('items.create', {
      projectId: alpha.id,
      typeKey: 'decision',
      title: 'Retenir la solution B',
      fields: { decideur: 'Claire Martin', date_decision: '2026-11-20', description: 'Moins chère et déjà connue des équipes' },
    });
    taken = await app.call('items.transition', { id: taken.id, rev: taken.rev, to: 'prise' });
    const copil = await app.call('items.create', { projectId: alpha.id, typeKey: 'reunion', title: 'Comité de pilotage n° 3', fields: { date_reunion: '2026-11-20' } });
    await app.call('links.create', { projectId: alpha.id, fromId: taken.id, toId: copil.id, kind: 'decided_in' });
    // Un jalon prononcé par exception, avec son motif.
    await app.call('phases.decide', { projectId: alpha.id, rev: await rev(app, alpha.id), phaseKey: 'cadrage', kind: 'derogation', comment: 'Urgence réglementaire' });
    // Un visa reçu « avec réserves » sur un document.
    const doc = await app.call('documents.importFile', { projectId: alpha.id, typeKey: 'document', sourcePath: writeDocx(join(env.root, 'Cahier.docx')), title: 'Cahier des charges' });
    const opened = await app.call('docReview.open', { documentId: doc.item.id, versionId: doc.versions[0]!.id, version: 1, reviewers: [{ accountId: null, name: 'Lucie Bernard' }] });
    await app.call('docReview.inscribeVisa', { reviewerId: opened.circuits[0]!.reviewers[0]!.id, verdict: 'favorable_with_reserves', reason: 'Dater l’annexe', source: 'courriel de la relectrice' });
    // Une décision dans un autre projet : hors du registre d'Alpha.
    await app.call('items.create', { projectId: beta.id, typeKey: 'decision', title: 'Décision de Beta' });

    const events = count(app, 'SELECT COUNT(*) AS n FROM events');
    const reg = await app.call('decisions.register', { projectId: alpha.id });
    expect(count(app, 'SELECT COUNT(*) AS n FROM events')).toBe(events); // lecture seule

    expect(reg.projectId).toBe(alpha.id);
    expect(reg.projects).toEqual([{ id: alpha.id, name: 'Alpha', code: 'ALP' }]);
    const rows = reg.entries.map((e) => [e.source, e.title, e.outcome, e.outcomeLabel]);
    // Non datée d'abord ; puis le visa et le jalon (aujourd'hui : le plus récent enregistré d'abord), la décision du 20 novembre.
    expect(rows[0]).toEqual(['item', 'Choisir l’hébergeur', 'pending', 'À instruire']);
    expect(rows.slice(1)).toEqual([
      ['visa', 'Visa de « Cahier des charges » (version 1)', 'reserves', 'Favorable avec réserves'],
      ['milestone', expect.stringContaining('Jalon « Cadrage »'), 'exception', 'Passage par exception justifiée'],
      ['item', 'Retenir la solution B', 'taken', 'Prise'],
    ]);
    const decision = reg.entries.find((e) => e.key === `item:${taken.id}`)!;
    expect(decision).toMatchObject({
      date: '2026-11-20',
      ref: taken.ref,
      decidedBy: 'Claire Martin',
      reason: 'Moins chère et déjà connue des équipes',
      projectIds: [alpha.id],
      meetings: [{ id: copil.id, ref: copil.ref, title: 'Comité de pilotage n° 3' }],
      target: { kind: 'item', itemId: taken.id },
    });
    const milestone = reg.entries.find((e) => e.source === 'milestone')!;
    expect(milestone).toMatchObject({ sourceLabel: 'Jalon', reason: 'Urgence réglementaire', target: { kind: 'tab', tab: 'phases' } });
    expect(milestone.decidedBy).toBeTruthy();
    const visa = reg.entries.find((e) => e.source === 'visa')!;
    expect(visa.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(visa).toMatchObject({ decidedBy: 'Lucie Bernard', reserves: 'Dater l’annexe', reason: null, ref: doc.item.ref, target: { kind: 'item', itemId: doc.item.id } });
  });

  it('jour d’une décision : sa date, sinon (prise) le jour de la réunion liée ; jamais une échéance', async () => {
    const { app, alpha } = await base();
    let d = await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Prise en comité sans date', fields: { decideur: 'Lou', date_decision: '2026-10-01' } });
    d = await app.call('items.transition', { id: d.id, rev: d.rev, to: 'prise' });
    d = await app.call('items.update', { id: d.id, rev: d.rev, fields: { date_decision: null } });
    const r = await app.call('items.create', { projectId: alpha.id, typeKey: 'reunion', title: 'COPIL', fields: { date_reunion: '2026-10-03' } });
    let reg = await app.call('decisions.register', { projectId: alpha.id });
    expect(reg.entries[0]).toMatchObject({ title: 'Prise en comité sans date', date: null, outcome: 'taken' });
    await app.call('links.create', { projectId: alpha.id, fromId: d.id, toId: r.id, kind: 'decided_in' });
    reg = await app.call('decisions.register', { projectId: alpha.id });
    expect(reg.entries[0]).toMatchObject({ title: 'Prise en comité sans date', date: '2026-10-03' });
  });

  it('tout l’espace : les projets vivants seulement ; un projet supprimé sort du registre de l’espace et rend un registre vide', async () => {
    const { app, alpha, beta } = await base();
    await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'A1' });
    await app.call('items.create', { projectId: beta.id, typeKey: 'decision', title: 'B1' });
    let all = await app.call('decisions.register', {});
    expect(all.projectId).toBeNull();
    expect(all.projects.map((p) => p.name).sort()).toEqual(['Alpha', 'Beta']);
    expect(all.entries.map((e) => e.title).sort()).toEqual(['A1', 'B1']);
    expect(all.entries.find((e) => e.title === 'B1')!.projectIds).toEqual([beta.id]);

    await app.call('projects.delete', { id: beta.id, rev: await rev(app, beta.id) });
    all = await app.call('decisions.register', {});
    expect(all.projects.map((p) => p.name)).toEqual(['Alpha']);
    expect(all.entries.map((e) => e.title)).toEqual(['A1']);
    expect((await app.call('decisions.register', { projectId: beta.id })).entries).toEqual([]);
    // Projet inconnu : refus net.
    await expect(app.call('decisions.register', { projectId: 'inconnu' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('décision supprimée, visa attendu et circuit retiré : absents du registre', async () => {
    const { app, alpha } = await base();
    const gone = await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Supprimée' });
    await app.call('items.delete', { id: gone.id, rev: gone.rev });
    const doc = await app.call('documents.importFile', { projectId: alpha.id, typeKey: 'document', sourcePath: writeDocx(join(env.root, 'Plan.docx')), title: 'Plan' });
    const c = await app.call('docReview.open', { documentId: doc.item.id, versionId: doc.versions[0]!.id, version: 1, reviewers: [{ accountId: null, name: 'Paul' }, { accountId: null, name: 'Inès' }] });
    await app.call('docReview.inscribeVisa', { reviewerId: c.circuits[0]!.reviewers[0]!.id, verdict: 'unfavorable', reason: 'Incomplet', source: 'réunion' });
    let reg = await app.call('decisions.register', { projectId: alpha.id });
    expect(reg.entries.map((e) => [e.title, e.decidedBy, e.outcome])).toEqual([['Visa de « Plan » (version 1)', 'Paul', 'refused']]);
    await app.call('docReview.withdraw', { circuitId: c.circuits[0]!.id });
    reg = await app.call('decisions.register', { projectId: alpha.id });
    expect(reg.entries).toEqual([]);
  });

  it('le module ne lit aucune table et n’écrit rien : il réunit les crochets `readDecisions` des modules', () => {
    const dir = join(__dirname, '../../src/backend/modules/decisions');
    const code = readdirSync(dir)
      .filter((f) => f.endsWith('.ts'))
      .map((f) => readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''))
      .join('\n');
    expect(code).not.toMatch(/\b(SELECT|INSERT|UPDATE|DELETE)\b/);
    expect(code).not.toMatch(/\.db\b/);
    // Aucun import d'un autre module backend (seuls le noyau, la session et le contrat des modules).
    expect(code).not.toMatch(/from '\.\.\/(?!types'|\.\.\/)/);
    expect(code).toContain('readDecisions');
  });

  it('projet clôturé puis archivé : ses décisions restent, avec son statut, mais ne pressent plus', async () => {
    const { app, alpha, beta } = await base();
    for (const p of [alpha, beta]) await app.call('items.create', { projectId: p.id, typeKey: 'decision', title: `Décider ${p.name}`, fields: { date_limite: '2020-01-10' } });
    const counts = async () => decisionCounts((await app.call('decisions.register', {})).entries, '2026-12-24');
    expect(await counts()).toEqual({ pending: 2, late: 2, review: 0 });
    await app.call('projects.close', { id: alpha.id, rev: await rev(app, alpha.id), kind: 'derogation', comment: 'Projet arrêté' });
    expect(await counts()).toEqual({ pending: 1, late: 1, review: 0 });
    await app.call('projects.archive', { id: alpha.id, rev: await rev(app, alpha.id) });
    const reg = await app.call('decisions.register', {});
    expect(decisionCounts(reg.entries, '2026-12-24')).toEqual({ pending: 1, late: 1, review: 0 });
    expect(reg.projects.map((p) => [p.name, p.status])).toEqual([['Alpha', 'archived'], ['Beta', undefined]]);
    expect(reg.entries.filter((e) => e.source === 'item').map((e) => [e.title, e.closed])).toEqual([['Décider Beta', undefined], ['Décider Alpha', true]]);
  });
});
