/**
 * Relecture des réunions, coupures-8 : une note privée tapée sans être enregistrée est proposée au retour, après un changement d'étape ou
 * de rubrique. Écran réel joué sans navigateur (`helpers/ecran-joue.ts`), copies gardées dans une table simulée, données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { playScreen } from '../helpers/ecran-joue';

const S = vi.hoisted(() => ({
  copies: new Map<string, { value: string; at: string }>(),
  sent: [] as object[],
  asked: [] as string[],
  privateNotes: { general: '', points: [] as { agendaId: string; text: string }[] },
}));

vi.mock('react', async (orig) => (await import('../helpers/ecran-joue')).playedReact({ ...(await orig<typeof import('react')>()), useContext: () => null }));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/components/confirm-dialog', () => ({
  askConfirm: async (q: { message: string }) => {
    S.asked.push(q.message);
    return false;
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (method: string, params: Record<string, unknown>) => {
    const key = String(params?.key);
    if (method === 'meetings.recovery') return S.copies.get(key) ?? null;
    if (method === 'meetings.privateNotes') return S.privateNotes;
    if (method === 'meetings.saveRecovery') {
      if (params.value === null) S.copies.delete(key);
      else S.copies.set(key, { value: String(params.value), at: '2027-01-12T10:00:00.000Z' });
      return null;
    }
    S.sent.push({ method, ...params });
    return {};
  },
}));

const { flushRecoveryCopiesAndWait } = await import('../../src/renderer/features/meetings/common');
const { PrivateNoteField } = await import('../../src/renderer/features/meetings/PrivateNotes');
const { AgendaEditor } = await import('../../src/renderer/features/meetings/AgendaEditor');
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined };

const TEXT = 'Rappeler le prestataire avant vendredi.';
const NONE = { general: '', points: [] };
const PLACES = [
  { name: 'note privée d’un point', agendaId: 'a1', key: 'private:a1' },
  { name: 'note privée générale', agendaId: null, key: 'private-general:m1' },
] as const;
const saved = (agendaId: string | null, text: string) => (agendaId === null ? { general: text, points: [] } : { general: '', points: [{ agendaId, text }] });

/** Ouvre la zone (`null` : note pas encore lue) et attend la lecture de la copie. */
async function open(agendaId: string | null, notes: object | null = NONE, editable = true) {
  const props = { meetingId: 'm1', agendaId, notes: notes ?? undefined, editable, idSuffix: 'x', onSaved: () => undefined };
  const s = playScreen(PrivateNoteField, props, ['PrivateNoteText', 'RecoveredBanner']);
  s.render();
  await s.settle();
  return { ...s, props };
}

beforeEach(async () => {
  await flushRecoveryCopiesAndWait();
  S.copies.clear();
  S.sent = [];
  S.asked = [];
  S.privateNotes = { general: '', points: [] };
});

describe.each(PLACES)('$name (coupures-8)', ({ agendaId, key }) => {
  it('tapée puis quittée sans enregistrer : proposée au retour, reprise, enregistrée, copie retirée', async () => {
    const first = await open(agendaId);
    first.write('meetings-private-x', TEXT);
    await flushRecoveryCopiesAndWait();
    expect(S.copies.get(key)?.value).toBe(TEXT);
    expect(S.sent).toEqual([]);

    const back = await open(agendaId);
    expect(back.value('meetings-private-x')).toBe('');
    await back.click('Reprendre la saisie');
    expect(back.value('meetings-private-x')).toBe(TEXT);
    expect(back.button('Reprendre la saisie')).toBeUndefined();
    await back.click('Enregistrer la note privée');
    await flushRecoveryCopiesAndWait();
    expect(S.sent).toEqual([{ method: 'meetings.savePrivateNotes', meetingId: 'm1', agendaId, text: TEXT }]);
    expect(S.copies.size).toBe(0);
  });

  it('abandonnée : la copie part, la note enregistrée reste', async () => {
    S.copies.set(key, { value: TEXT, at: '2027-01-12T10:00:00.000Z' });
    const s = await open(agendaId, saved(agendaId, 'Déjà notée.'));
    expect(s.value('meetings-private-x')).toBe('Déjà notée.');
    await s.click('Abandonner la saisie');
    await flushRecoveryCopiesAndWait();
    expect(s.value('meetings-private-x')).toBe('Déjà notée.');
    expect(S.copies.size).toBe(0);
  });

  it('pas encore lue : rien ne se saisit ni ne se compare ; lecture seule : aucun geste proposé', async () => {
    S.copies.set(key, { value: TEXT, at: '2027-01-12T10:00:00.000Z' });
    const waiting = await open(agendaId, null);
    expect(waiting.render().find((e) => e.type === 'textarea')?.props.disabled).toBe(true);
    expect(waiting.button('Reprendre la saisie')).toBeUndefined();
    const read = await open(agendaId, NONE, false);
    expect(read.button('Reprendre la saisie')).toBeUndefined();
    await flushRecoveryCopiesAndWait();
    expect(S.copies.get(key)?.value).toBe(TEXT);
  });
});

it('la note privée effacée en n’y laissant que des espaces est enregistrée : plus rien à enregistrer', async () => {
  const s = await open('a1', saved('a1', 'Déjà notée.'));
  s.write('meetings-private-x', '  ');
  await s.click('Enregistrer la note privée');
  s.props.notes = NONE;
  expect(s.button('Enregistrer la note privée')?.props.disabled).toBe(true);
});

it('retirer un point dit que sa note privée pas encore enregistrée sera perdue', async () => {
  S.copies.set('private:a', { value: TEXT, at: '2027-01-12T10:00:00.000Z' });
  const detail = {
    meeting: { id: 'm1', projectId: 'p1', ref: 'R-1', title: 'Comité', typeKey: 'reunion', fields: {} },
    date: null,
    hours: null,
    editable: { agenda: true, content: true },
    agenda: [{ id: 'a', meetingId: 'm1', position: 1, title: 'Budget', itemId: null, notes: '', uncertain: false }],
    participants: [],
    proposals: [],
  };
  const ctx = { project: { id: 'p1', status: 'active' }, items: [], method: { definition: { objectTypes: [], workflows: [], phases: [], views: [] } } };
  const s = playScreen(AgendaEditor, { detail, ctx, carry: null }, []);
  const remove = s.render().find((e) => e.props['aria-label'] === 'Retirer le point « Budget »')!;
  (remove.props.onClick as () => void)();
  for (let i = 0; i < 5; i++) await s.settle();
  expect(S.asked).toHaveLength(1);
  expect(S.asked[0]).toContain('votre note privée');
});
