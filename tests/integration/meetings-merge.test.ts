/**
 * Lot L4.6 des réunions partagées (R-48 ; arbitrage REP-20261009-0910-K-L46.md, décision MA48-9) :
 * fusion à trois points du brouillon par section, au poste qui enregistre, contre la révision de base
 * mémorisée ; l'opération transporte le texte fusionné (`mergedSections`, `rev`/`baseRev` ré-ancrés) et
 * le rejeu le pose tel quel, jamais une nouvelle fusion ; recouvrement dans une même section ou base
 * introuvable → `CONFLICT` + rechargement ; versions publiées immuables.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, CaptureCallEnd, CaptureTransaction, ModuleContext } from '../../src/backend/modules/types';
import { testEnv, type TestEnv } from '../helpers/backend';

const AT = '2026-10-09T10:00:00.000Z';

let env: TestEnv;
afterEach(() => env?.cleanup());

const contexts = new Map<string, ModuleContext>();

/** Modules réels dont on garde le contexte (crochet de capture et port de rejeu du module `sync`). */
function withContexts(): BackendModule[] {
  return BACKEND_MODULES.map((m) =>
    m.createHandlers
      ? {
          ...m,
          createHandlers: (ctx: ModuleContext) => {
            contexts.set(m.id, ctx);
            return m.createHandlers!(ctx);
          },
        }
      : m,
  );
}

function recorder(): { txs: CaptureTransaction[]; ends: CaptureCallEnd[]; hook: { onTransaction(t: CaptureTransaction): void; onCallEnd(e: CaptureCallEnd): void } } {
  const txs: CaptureTransaction[] = [];
  const ends: CaptureCallEnd[] = [];
  return { txs, ends, hook: { onTransaction: (t) => txs.push(t), onCallEnd: (e) => ends.push(e) } };
}

function fixedApp(name: string): BackendApp {
  contexts.clear();
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: env.workspacesDir,
    defaultUserName: `Profil ${name}`,
    modules: withContexts(),
    clock: () => new Date(AT),
  });
}

const schedule = (app: BackendApp, projectId: string) => app.call('meetings.schedule', { projectId, title: 'Copil', date: '2026-10-10' });

describe('fusion du brouillon au poste qui enregistre (L4.6)', () => {
  it('deux éditeurs sur des sections différentes : les deux textes fusionnent, révision incrémentée', async () => {
    env = testEnv();
    const a = fixedApp('a');
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const projectId = (await a.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
    const m = await schedule(a, projectId);
    const draft = await a.call('meetings.generateMinutes', { meetingId: m.meeting.id });

    const first = await a.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: 'faits', body: 'Faits du poste A' }] });
    expect(first.rev).toBe(draft.rev + 1);

    // Seconde édition depuis la même révision lue, sur une autre section : fusion propre.
    const second = await a.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: 'en_attente', body: 'Attente du poste B' }] });
    expect(second.rev).toBe(first.rev + 1);
    expect(second.sections.find((s) => s.key === 'faits')!.body).toBe('Faits du poste A');
    expect(second.sections.find((s) => s.key === 'en_attente')!.body).toBe('Attente du poste B');
    // La fusion est tracée à l'historique avec la révision de base (`history.list` : plus récent d'abord).
    const hist = (await a.call('history.list', { entityId: m.meeting.id })).filter((e) => e.action === 'meetings.minutes_edited');
    expect(hist[0]).toMatchObject({ data: expect.objectContaining({ baseRev: draft.rev, mergedOntoRev: first.rev }) });
  });

  it('même section, portions non recouvertes : le texte fusionné porte les deux éditions', async () => {
    env = testEnv();
    const a = fixedApp('a');
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const projectId = (await a.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
    const m = await schedule(a, projectId);
    const p1 = await a.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'Point un' });
    const p2 = await a.call('meetings.addAgendaPoint', { meetingId: m.meeting.id, title: 'Point deux' });
    await a.call('meetings.updateAgendaPoint', { id: p1.id, notes: 'note un' });
    await a.call('meetings.updateAgendaPoint', { id: p2.id, notes: 'note deux' });
    const draft = await a.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    const lines = draft.sections.find((s) => s.key === 'faits')!.body.split('\n');
    expect(lines.length).toBeGreaterThan(2);

    await a.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: 'faits', body: `TÊTE A\n${lines.slice(1).join('\n')}` }] });
    const merged = await a.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: 'faits', body: `${lines.slice(0, -1).join('\n')}\nPIED B` }] });
    const body = merged.sections.find((s) => s.key === 'faits')!.body;
    expect(body).toContain('TÊTE A');
    expect(body).toContain('PIED B');
    expect(body.split('\n')).toHaveLength(lines.length);
  });

  it('même section, portions recouvertes : CONFLICT + rechargement, rien d’écrit', async () => {
    env = testEnv();
    const a = fixedApp('a');
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const projectId = (await a.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
    const m = await schedule(a, projectId);
    const draft = await a.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    const lines = draft.sections.find((s) => s.key === 'faits')!.body.split('\n');

    const first = await a.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: 'faits', body: `ligne A\n${lines.slice(1).join('\n')}` }] });
    await expect(
      a.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: 'faits', body: `ligne B\n${lines.slice(1).join('\n')}` }] }),
    ).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('faits'), details: { currentRev: first.rev, expectedRev: draft.rev, baseRev: draft.rev, section: 'faits' } });
    // Rien d'écrit : le brouillon reste celui du premier enregistrement.
    const after = await a.call('meetings.get', { meetingId: m.meeting.id });
    expect(after.minutesDraft!.rev).toBe(first.rev);
    expect(after.minutesDraft!.sections.find((s) => s.key === 'faits')!.body).toContain('ligne A');
  });

  it('base introuvable (révision jamais mémorisée, ou mémoire perdue à la réouverture) : CONFLICT', async () => {
    env = testEnv();
    let a = fixedApp('a');
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const projectId = (await a.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
    const m = await schedule(a, projectId);
    const draft = await a.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    const first = await a.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: 'faits', body: 'Édition A' }] });

    // Révision de base jamais vue : refus explicite, rien d'écrasé.
    await expect(
      a.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev + 40, sections: [{ key: 'en_attente', body: 'X' }] }),
    ).rejects.toMatchObject({ code: 'CONFLICT', details: { currentRev: first.rev, expectedRev: draft.rev + 40, baseRev: draft.rev + 40 } });

    // Mémoire propre à la session : après réouverture, la fusion demandée est refusée puis le brouillon rechargé.
    a.dispose();
    a = fixedApp('a-bis');
    await a.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    await expect(
      a.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: 'en_attente', body: 'X' }] }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    const after = await a.call('meetings.get', { meetingId: m.meeting.id });
    expect(after.minutesDraft!.rev).toBe(first.rev);
    expect(after.minutesDraft!.sections.find((s) => s.key === 'faits')!.body).toBe('Édition A');
  });

  it('baseRev explicite : la fusion vise la révision désignée, pas la révision attendue', async () => {
    env = testEnv();
    const a = fixedApp('a');
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const projectId = (await a.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
    const m = await schedule(a, projectId);
    const draft = await a.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    const r2 = await a.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: 'faits', body: 'Étape 2' }] });
    const r3 = await a.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: r2.rev, sections: [{ key: 'valide', body: 'Étape 3' }] });
    // Le client dit « base = révision 2 » alors que le brouillon est à la révision 3 : fusion vs texte de la rev 2.
    const merged = await a.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: r2.rev, baseRev: r2.rev, sections: [{ key: 'en_attente', body: 'Ajout tardif' }] });
    expect(merged.rev).toBe(r3.rev + 1);
    expect(merged.sections.find((s) => s.key === 'valide')!.body).toBe('Étape 3');
    expect(merged.sections.find((s) => s.key === 'en_attente')!.body).toBe('Ajout tardif');
  });

  it('les versions publiées restent immuables pendant les fusions', async () => {
    env = testEnv();
    const a = fixedApp('a');
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const projectId = (await a.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
    const m = await schedule(a, projectId);
    const draft = await a.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    const v1 = await a.call('meetings.publishMinutes', { meetingId: m.meeting.id });
    await a.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: 'faits', body: 'A' }] });
    await a.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: 'en_attente', body: 'B' }] });
    const after = await a.call('meetings.get', { meetingId: m.meeting.id });
    expect(after.minutesVersions).toHaveLength(1);
    expect(after.minutesVersions[0]).toEqual(v1);
  });
});

describe('l’opération transporte le texte fusionné ; le rejeu le pose tel quel (MA48-9)', () => {
  it('params captés : mergedSections = texte retenu, rev/baseRev ré-ancrés ; rejeu à l’identique', async () => {
    env = testEnv();
    const a = fixedApp('a');
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws-a'), name: 'Équipe' });
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);

    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const m = await schedule(a, alpha.id);
    const draft = await a.call('meetings.generateMinutes', { meetingId: m.meeting.id });
    const first = await a.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: 'faits', body: 'Faits A' }] });
    const merged = await a.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: draft.rev, sections: [{ key: 'en_attente', body: 'Attente B' }] });
    expect(merged.rev).toBe(first.rev + 1);

    // L'opération de fusion porte le texte retenu : mergedSections complet, rev ré-ancré sur la
    // révision fusionnée, baseRev = révision lue au début de l'édition.
    const saveEnds = r.ends.filter((e) => e.method === 'meetings.saveMinutesDraft');
    expect(saveEnds).toHaveLength(2);
    const mergeOp = saveEnds[1]!;
    const p = mergeOp.params as { rev: number; baseRev: number; sections: { key: string; body: string }[]; mergedSections: { key: string; body: string }[] };
    expect(p.rev).toBe(first.rev); // ré-ancré : posé tel quel sur les postes à cette révision
    expect(p.baseRev).toBe(draft.rev);
    expect(p.sections).toEqual([{ key: 'en_attente', body: 'Attente B' }]); // l'édition d'origine, gardée
    expect(p.mergedSections).toEqual(merged.sections.map((s) => ({ key: s.key, body: s.body })));
    const poseOp = saveEnds[0]!.params as { mergedSections?: { key: string; body: string }[] };
    expect(poseOp.mergedSections).toEqual(first.sections.map((s) => ({ key: s.key, body: s.body })));

    // Rejeu à l'identique sur un second espace : pose directe du texte transporté, aucune refusion.
    const ops = r.ends
      .filter((e) => e.uncaptured === null && ['meetings.schedule', 'meetings.generateMinutes', 'meetings.saveMinutesDraft'].includes(e.method))
      .map((e) => ({ id: e.operationId, method: e.method, params: e.params, createdIds: e.createdIds, accountId: camille.id, accountName: camille.name, at: AT }));
    // Le projet doit exister au cible pour les contrôles de contexte : rejouer projects.create aussi.
    const projectOp = r.ends.filter((e) => e.method === 'projects.create').map((e) => ({ id: e.operationId, method: e.method, params: e.params, createdIds: e.createdIds, accountId: camille.id, accountName: camille.name, at: AT }));
    const b = fixedApp('b');
    await b.call('workspace.create', { directory: join(env.workspacesDir, 'ws-b'), name: 'Équipe' });
    const rb = recorder();
    const syncB = contexts.get('sync')!;
    syncB.capture.setHook(rb.hook);
    for (const op of [...projectOp, ...ops]) expect(await syncB.capture.replay(op), op.method).toMatchObject({ ok: true });

    const draftB = (await b.call('meetings.get', { meetingId: m.meeting.id })).minutesDraft!;
    expect(draftB.rev).toBe(merged.rev);
    expect(draftB.sections).toEqual(merged.sections);
    // Journal concordant (revue CTRL nº9, M110-1) : le rejeu écrit le même événement que l'origine —
    // mêmes données de fusion, portées par les paramètres ré-ancrés de l'opération.
    const histB = (await b.call('history.list', { entityId: m.meeting.id })).filter((e) => e.action === 'meetings.minutes_edited');
    expect(histB.some((e) => (e.data as { baseRev?: number; mergedOntoRev?: number }).baseRev === draft.rev && (e.data as { mergedOntoRev?: number }).mergedOntoRev === first.rev)).toBe(true);
    // Les révisions intermédiaires ont été mémorisées par le rejeu aussi : une fusion ultérieure trouve sa base.
    const further = await b.call('meetings.saveMinutesDraft', { meetingId: m.meeting.id, rev: first.rev, sections: [{ key: 'participants', body: 'Note B' }] });
    expect(further.sections.find((s) => s.key === 'participants')!.body).toBe('Note B');
    expect(further.sections.find((s) => s.key === 'en_attente')!.body).toBe('Attente B');

    // Rejeu du texte fusionné sur une révision divergée : CONFLICT, jamais de re-fusion ni d'écrasement.
    const diverged = await syncB.capture.replay({
      id: 'op-divergente',
      method: 'meetings.saveMinutesDraft',
      params: { meetingId: m.meeting.id, rev: draft.rev, baseRev: draft.rev, sections: [], mergedSections: [{ key: 'faits', body: 'Autre chose' }] },
      createdIds: [],
      accountId: camille.id,
      accountName: camille.name,
      at: AT,
      source: 'received',
    });
    expect(diverged.ok).toBe(false);
    expect((await b.call('meetings.get', { meetingId: m.meeting.id })).minutesDraft!.sections.find((s) => s.key === 'faits')!.body).toBe('Faits A');
  });

  it('le rejeu ne refait jamais la fusion : texte transporté posé tel quel sur la révision concordante', async () => {
    env = testEnv();
    const a = fixedApp('a');
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const projectId = (await a.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const m = await schedule(a, projectId);
    const draft = await a.call('meetings.generateMinutes', { meetingId: m.meeting.id });

    // Opération transportant un texte fusionné : posée telle quelle à la révision attendue.
    const mergedText = draft.sections.map((s) => ({ key: s.key, body: s.key === 'faits' ? 'Texte fusionné transporté' : s.body }));
    const r = await contexts.get('sync')!.capture.replay({
      id: 'op-transportee',
      method: 'meetings.saveMinutesDraft',
      params: { meetingId: m.meeting.id, rev: draft.rev, baseRev: draft.rev, sections: [], mergedSections: mergedText },
      createdIds: [],
      accountId: camille.id,
      accountName: camille.name,
      at: AT,
      source: 'received',
    });
    expect(r.ok).toBe(true);
    const after = await a.call('meetings.get', { meetingId: m.meeting.id });
    expect(after.minutesDraft!.rev).toBe(draft.rev + 1);
    expect(after.minutesDraft!.sections.find((s) => s.key === 'faits')!.body).toBe('Texte fusionné transporté');
  });
});
