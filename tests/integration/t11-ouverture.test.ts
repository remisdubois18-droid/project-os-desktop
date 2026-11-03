/**
 * T11c (UC-16, UC-37, UC-42, P8) — ce que fait l'ouverture du tableau quand elle ne doit rien écrire : projet en pause, clos, archivé, prêté ou donné depuis ce poste,
 * compte sans le droit de créer. Dans tous ces cas **aucune écriture, aucune fenêtre de confirmation de prêt**, et la phrase dit ce qui n'a pas été fait. La décision
 * est une fonction pure (`openBlocker`, `isLentFromHere`) jugée ici sur de vraies données (`projectfile.relays` d'un poste qui a donné son projet) ; la suite
 * `runOpening` est rejouée contre un projet prêté pour prouver qu'elle s'arrête au premier refus de confirmation au lieu de le répéter. Horloge réelle ; dates relatives
 * (rien d'affirmé qui dépende du jour). Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { isLentFromHere, openBlocker, runOpening, type OpenRights } from '../../src/renderer/features/projects/views/automation-open';
import { BLOCK_LENT, BLOCK_PAUSED, BLOCK_READ_ONLY, BLOCK_RIGHT, blockedAtOpening } from '../../src/renderer/features/projects/views/automation-repeat-messages';
import { readButtonContext } from '../../src/renderer/features/projects/views/automation-run';
import { callOf, setup, spy, VIEW } from './t11-exec-montage';
import { call as raw, relayKit, type RelayKit } from './f3-montage';
import type { TestEnv } from '../helpers/backend';

const TODAY = toIsoDate(new Date());
const FIRST = addDays(TODAY, -16);
const RIGHTS: OpenRights = { create: true, placeCard: true, readLabels: true, attachLabels: true, addEntries: true, edit: true, press: true };
let kit: RelayKit | null = null;
let env: TestEnv | null = null;
afterEach(() => {
  kit?.env.cleanup();
  env?.cleanup();
  kit = null;
  env = null;
});

describe('T11c : la décision d’écrire à l’ouverture', () => {
  it('ordre des raisons et phrases exactes : pause du projet, projet qui ne se modifie pas, droit manquant ; sinon rien ne s’oppose', () => {
    const base = { projectPaused: false, writable: true, canCreate: true, canPress: true };
    expect(openBlocker(base)).toBeNull();
    expect(openBlocker({ ...base, projectPaused: true, writable: false })).toBe(BLOCK_PAUSED);
    expect(openBlocker({ ...base, writable: false })).toBe(BLOCK_READ_ONLY);
    expect(openBlocker({ ...base, canCreate: false })).toBe(BLOCK_RIGHT);
    expect(openBlocker({ ...base, canPress: false })).toBe(BLOCK_RIGHT);
    expect(blockedAtOpening(1, BLOCK_LENT)).toBe('Projet prêté : 1 carte devait être créée, elle ne l’a pas été.');
    expect(blockedAtOpening(3, BLOCK_PAUSED)).toBe('Les automatisations du projet sont en pause : 3 cartes devaient être créées, elles ne l’ont pas été.');
    expect(blockedAtOpening(2, BLOCK_READ_ONLY)).toBe('Ce projet ne se modifie pas : 2 cartes devaient être créées, elles ne l’ont pas été.');
    expect(blockedAtOpening(1, BLOCK_RIGHT)).toBe('Votre compte ne peut pas créer de carte ici : 1 carte devait être créée, elle ne l’a pas été.');
  });

  it('un projet clos, puis archivé : la suite ne crée rien et ne laisse aucune ligne (refus du service)', async () => {
    const w = await setup(1);
    env = w.env;
    const tpl = await w.app.call('board.saveTemplate', { projectId: w.projectId, typeKey: 'action', title: 'Point hebdo', fields: {}, labelNames: [], entries: [] });
    const st = await w.app.call('automation.saveRepeat', { projectId: w.projectId, viewKey: VIEW, templateId: tpl.id, column: w.doing, unit: 'week', every: 1, firstOn: FIRST, dueOffset: null });
    const def = (await w.app.call('projects.get', { id: w.projectId })).method.definition;
    const ctx = await readButtonContext(callOf(w.app), { projectId: w.projectId, viewKey: VIEW, def, me: 'Moi', read: { labels: true, done: true, templates: true } });
    const p = await w.app.call('projects.get', { id: w.projectId });
    const closed = await w.app.call('projects.close', { id: w.projectId, rev: p.project.rev, kind: 'approved', comment: 'Fin de l’essai' });
    const s = spy(w.app);
    const r = await runOpening(s.call, { ctx, repeats: st.cardRepeats, today: TODAY, station: 'p', rights: RIGHTS });
    expect(r.created).toEqual([]);
    expect(r.failures.length).toBeGreaterThan(0);
    await w.app.call('projects.archive', { id: w.projectId, rev: closed.rev });
    expect((await runOpening(s.call, { ctx, repeats: st.cardRepeats, today: TODAY, station: 'p', rights: RIGHTS })).created).toEqual([]);
    expect((await w.app.call('items.list', { projectId: w.projectId })).filter((i) => i.title === 'Point hebdo')).toEqual([]);
    expect(w.app.requireSession().db.all('SELECT id FROM automation_runs')).toEqual([]);
  }, 300_000);

  it('projet donné ou prêté depuis ce poste : reconnu par les relais du poste ; celui qui le tient ne l’est pas ; la suite s’arrête au premier refus de confirmation', async () => {
    kit = await relayKit({ seedProject: false, start: `${TODAY}T09:00:00.000Z` });
    const { paul, marie } = kit;
    const project = await raw(paul.app, 'projects.create', { name: 'Tableau prêté', methodKey: 'builtin.board' });
    const pid = project.id as string;
    const [col] = (await raw(paul.app, 'board.createColumns', { projectId: pid, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }] })).columns;
    const detail = await raw(paul.app, 'projects.get', { id: pid });
    const typeKey = (detail.method.definition.objectTypes[0] as { key: string }).key;
    const tpl = (await raw(paul.app, 'board.saveTemplate', { projectId: pid, typeKey, title: 'Point hebdo', fields: {}, labelNames: [], entries: [] })).id as string;
    await raw(paul.app, 'automation.saveRepeat', { projectId: pid, viewKey: VIEW, templateId: tpl, column: col.id, unit: 'week', every: 1, firstOn: FIRST, dueOffset: null });
    expect(isLentFromHere(await raw(paul.app, 'projectfile.relays', {}), pid)).toBe(false); // pas encore donné
    const given = await raw(paul.app, 'projectfile.give', { projectId: pid, plain: true, to: 'Marie', until: addDays(TODAY, 20) });
    const relaysPaul = await raw(paul.app, 'projectfile.relays', {});
    expect(isLentFromHere(relaysPaul, pid)).toBe(true); // Paul a donné : écrire demanderait une confirmation que personne n'a demandée
    expect(isLentFromHere(relaysPaul, 'autre-projet')).toBe(false);
    expect(isLentFromHere([{ projectId: pid, role: 'gave', state: 'closed' }], pid)).toBe(false);
    // La suite lancée quand même (ce que l'écran ne fait jamais) : refusée par la garde de prêt, arrêtée au premier refus, rien n'est créé, aucun accord n'est donné.
    const d2 = await raw(paul.app, 'projects.get', { id: pid });
    const ctx = await readButtonContext(callOf(paul.app), { projectId: pid, viewKey: VIEW, def: d2.method.definition, me: 'Paul', read: { labels: true, done: true, templates: true } });
    const st = await raw(paul.app, 'automation.list', { projectId: pid });
    const s = spy(paul.app);
    const before = (await raw(paul.app, 'items.list', { projectId: pid })).length;
    const out = await runOpening(s.call, { ctx, repeats: st.cardRepeats, today: TODAY, station: 'p', rights: RIGHTS });
    expect(out.created).toEqual([]);
    expect(out.stopped).toBe(true);
    expect(out.failures[0]!.reason).toBe('lent_confirmation_required');
    expect(s.count('automation.beginRun')).toBe(1); // un seul essai : pas de répétition du refus
    expect(s.count('projectfile.confirmLentWrite')).toBe(0);
    expect((await raw(paul.app, 'items.list', { projectId: pid })).length).toBe(before);
    // Marie, qui tient le projet repris, n'a pas de relais « donné » pour lui : rien ne s'oppose chez elle.
    const path = `${kit.reserved}/${given.fileName}`;
    const insp = await raw(marie.app, 'projectfile.inspect', { filePath: path });
    await raw(marie.app, 'projectfile.take', { filePath: path, expected: { bodySha256: insp.bodySha256, offerId: insp.relay.offer?.relayId ?? null, motiveRequired: insp.relay.motiveRequired, signerFingerprint: insp.signature.fingerprint } });
    expect(isLentFromHere(await raw(marie.app, 'projectfile.relays', {}), pid)).toBe(false);
  }, 400_000);

  it('espace d’équipe : projectfile.relays est refusée (l’écran ne l’appelle pas, il sait par access.status) ; la garde de prêt ne s’applique pas', async () => {
    const w = await setup(1);
    env = w.env;
    await w.app.call('access.enableTeam', { confirm: true });
    await expect(w.app.call('projectfile.relays', {})).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    const src = readFileSync(new URL('../../src/renderer/features/projects/views/use-open-repeats.ts', import.meta.url), 'utf8');
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    // L'appel de `projectfile.relays` n'existe que dans la branche « hors équipe ».
    expect(code).toMatch(/if \(!r\.team\) \{[\s\S]{0,200}'projectfile\.relays'/);
    expect(code.match(/projectfile\.relays/g)).toHaveLength(1);
  }, 120_000);
});
