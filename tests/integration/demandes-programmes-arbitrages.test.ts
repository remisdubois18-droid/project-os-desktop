/**
 * Audit du 2026-12-11 — demandes (FUN-02 / US-030), programmes (FUN-03 / US-031) et arbitrages (FUN-08 / US-033), sur le produit
 * assemblé (partie locale réelle, base réelle) :
 * - une demande est saisie, notée sur les critères de l'espace (score recalculé, jamais une décision), décidée avec justification,
 *   puis convertie en projet dans le même lot que la création du projet : le lien est gardé et le projet hérite de la direction et
 *   du programme ; une conversion annulée ne laisse rien ;
 * - chaque décision reste en base telle quelle (reprise, nouvelle décision) ; la base refuse de la modifier ;
 * - un portefeuille se filtre et se totalise par programme et par direction (champs de `portfolio.overview`) ;
 * - un arbitrage enregistré est consultable avec ses données d'entrée figées et ne change plus ;
 * - arbitrages et suites données aux demandes paraissent au registre unique des décisions (D-317), sans copie.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function world() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'DSI' });
  return { app };
}

describe('Demandes, programmes et arbitrages du portefeuille', () => {
  it('demande : saisie, qualification, décision tracée, conversion en projet avec lien gardé', async () => {
    const { app } = await world();
    const valeur = await app.call('portfolio.saveCriterion', { name: 'Valeur', weight: 3, direction: 'higher_better', position: 0 });
    const effort = await app.call('portfolio.saveCriterion', { name: 'Effort', weight: 1, direction: 'higher_worse', position: 1 });
    const prog = await app.call('portfolio.saveProgram', { name: 'Transformation numérique' });

    const d = await app.call('portfolio.createRequest', {
      title: 'Prise de rendez-vous en ligne',
      requester: 'Service état civil',
      direction: 'Support',
      need: 'Les clients attendent au téléphone.',
      urgency: 'high',
      programId: prog.id,
    });
    expect([d.ref, d.status, d.score, d.total]).toEqual(['DEM-001', 'new', null, 2]);
    const second = await app.call('portfolio.createRequest', { title: 'Autre' });
    expect(second.ref).toBe('DEM-002');

    // Noter commence la qualification ; une note manquante : pas de score.
    let q = await app.call('portfolio.setRequestScore', { id: d.id, criterionId: valeur.id, score: 5 });
    expect([q.status, q.score, q.rated]).toEqual(['qualifying', null, 1]);
    q = await app.call('portfolio.setRequestScore', { id: d.id, criterionId: effort.id, score: 1 });
    expect(q.score).toBe(100);

    // Décision : justification obligatoire (validation de l'API).
    await expect(app.call('portfolio.decideRequest', { id: d.id, rev: q.rev, outcome: 'accepted', note: '  ' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const postponed = await app.call('portfolio.decideRequest', { id: d.id, rev: q.rev, outcome: 'postponed', note: 'Après le budget 2027.' });
    expect(postponed.status).toBe('postponed');
    const accepted = await app.call('portfolio.decideRequest', { id: d.id, rev: postponed.rev, outcome: 'accepted', note: 'Gain usager fort.' });
    expect(accepted.decisions.map((x) => [x.outcome, x.note])).toEqual([
      ['postponed', 'Après le budget 2027.'],
      ['accepted', 'Gain usager fort.'],
    ]);
    // Décidée : plus modifiable sans reprise.
    await expect(app.call('portfolio.updateRequest', { id: d.id, rev: accepted.rev, title: 'X' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // Une demande non acceptée ne devient pas un projet.
    const other = await app.call('projects.create', { name: 'Sans demande', methodKey: 'builtin.simple' });
    await expect(app.call('portfolio.convertRequest', { id: second.id, rev: second.rev, projectId: other.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    // Conversion annulée (lot abandonné) : ni projet, ni changement de la demande.
    const projectsBefore = (await app.call('projects.list', {})).length;
    const lot = (await app.invoke('batch.begin', {})) as { ok: true; data: { id: string } };
    const created = (await app.invoke('projects.create', { name: accepted.title, methodKey: 'builtin.simple' }, { batch: lot.data.id })) as { ok: true; data: { id: string } };
    expect(created.ok).toBe(true);
    const linked = await app.invoke('portfolio.convertRequest', { id: d.id, rev: accepted.rev, projectId: created.data.id }, { batch: lot.data.id });
    expect(linked).toMatchObject({ ok: true });
    await app.invoke('batch.abort', { id: lot.data.id }, { batch: lot.data.id });
    expect((await app.call('projects.list', {})).length).toBe(projectsBefore);
    expect((await app.call('portfolio.requests')).requests.find((r) => r.id === d.id)!.status).toBe('accepted');

    // Conversion validée.
    const lot2 = (await app.invoke('batch.begin', {})) as { ok: true; data: { id: string } };
    const p = (await app.invoke('projects.create', { name: accepted.title, methodKey: 'builtin.simple', description: accepted.need }, { batch: lot2.data.id })) as { ok: true; data: { id: string } };
    const conv = (await app.invoke('portfolio.convertRequest', { id: d.id, rev: accepted.rev, projectId: p.data.id }, { batch: lot2.data.id })) as { ok: true; data: { status: string; projectId: string } };
    await app.invoke('batch.commit', { id: lot2.data.id }, { batch: lot2.data.id });
    expect([conv.data.status, conv.data.projectId]).toEqual(['converted', p.data.id]);
    const programs = await app.call('portfolio.programs');
    expect(programs.classifications).toContainEqual({ projectId: p.data.id, programId: prog.id, direction: 'Support' });
    expect(programs.programs[0]!.projectIds).toEqual([p.data.id]);
    const history = await app.call('history.list', { projectId: p.data.id });
    expect(history.map((h) => h.action)).toContain('portfolio.project_from_request');

    // Devenue projet : ni reprise, ni seconde conversion.
    const now = (await app.call('portfolio.requests')).requests.find((r) => r.id === d.id)!;
    await expect(app.call('portfolio.reopenRequest', { id: d.id, rev: now.rev })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    // Les décisions sont gardées telles quelles : la base refuse de les modifier ou de les retirer.
    const db = app.requireSession().db;
    expect(() => db.run(`UPDATE portfolio_request_decisions SET note = 'x'`)).toThrow(/IMMUTABLE/);
    expect(() => db.run(`DELETE FROM portfolio_request_decisions`)).toThrow(/IMMUTABLE/);
  });

  it('reprise d’une demande refusée : nouvelle décision, l’ancienne reste', async () => {
    const { app } = await world();
    const d = await app.call('portfolio.createRequest', { title: 'Nouveau logiciel RH' });
    const refused = await app.call('portfolio.decideRequest', { id: d.id, rev: d.rev, outcome: 'rejected', note: 'Doublon avec le SIRH.' });
    await expect(app.call('portfolio.decideRequest', { id: d.id, rev: refused.rev, outcome: 'accepted', note: 'x' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const reopened = await app.call('portfolio.reopenRequest', { id: d.id, rev: refused.rev });
    expect(reopened.status).toBe('qualifying');
    const simple = await app.call('portfolio.decideRequest', { id: d.id, rev: reopened.rev, outcome: 'simple', note: 'Paramétrage du SIRH suffit.' });
    expect(simple.decisions.map((x) => x.outcome)).toEqual(['rejected', 'simple']);
    // Révision dépassée : conflit.
    await expect(app.call('portfolio.reopenRequest', { id: d.id, rev: reopened.rev })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('programmes et directions : filtrer et totaliser le portefeuille', async () => {
    const { app } = await world();
    const a = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const b = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    await app.call('projects.create', { name: 'Gamma', methodKey: 'builtin.simple' });
    const prog = await app.call('portfolio.saveProgram', { name: 'Écoles' });
    await expect(app.call('portfolio.saveProgram', { name: 'ecoles' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('portfolio.classifyProject', { projectId: a.id, programId: prog.id, direction: 'Éducation' });
    await app.call('portfolio.classifyProject', { projectId: b.id, programId: null, direction: '  Éducation ' });
    const overview = await app.call('portfolio.overview', { today: '2026-12-14' });
    expect(overview.rows.map((r) => [r.name, r.program?.name ?? null, r.direction])).toEqual(
      expect.arrayContaining([
        ['Alpha', 'Écoles', 'Éducation'],
        ['Beta', null, 'Éducation'],
        ['Gamma', null, null],
      ]),
    );
    expect((await app.call('portfolio.programs')).directions).toEqual(['Éducation']);
    // Tout retirer : le projet n'est plus classé.
    await app.call('portfolio.classifyProject', { projectId: b.id, programId: null, direction: null });
    expect((await app.call('portfolio.programs')).classifications.map((c) => c.projectId)).toEqual([a.id]);
    // Programme mis de côté : rattachement gardé, nouveau rattachement refusé.
    await app.call('portfolio.archiveProgram', { id: prog.id, archived: true });
    await expect(app.call('portfolio.classifyProject', { projectId: b.id, programId: prog.id, direction: null })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('portfolio.programs')).programs[0]!.projectIds).toEqual([a.id]);
  });

  it('arbitrage : enregistré avec ses données d’entrée figées, consultable, jamais modifié', async () => {
    const { app } = await world();
    const a = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const b = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const c = await app.call('portfolio.saveCriterion', { name: 'Valeur', weight: 2, direction: 'higher_better', position: 0 });
    await app.call('portfolio.setScore', { projectId: a.id, criterionId: c.id, score: 5 });
    await app.call('portfolio.setScore', { projectId: b.id, criterionId: c.id, score: 2 });

    const arb = await app.call('portfolio.recordArbitration', {
      title: 'Comité de décembre',
      decidedOn: '2026-12-14',
      decision: 'Alpha prioritaire ; Beta reporté au T2.',
      rationale: 'Charge de l’équipe.',
      projects: [{ projectId: a.id, note: 'Prioritaire' }, { projectId: b.id, note: 'Reporté au T2' }],
    });
    expect(arb.ref).toBe('ARB-001');
    expect(arb.projects.map((p) => [p.name, p.note])).toEqual([
      ['Alpha', 'Prioritaire'],
      ['Beta', 'Reporté au T2'],
    ]);
    expect(arb.inputs.criteria.map((x) => [x.name, x.weight])).toEqual([['Valeur', 2]]);
    expect(arb.inputs.priorities.map((r) => [r.name, r.rank])).toEqual([
      ['Alpha', 1],
      ['Beta', 2],
    ]);

    // Les notes changent ensuite : l'arbitrage garde celles du jour.
    await app.call('portfolio.setScore', { projectId: b.id, criterionId: c.id, score: 5 });
    const [kept] = await app.call('portfolio.arbitrations', {});
    expect(kept!.inputs.priorities.find((r) => r.name === 'Beta')!.scores[c.id]).toBe(2);
    expect((await app.call('portfolio.arbitrations', { projectId: b.id })).map((x) => x.ref)).toEqual(['ARB-001']);
    expect(await app.call('portfolio.arbitrations', { projectId: 'inconnu' })).toEqual([]);
    const history = await app.call('history.list', { projectId: b.id });
    expect(history.find((h) => h.action === 'portfolio.arbitration_recorded')).toBeTruthy();

    // Projet cité deux fois : refus.
    await expect(app.call('portfolio.recordArbitration', { title: 'x', decidedOn: '2026-12-14', decision: 'y', projects: [{ projectId: a.id }, { projectId: a.id }] })).rejects.toMatchObject({
      code: 'VALIDATION',
    });
    const db = app.requireSession().db;
    expect(() => db.run(`UPDATE portfolio_arbitrations SET decision = 'autre'`)).toThrow(/IMMUTABLE/);
    expect(() => db.run(`DELETE FROM portfolio_arbitration_projects`)).toThrow(/IMMUTABLE/);

    // Projet clos cité : il garde sa ligne de priorité dans les données figées (relecture indépendante, constat 6).
    const beta = await app.call('projects.get', { id: b.id });
    await app.call('projects.close', { id: b.id, rev: beta.project.rev, kind: 'approved', comment: 'Fin' });
    const closedArb = await app.call('portfolio.recordArbitration', { title: 'Bilan', decidedOn: '2026-12-15', decision: 'Beta arrêté.', projects: [{ projectId: b.id, note: 'Arrêté' }] });
    expect(closedArb.inputs.priorities.map((r) => r.name).sort()).toEqual(['Alpha', 'Beta']);
  });

  it('registre unique des décisions : arbitrages et suites données aux demandes, au bon périmètre', async () => {
    const { app } = await world();
    const a = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const b = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    await app.call('portfolio.recordArbitration', { title: 'Comité', decidedOn: '2026-12-10', decision: 'Alpha d’abord', rationale: 'Charge', projects: [{ projectId: a.id }] });

    // Demande reportée (encore à prendre), puis une autre refusée, une troisième acceptée et devenue projet.
    const later = await app.call('portfolio.createRequest', { title: 'Plus tard' });
    await app.call('portfolio.decideRequest', { id: later.id, rev: later.rev, outcome: 'postponed', note: 'Budget 2027' });
    const no = await app.call('portfolio.createRequest', { title: 'Refusée' });
    await app.call('portfolio.decideRequest', { id: no.id, rev: no.rev, outcome: 'rejected', note: 'Hors périmètre' });
    const yes = await app.call('portfolio.createRequest', { title: 'Acceptée' });
    const acc = await app.call('portfolio.decideRequest', { id: yes.id, rev: yes.rev, outcome: 'accepted', note: 'Utile' });
    await app.call('portfolio.convertRequest', { id: yes.id, rev: acc.rev, projectId: b.id });

    const all = await app.call('decisions.register', {});
    const pick = (src: string) => all.entries.filter((e) => e.source === src).map((e) => [e.ref, e.outcome, e.outcomeLabel, e.projectIds, e.reason]);
    expect(pick('arbitrage')).toEqual([['ARB-001', 'taken', 'Arbitré', [a.id], 'Charge']]);
    expect(pick('demande').sort()).toEqual(
      [
        ['DEM-001', 'pending', 'Reportée', [], 'Budget 2027'],
        ['DEM-002', 'refused', 'Refusée', [], 'Hors périmètre'],
        ['DEM-003', 'taken', 'Acceptée', [b.id], 'Utile'],
      ].sort(),
    );
    const arb = all.entries.find((e) => e.source === 'arbitrage')!;
    expect([arb.date, arb.target]).toEqual(['2026-12-10', { kind: 'section', section: 'portfolio-arbitrations', anchor: expect.stringMatching(/^arbitrage:/) }]);

    // Registre d'un projet : seulement les décisions qui le citent.
    expect((await app.call('decisions.register', { projectId: a.id })).entries.map((e) => e.ref)).toEqual(['ARB-001']);
    expect((await app.call('decisions.register', { projectId: b.id })).entries.map((e) => e.ref)).toEqual(['DEM-003']);

    // Report repris puis décidé : l'ancien report n'est plus « à prendre ».
    const cur = (await app.call('portfolio.requests')).requests.find((r) => r.id === later.id)!;
    const re = await app.call('portfolio.reopenRequest', { id: later.id, rev: cur.rev });
    await app.call('portfolio.decideRequest', { id: later.id, rev: re.rev, outcome: 'simple', note: 'Fait par le support' });
    const again = (await app.call('decisions.register', {})).entries.filter((e) => e.ref === 'DEM-001').map((e) => [e.outcome, e.outcomeLabel]);
    expect(again.sort()).toEqual([
      ['taken', 'Reportée'],
      ['taken', 'Traitée sans projet'],
    ]);
  });
});
