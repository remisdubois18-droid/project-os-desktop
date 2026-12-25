/**
 * Relecture des réunions, reuniv-4 et reunions-13 : la liste des personnes est proposée sans empêcher un invité extérieur ; « Reprendre ces
 * noms » inscrit en une fois les noms du champ texte. Écran réel joué sans navigateur (`helpers/ecran-joue.ts`), données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { playScreen } from '../helpers/ecran-joue';

type Sent = { method: string; params: Record<string, unknown> };
const S = vi.hoisted(() => ({ sent: [] as Sent[], batches: 0, refuse: '', toasts: [] as string[], people: null as object[] | null, settled: {} as Record<string, string> }));

vi.mock('react', async (orig) => (await import('../helpers/ecran-joue')).playedReact({ ...(await orig<typeof import('react')>()), useContext: () => S.people }));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: (t: string) => S.toasts.push(t), error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/api/client', async (orig) => {
  const call = async (method: string, params: Record<string, unknown>) => {
    if (method === 'people.list')
      return { people: (S.people as { name: string; aliases?: string[] }[]).map((p, i) => ({ id: `f${i}`, name: p.name, aliases: (p.aliases ?? []).map((name) => ({ name })) })), distinct: [] };
    if (method === 'meetings.get') return { participants: [{ id: 'a', name: 'Claire Petit', role: 'Animatrice', email: 'claire.petit@exemple.fr', attendance: 'present' }] };
    if (S.refuse && params.name === S.refuse) throw new Error('Refus de l’essai.');
    S.sent.push({ method, params });
    return { id: 'x', ...params, name: S.settled[String(params.name)] ?? params.name };
  };
  return {
    ...(await orig<object>()),
    call,
    withBatch: async (fn: (c: typeof call) => Promise<unknown>) => {
      S.batches += 1;
      return fn(call);
    },
  };
});

const { Participants } = await import('../../src/renderer/features/meetings/Participants');
const { participantsToCopy } = await import('../../src/renderer/features/meetings/PreparationPanel');

const NOTED = 'Jeanne Martin, Paul Durand\n- J. Martin ; Claire Petit';
const type = { key: 'reunion', fields: [{ key: 'participants', label: 'Participants', type: 'longtext' }] };
const ctx = { project: { id: 'p1', status: 'active' }, items: [], method: { definition: { objectTypes: [type], workflows: [], phases: [], views: [] } } };
const detail = (over: Record<string, unknown> = {}) => ({
  meeting: { id: 'm1', projectId: 'p1', typeKey: 'reunion', fields: { participants: NOTED } },
  editable: { agenda: true, content: true },
  participants: [],
  ...over,
});
const open = (d: object = detail()) => playScreen(Participants, { detail: d, ctx }, []);
const inscribed = (name: string) => ({ id: name, meetingId: 'm1', name, role: null, email: null, attendance: 'unknown' });

beforeEach(() => {
  Object.assign(S, { sent: [], batches: 0, refuse: '', toasts: [], settled: {}, people: [{ name: 'Jeanne Martin', aliases: ['J. Martin'] }, { name: 'Claire Petit' }] });
});

describe('nom du participant (reuniv-4)', () => {
  const proposed = (s: ReturnType<typeof open>) => {
    const list = s.render().find((e) => e.props.id === 'meetings-part-name')!.props.list;
    const options = s.render().find((e) => e.type === 'datalist' && e.props.id === list)!;
    return (options.props.children as { props: { value: string } }[]).map((o) => o.props.value);
  };

  it('propose la liste des personnes, sans celles qui sont déjà inscrites, même sous une autre écriture', () => {
    expect(proposed(open())).toEqual(['Jeanne Martin', 'Claire Petit']);
    expect(proposed(open(detail({ participants: [inscribed('J. Martin')] })))).toEqual(['Claire Petit']);
    S.people = null;
    expect(proposed(open())).toEqual([]);
  });

  it('un invité extérieur se tape librement ; un nom réglé sur une fiche est dit', async () => {
    const s = open();
    const add = async (name: string) => {
      s.write('meetings-part-name', name);
      (s.render().find((e) => e.type === 'form')!.props.onSubmit as (e: object) => void)({ preventDefault: () => undefined });
      await s.settle();
    };
    await add('Paul Durand');
    expect(S.sent.at(-1)).toMatchObject({ method: 'meetings.addParticipant', params: { name: 'Paul Durand' } });
    expect(S.toasts).toEqual([]);
    S.settled = { 'J. Martin': 'Jeanne Martin' };
    await add('J. Martin');
    expect(S.toasts).toEqual(['Participant inscrit sous le nom de sa fiche : Jeanne Martin']);
  });
});

describe('« Reprendre ces noms » (reunions-13)', () => {
  const take = async (s: ReturnType<typeof open>) => {
    await s.click('Reprendre ces noms');
    await s.settle();
  };

  it('rien n’est repris seul ; au clic, chaque personne une fois, présence non renseignée, en un seul lot', async () => {
    const s = open();
    s.render();
    await s.settle();
    expect(S.sent).toEqual([]);
    await take(s);
    expect(S.batches).toBe(1);
    expect(S.sent).toEqual(['Jeanne Martin', 'Paul Durand', 'Claire Petit'].map((name) => ({ method: 'meetings.addParticipant', params: { meetingId: 'm1', name } })));
    expect(S.toasts).toEqual(['3 participants ajoutés']);
  });

  it('un refus : l’écran dit que personne n’a été repris', async () => {
    S.refuse = 'Paul Durand';
    const s = open();
    await take(s);
    const error = s.render().find((e) => 'error' in e.props)!.props.error as Error;
    expect(error.message).toBe('Refus de l’essai. Aucun participant n’a été repris.');
    expect(S.toasts).toEqual([]);
  });

  it('absent dès qu’un participant est inscrit, sans nom noté, ou en lecture seule', () => {
    expect(open(detail({ participants: [inscribed('Claire Petit')] })).button('Reprendre ces noms')).toBeUndefined();
    expect(open(detail({ meeting: { id: 'm1', projectId: 'p1', typeKey: 'reunion', fields: {} } })).button('Reprendre ces noms')).toBeUndefined();
    expect(open(detail({ editable: { agenda: false, content: false } })).button('Reprendre ces noms')).toBeUndefined();
  });
});

it('reprise de la réunion précédente : l’adresse électronique suit le nom et le rôle, jamais la présence', () => {
  const previous = [{ ...inscribed('Claire Petit'), role: 'Animatrice', email: 'claire.petit@exemple.fr', attendance: 'present' }, inscribed('Paul Durand')];
  expect(participantsToCopy(previous as never, [])).toEqual([{ name: 'Claire Petit', role: 'Animatrice', email: 'claire.petit@exemple.fr' }, { name: 'Paul Durand' }]);
});
