/**
 * Mandat D-288, lot 1, tranche L1-B2 — réunion de lancement relancée depuis le projet, toujours une seule réunion.
 *
 * Faux client (sans jsdom), comme `mandat-l1-reunion-unique.test.ts` :
 * - règle du noyau (`starter-items.ts`) : une réunion de départ est « déjà créée » quand le projet a une réunion du même type
 *   et du même titre (casse et espaces ignorés, même identité que le contrôle des doublons du Studio) ; seules les réunions
 *   de départ manquantes sont proposées ; une panne sans réponse certaine (`INTERNAL`, réponse perdue) est « incertaine » ;
 * - onglet Réunions (`scheduleStarterMeeting`) : la liste est relue avant toute planification ; une réunion déjà créée n'est
 *   jamais recréée ; sinon un seul appel `meetings.schedule`, avec l'étape prévue ;
 * - assistant (`createStarterItems`) : après une panne incertaine de la réunion, le nouvel essai relit d'abord la liste ; une
 *   réunion créée malgré la réponse perdue n'est pas renvoyée ; un refus certain (`FORBIDDEN`) est renvoyé sans relecture.
 * Le parcours d'écran réel est `tests/e2e/mandat-l1-b2.spec.ts`.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STARTER_MODULE_ID, type MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod_1_0_0 } from '../../src/core/methods/builtin';
import { findStarterMeeting, plannedStarterMeetings, starterFailureUncertain, starterItems } from '../../src/core/studio/starter-items';
import { METHOD_LIBRARY } from '../../src/core/methods/library';

type Meeting = { item: { id: string; ref: string; typeKey: string; title: string; phase: string | null } };
/** Appels reçus ; `meetings` : réunions du projet côté « serveur » ; `fail` : réponse imposée au prochain appel d'une méthode. */
const S = vi.hoisted(() => ({
  calls: [] as { method: string; params: Record<string, unknown> }[],
  meetings: [] as { item: { id: string; ref: string; typeKey: string; title: string; phase: string | null } }[],
  fail: new Map<string, 'perdue' | 'interne' | 'refus' | 'lecture'>(),
}));

vi.mock('../../src/renderer/api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/renderer/api/client')>();
  return ({
    ...real,
    call: async (method: string, params: Record<string, unknown>) => {
      S.calls.push({ method, params });
      const mode = S.fail.get(method);
      S.fail.delete(method);
      if (mode === 'refus') throw new real.ApiError('FORBIDDEN', 'Refus simulé.');
      if (mode === 'lecture') throw new real.ApiError('INTERNAL', 'Lecture impossible (simulée).');
      if (method === 'meetings.list') return structuredClone(S.meetings);
      if (method === 'meetings.schedule') {
        if (mode === 'interne') throw new real.ApiError('INTERNAL', 'Panne simulée.');
        const n = S.meetings.length + 1;
        const item = { id: `m-${n}`, ref: `R-${n}`, typeKey: String(params.typeKey), title: String(params.title), phase: (params.phase as string | null | undefined) ?? 'cadrage' };
        S.meetings.push({ item });
        // Réponse perdue : la réunion est créée, mais la réponse n'arrive jamais (rejet du pont, pas une erreur d'API).
        if (mode === 'perdue') throw new Error('Réponse perdue (simulée).');
        return { meeting: item };
      }
      return { id: `i-${S.calls.length}` };
    },
  });
});

const { createStarterItems } = await import('../../src/renderer/features/projects/NewProjectWizard');
const { scheduleStarterMeeting } = await import('../../src/renderer/features/meetings/MeetingsTab');

const def: MethodDefinition = {
  ...structuredClone(phasesMethod_1_0_0),
  key: 'user.lancement',
  version: '1.0.0',
  name: 'Lancement fictif',
  modules: {
    ...(phasesMethod_1_0_0.modules ?? {}),
    [STARTER_MODULE_ID]: {
      items: [
        { key: 'note', typeKey: 'livrable', title: 'Note de cadrage', phase: 'cadrage' },
        { key: 'lancement', typeKey: 'reunion', title: 'Réunion de lancement', phase: 'realisation' },
      ],
    },
  },
};
const items = starterItems(def);
const lancement = items[1]!;
const asked = { lancement: { date_reunion: '2026-12-15' } };
const methods = () => S.calls.map((c) => c.method);
const meeting = (title: string, typeKey = 'reunion', phase: string | null = 'cadrage'): Meeting => ({ item: { id: `x-${title}`, ref: 'R-9', typeKey, title, phase } });

beforeEach(() => {
  S.calls = [];
  S.meetings = [];
  S.fail = new Map();
});

describe('L1-B2 : règle du noyau — réunion de départ déjà créée, réunions encore proposées', () => {
  it('seules les réunions de départ manquantes sont proposées (jamais un élément qui n’est pas une réunion)', () => {
    expect(plannedStarterMeetings(def, []).map((i) => i.key)).toEqual(['lancement']);
    expect(plannedStarterMeetings(def, [meeting('Réunion de lancement')])).toEqual([]);
  });

  it('même identité que le contrôle des doublons : casse et espaces ignorés, le type compte', () => {
    expect(findStarterMeeting(lancement, [meeting('  réunion DE lancement ')])?.item.id).toBe('x-  réunion DE lancement ');
    expect(findStarterMeeting(lancement, [meeting('Réunion de lancement', 'livrable')])).toBeUndefined();
    expect(findStarterMeeting(lancement, [meeting('Réunion de lancement 2')])).toBeUndefined();
    expect(plannedStarterMeetings(def, [meeting('Réunion de lancement', 'livrable')]).map((i) => i.key)).toEqual(['lancement']);
  });

  it('panne incertaine : réponse perdue ou panne interne ; refus certain : rien n’a été écrit', () => {
    expect(starterFailureUncertain(null)).toBe(true);
    expect(starterFailureUncertain({ code: 'INTERNAL' })).toBe(true);
    for (const code of ['FORBIDDEN', 'VALIDATION', 'CONFLICT', 'NOT_FOUND', 'TRANSITION_BLOCKED']) expect(starterFailureUncertain({ code })).toBe(false);
  });
});

describe('L1-B2 : projets existants des méthodes de la bibliothèque — changement visible (choix de la session, à confirmer)', () => {
  it('chaque méthode de la bibliothèque propose sa réunion de départ (sans étape) tant que le projet n’en a pas une de même titre', () => {
    const proposees = new Map<string, string>();
    for (const { definition } of METHOD_LIBRARY) {
      const planned = plannedStarterMeetings(definition, []);
      expect(planned, definition.key + '@' + definition.version).toHaveLength(1);
      expect(planned[0]!.phase).toBeUndefined(); // étape courante du projet
      expect(planned[0]!.checked).not.toBe(false);
      proposees.set(definition.key, planned[0]!.title);
    }
    expect(Object.fromEntries(proposees)).toEqual({
      'pret.accompagnement': 'Réunion de lancement',
      'pret.achat_materiel': 'Réunion de lancement',
      'pret.deploiement': 'Réunion de lancement',
      'pret.evenement': 'Réunion de lancement',
      'pret.travaux': 'Réunion de lancement',
      'pret.agile': 'Planification de la première itération',
      'pret.agilepm': 'Atelier des exigences',
      'pret.cinq_temps': 'Réunion de lancement',
      'pret.cycle_v': 'Comité de lancement',
      'pret.etapes': 'Comité de lancement',
      'pret.flux': 'Premier réapprovisionnement',
      'pret.hybride': 'Comité de lancement',
      'pret.iterations_courtes': 'Planification du sprint 1',
      'pret.safe': 'Planification commune du premier cycle',
      'pret.services': 'Premier comité des changements',
    });
  });

  it('projet existant : une réunion libre ne retire pas la proposition et n’est pas modifiée ; une réunion de même titre la retire', () => {
    const etapes = METHOD_LIBRARY.find((e) => e.definition.key === 'pret.etapes' && e.definition.version === '2.2.0')!.definition;
    const libre = meeting('Point d’équipe existant', 'reunion', 'lancement');
    const avant = structuredClone(libre);
    expect(plannedStarterMeetings(etapes, [libre]).map((i) => i.title)).toEqual(['Comité de lancement']);
    expect(libre).toEqual(avant);
    expect(plannedStarterMeetings(etapes, [libre, meeting('comité de lancement', 'reunion', 'preparation')])).toEqual([]);
  });
});

describe('L1-B2 : onglet Réunions — réunion prévue planifiée dans son étape, une seule fois', () => {
  it('relit la liste, puis un seul `meetings.schedule` avec l’étape prévue et la date', async () => {
    const r = await scheduleStarterMeeting({ def, starter: lancement, projectId: 'p1', asked: { date_reunion: '2026-12-15' } });
    expect(methods()).toEqual(['meetings.list', 'meetings.schedule']);
    expect(S.calls[1]!.params).toMatchObject({ projectId: 'p1', typeKey: 'reunion', title: 'Réunion de lancement', phase: 'realisation', date: '2026-12-15' });
    expect(r).toEqual({ id: 'm-1', ref: 'R-1', existed: false });
    expect(S.meetings.map((m) => [m.item.title, m.item.phase])).toEqual([['Réunion de lancement', 'realisation']]);
  });

  it('réponse perdue puis nouvel essai : la réunion créée est retrouvée, jamais recréée', async () => {
    S.fail.set('meetings.schedule', 'perdue');
    await expect(scheduleStarterMeeting({ def, starter: lancement, projectId: 'p1', asked: { date_reunion: '2026-12-15' } })).rejects.toThrow('Réponse perdue');
    const again = await scheduleStarterMeeting({ def, starter: lancement, projectId: 'p1', asked: { date_reunion: '2026-12-15' } });
    expect(again).toEqual({ id: 'm-1', ref: 'R-1', existed: true });
    expect(methods()).toEqual(['meetings.list', 'meetings.schedule', 'meetings.list']);
    expect(S.meetings).toHaveLength(1);
  });

  it('liste illisible : rien n’est envoyé (jamais de création à l’aveugle)', async () => {
    S.fail.set('meetings.list', 'lecture');
    await expect(scheduleStarterMeeting({ def, starter: lancement, projectId: 'p1', asked: {} })).rejects.toThrow('Lecture impossible');
    expect(methods()).toEqual(['meetings.list']);
    expect(S.meetings).toHaveLength(0);
  });
});

describe('L1-B2 : assistant — nouvel essai après une réponse perdue', () => {
  it('réponse perdue : l’échec est incertain ; « Réessayer » relit la liste et ne recrée pas la réunion', async () => {
    S.fail.set('meetings.schedule', 'perdue');
    const first = await createStarterItems({ def, projectId: 'p1', pending: items, asked, outcomes: {}, running: { current: false } });
    expect(first).toMatchObject({ note: { ok: true }, lancement: { ok: false, uncertain: true } });
    expect(S.meetings).toHaveLength(1); // créée malgré la réponse perdue
    const retry = await createStarterItems({ def, projectId: 'p1', pending: items, asked, outcomes: first!, running: { current: false } });
    expect(retry).toEqual({ note: { ok: true }, lancement: { ok: true } });
    expect(methods()).toEqual(['items.create', 'meetings.schedule', 'meetings.list']);
    expect(S.meetings.map((m) => [m.item.title, m.item.phase])).toEqual([['Réunion de lancement', 'realisation']]);
  });

  it('panne interne sans création : la relecture ne trouve rien, la réunion part une fois de plus, dans son étape', async () => {
    S.fail.set('meetings.schedule', 'interne');
    const first = await createStarterItems({ def, projectId: 'p1', pending: [lancement], asked, outcomes: {}, running: { current: false } });
    expect(first).toMatchObject({ lancement: { ok: false, uncertain: true, message: 'Panne simulée.' } });
    const retry = await createStarterItems({ def, projectId: 'p1', pending: [lancement], asked, outcomes: first!, running: { current: false } });
    expect(retry).toEqual({ lancement: { ok: true } });
    expect(methods()).toEqual(['meetings.schedule', 'meetings.list', 'meetings.schedule']);
    expect(S.meetings.map((m) => [m.item.title, m.item.phase])).toEqual([['Réunion de lancement', 'realisation']]);
  });

  it('refus certain (droits) : pas de relecture, le nouvel essai renvoie la demande', async () => {
    S.fail.set('meetings.schedule', 'refus');
    const first = await createStarterItems({ def, projectId: 'p1', pending: [lancement], asked, outcomes: {}, running: { current: false } });
    expect(first?.lancement).toEqual({ ok: false, message: 'Refus simulé.', issues: [] });
    expect(S.meetings).toHaveLength(0);
    await createStarterItems({ def, projectId: 'p1', pending: [lancement], asked, outcomes: first!, running: { current: false } });
    expect(methods()).toEqual(['meetings.schedule', 'meetings.schedule']);
  });

  it('relecture impossible après une panne incertaine : rien n’est renvoyé, l’échec reste incertain', async () => {
    S.fail.set('meetings.schedule', 'perdue');
    const first = await createStarterItems({ def, projectId: 'p1', pending: [lancement], asked, outcomes: {}, running: { current: false } });
    S.fail.set('meetings.list', 'lecture');
    const retry = await createStarterItems({ def, projectId: 'p1', pending: [lancement], asked, outcomes: first!, running: { current: false } });
    expect(retry?.lancement).toMatchObject({ ok: false, uncertain: true });
    expect(methods()).toEqual(['meetings.schedule', 'meetings.list']);
    expect(S.meetings).toHaveLength(1);
  });
});
