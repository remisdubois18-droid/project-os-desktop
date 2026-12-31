/** D-1400, relecture du 30/12 : un texte enregistré n'est jamais annoncé comme une saisie perdue, même si le bandeau a relu sa liste entre-temps. */
import { afterEach, expect, it, vi } from 'vitest';

interface Copy {
  id: string;
}
const store = vi.hoisted(() => ({ copies: [] as Copy[] }));
vi.mock('react', async (original) => {
  const played = (await import('../helpers/ecran-joue')).playedReact((await original()) as object);
  return { ...played, useSyncExternalStore: (_: unknown, get: () => unknown) => get(), useContext: () => null };
});
vi.mock('../../src/renderer/api/client', async (original) => ({
  ...((await original()) as object),
  onAppEvent: () => () => undefined,
  call: (method: string, p?: Copy) => {
    if (method === 'ui.discardUnsaved') store.copies = store.copies.filter((c) => c.id !== p!.id);
    return Promise.resolve(method === 'ui.unsaved' ? store.copies.map((c) => ({ ...c })) : []);
  },
}));
vi.mock('../../src/renderer/components/typing-shelter', async (original) => ({ ...((await original()) as object), installTypingShelter: () => () => undefined }));
vi.mock('../../src/renderer/components/confirm-dialog', async (original) => ({ ...((await original()) as object), askConfirm: () => Promise.resolve(true) }));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));

import { NET_PACE, TypingNet } from '../../src/renderer/components/typing-net';
import { LockingBanner } from '../../src/renderer/features/locking/LockingBanner';
import { playScreen } from '../helpers/ecran-joue';

const pace = { ...NET_PACE };
afterEach(() => void Object.assign(NET_PACE, pace));

it('texte recollé après une panne, puis enregistré : le bandeau ne le propose pas', async () => {
  Object.assign(NET_PACE, { ms: 10, settledMs: 5 });
  const copy = (id: string, value: string) => ({ id, place: 'Fiche', route: null, about: null, fields: [{ label: 'Description', value }], at: '2026-12-30T10:00:00.000Z', authorKnown: true, running: true });
  store.copies = [copy('avant-panne', 'texte d’avant la panne')];
  const screen = playScreen(LockingBanner, {}, ['LockingBanner', 'Recovered']);
  const shown = () => screen.render().filter((e) => 'data-unsaved-copy' in e.props).length;
  const settle = async () => {
    for (let i = 0; i < 4; i++) {
      screen.render();
      await new Promise((r) => setTimeout(r, 15));
    }
  };
  await settle();
  expect(shown()).toBe(1);

  let waiting = [{ key: {}, about: null, typed: true, fields: [{ label: 'Description', value: 'texte recollé' }] }];
  const net = new TypingNet({
    waiting: () => waiting,
    keep: (id, fields) => {
      store.copies = [...store.copies.filter((c) => c.id !== (id ?? 'en-cours')), copy(id ?? 'en-cours', fields[0]!.value!)];
      return Promise.resolve(id ?? 'en-cours');
    },
    discard: (id) => Promise.resolve(void (store.copies = store.copies.filter((c) => c.id !== id))),
    left: () => undefined,
  });
  net.touched();
  await settle();
  expect(store.copies.map((c) => c.id)).toEqual(['avant-panne', 'en-cours']);
  // L'ancienne saisie est supprimée : le bandeau relit la liste, copie en cours comprise.
  await screen.click('Supprimer cette saisie');
  await settle();
  // Le texte est enregistré : sa copie part, et le bandeau se redessine sur la liste d'avant.
  waiting = [];
  net.settled();
  await settle();
  expect(store.copies).toEqual([]);
  expect(shown()).toBe(0);
});
