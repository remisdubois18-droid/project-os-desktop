/**
 * Relecture des réunions, coupures-1 : une saisie retrouvée reste récupérable tant que la personne n'a pas répondu au bandeau, même si
 * elle retape, enregistre, change d'étape ou si l'application s'arrête. Écrans réels joués sans navigateur (`helpers/ecran-joue.ts`),
 * copies de secours gardées dans une table simulée, données fictives.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { playScreen } from '../helpers/ecran-joue';

const S = vi.hoisted(() => ({ copies: new Map<string, { value: string; at: string }>(), sent: [] as { method: string; params: Record<string, unknown> }[], hold: null as Promise<void> | null }));

vi.mock('react', async (orig) => {
  const played = (await import('../helpers/ecran-joue')).playedReact(await orig<typeof import('react')>());
  return { ...played, useLayoutEffect: played.useEffect };
});
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (method: string, params: Record<string, unknown>) => {
    const key = String(params?.key);
    if (method === 'meetings.recovery') {
      const copy = S.copies.get(key) ?? null;
      await S.hold;
      return copy;
    }
    if (method === 'meetings.saveRecovery') {
      if (params.value === null) S.copies.delete(key);
      else S.copies.set(key, { value: String(params.value), at: '2027-01-12T10:00:00.000Z' });
      return null;
    }
    S.sent.push({ method, params });
    if (method === 'meetings.saveMinutesDraft') {
      const { sections } = params as { sections: { key: string; body: string }[] };
      return { rev: 2, sections: [{ key: 'faits', kind: 'facts', title: 'Faits', body: sections[0]!.body }] };
    }
    return {};
  },
}));
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: undefined, failed: false, error: null, loading: false, reload: () => undefined }) }));

const { flushRecoveryCopiesAndWait, joinTyping } = await import('../../src/renderer/features/meetings/common');
const { SessionPanel } = await import('../../src/renderer/features/meetings/SessionPanel');
const { MinutesPanel } = await import('../../src/renderer/features/meetings/MinutesPanel');
const { EMPTY_SECTION } = await import('../../src/core/meetings/minutes');
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined };

const FIRST = 'Remarque importante du directeur.';
const SECOND = 'Suite de la discussion.';

const point = { id: 'pt1', meetingId: 'm1', position: 1, title: 'Budget', itemId: null, notes: '', uncertain: false };
const detail = (over: Record<string, unknown> = {}) => ({
  meeting: { id: 'm1', projectId: 'p1', ref: 'R-1', title: 'Comité', typeKey: 'reunion', fields: {} },
  meetingType: { key: 'point', label: 'Point', sections: [] },
  date: '2027-01-12',
  category: 'todo',
  hours: null,
  editable: { agenda: true, content: true },
  participants: [],
  agenda: [point],
  proposals: [],
  attachments: [],
  minutesVersions: [],
  minutesDraft: {
    meetingId: 'm1',
    rev: 1,
    generatedAt: '2027-01-12T09:00:00.000Z',
    updatedAt: '2027-01-12T09:00:00.000Z',
    updatedBy: 'Camille',
    sections: [{ key: 'faits', kind: 'facts', title: 'Faits', body: EMPTY_SECTION }],
  },
  generalNotes: '',
  ...over,
});
const ctx = { project: { id: 'p1', status: 'active' }, items: [], method: { definition: { objectTypes: [], workflows: [], phases: [] } } };

/** Les trois saisies gardées par une copie de secours : où taper, avec quel geste enregistrer, quelle copie. */
const PLACES = [
  { name: 'notes générales', field: 'meetings-general-notes', key: 'general:m1', save: 'Enregistrer les notes générales', saved: (text: string) => detail({ generalNotes: text }) },
  { name: 'notes d’un point', field: 'meetings-notes-pt1', key: 'notes:pt1', save: 'Enregistrer les notes', saved: (text: string) => detail({ agenda: [{ ...point, notes: text }] }) },
  {
    name: 'section du compte rendu',
    field: 'meetings-min-faits',
    key: 'minutes:m1',
    save: 'Enregistrer les corrections',
    saved: (text: string) => detail({ minutesDraft: { ...detail().minutesDraft, rev: 2, sections: [{ key: 'faits', kind: 'facts', title: 'Faits', body: text }] } }),
  },
] as const;

/** Ouvre l'étape et attend la lecture de la copie de secours. */
async function open(p: (typeof PLACES)[number], d: object = detail()) {
  const s =
    p.key === 'minutes:m1'
      ? playScreen(MinutesPanel, { detail: d }, ['DraftEditor', 'RecoveredBanner', 'FormField'])
      : // Le point et les notes générales ont chacun leur composant ; la console rend les points par ses enfants.
        playScreen(SessionPanel, { detail: d, ctx }, [p.key === 'general:m1' ? 'GeneralNotes' : 'SessionConsole', 'PointNotes', 'NoteArea', 'RecoveredBanner']);
  s.render();
  await s.settle();
  return s;
}
const leave = () => flushRecoveryCopiesAndWait();
const waiting = (s: { button: (t: string) => unknown }) => s.button('Reprendre la saisie') !== undefined;

beforeEach(async () => {
  // Une copie encore en attente d'un essai précédent part avant que la table soit vidée.
  S.hold = null;
  await leave();
  S.copies.clear();
  S.sent.length = 0;
});

describe.each(PLACES)('$name : la saisie retrouvée n’est jamais effacée sans réponse (coupures-1)', (p) => {
  const typeThenLeave = async (text: string) => {
    const s = await open(p);
    s.write(p.field, text);
    await leave();
    return s;
  };

  it('retaper sans répondre, sortir, revenir : les deux saisies sont reprises, dans l’ordre', async () => {
    await typeThenLeave(FIRST);
    const again = await typeThenLeave(SECOND);
    expect(waiting(again)).toBe(true);
    const back = await open(p);
    expect(back.value(p.field)).toBe('');
    await back.click('Reprendre la saisie');
    expect(back.value(p.field)).toBe(`${FIRST}\n${SECOND}`);
    expect(waiting(back)).toBe(false);
  });

  it('reprendre après avoir retapé, sans sortir : ce qui est à l’écran reste', async () => {
    await typeThenLeave(FIRST);
    const s = await open(p);
    s.write(p.field, SECOND);
    await s.click('Reprendre la saisie');
    expect(s.value(p.field)).toBe(`${FIRST}\n${SECOND}`);
  });

  it('la même frappe revient : aucun doublon, même suivie d’une suite', async () => {
    await typeThenLeave(FIRST);
    await typeThenLeave(FIRST);
    const s = await open(p);
    s.write(p.field, `${FIRST} ${SECOND}`);
    await leave();
    const back = await open(p);
    await back.click('Reprendre la saisie');
    expect(back.value(p.field)).toBe(`${FIRST} ${SECOND}`);
  });

  it('abandonner : seule l’ancienne saisie part, ce qui vient d’être tapé garde sa copie', async () => {
    await typeThenLeave(FIRST);
    const s = await open(p);
    s.write(p.field, SECOND);
    await s.click('Abandonner la saisie');
    await leave();
    expect(s.value(p.field)).toBe(SECOND);
    expect(S.copies.get(p.key)!.value).toContain(SECOND);
    expect(S.copies.get(p.key)!.value).not.toContain(FIRST);
    // Tout effacer : plus rien à garder.
    s.write(p.field, '');
    await leave();
    expect(S.copies.size).toBe(0);
  });

  it('effacer ce qu’on a retapé : l’ancienne saisie reste proposée, seule', async () => {
    await typeThenLeave(FIRST);
    const s = await open(p);
    s.write(p.field, SECOND);
    s.write(p.field, '');
    await leave();
    const back = await open(p);
    await back.click('Reprendre la saisie');
    expect(back.value(p.field)).toBe(FIRST);
  });

  it('enregistrer la nouvelle saisie sans répondre : l’ancienne reste proposée, et la reprendre garde le texte enregistré', async () => {
    await typeThenLeave(FIRST);
    const s = await open(p);
    s.write(p.field, SECOND);
    await s.click(p.save);
    await leave();
    expect(S.sent.some((c) => JSON.stringify(c.params).includes(SECOND))).toBe(true);
    const back = await open(p, p.saved(SECOND));
    expect(back.value(p.field)).toBe(SECOND);
    await back.click('Reprendre la saisie');
    expect(back.value(p.field)).toBe(`${FIRST}\n${SECOND}`);
  });

  it('frappe commencée pendant la lecture de la copie : l’ancienne saisie n’est pas écrasée', async () => {
    await typeThenLeave(FIRST);
    let release = () => undefined as void;
    S.hold = new Promise((r) => (release = r));
    const s = await open(p);
    s.write(p.field, SECOND);
    const left = leave();
    release();
    await left;
    await s.settle();
    await leave();
    expect(waiting(s)).toBe(true);
    const back = await open(p);
    await back.click('Reprendre la saisie');
    expect(back.value(p.field)).toBe(`${FIRST}\n${SECOND}`);
  });

  it('frappe commencée puis effacée pendant la lecture : la saisie retrouvée garde sa copie', async () => {
    await typeThenLeave(FIRST);
    let release = () => undefined as void;
    S.hold = new Promise((r) => (release = r));
    const s = await open(p);
    s.write(p.field, 'S');
    s.write(p.field, '');
    release();
    await s.settle();
    await leave();
    const back = await open(p);
    await back.click('Reprendre la saisie');
    expect(back.value(p.field)).toBe(FIRST);
  });

  it('rien d’autre que la saisie retrouvée : elle est reprise telle quelle, puis enregistrée, et ne revient plus', async () => {
    await typeThenLeave(FIRST);
    const s = await open(p);
    await s.click('Reprendre la saisie');
    expect(s.value(p.field)).toBe(FIRST);
    await s.click(p.save);
    await leave();
    expect(S.copies.size).toBe(0);
  });
});

describe('réunir deux saisies d’un même texte', () => {
  it('rien de nouveau, même texte, ou l’un continue l’autre : le plus complet, sans doublon', () => {
    expect(joinTyping('Acté', 'Acté. Voir Léa', 'Acté')).toBe('Acté. Voir Léa');
    expect(joinTyping('', 'Voir Léa', 'Voir Léa')).toBe('Voir Léa');
    expect(joinTyping('', 'Voir Léa', 'Voir Léa et Karim')).toBe('Voir Léa et Karim');
    expect(joinTyping('', 'Voir Léa et Karim', 'Voir Léa')).toBe('Voir Léa et Karim');
  });

  it('un mot qui commence pareil n’est pas une suite : les deux restent', () => {
    expect(joinTyping('', 'Non', 'Nonobstant')).toBe('Non\nNonobstant');
    expect(joinTyping('100', '100 euros', '1000')).toBe('100 euros\n1000');
  });

  it('texte déjà enregistré : il n’est pas répété', () => {
    expect(joinTyping('Acté.', 'Acté. Voir Léa', 'Acté. Voir Karim')).toBe('Acté. Voir Léa\nVoir Karim');
    expect(joinTyping('Un\nDeux\nTrois', 'Un, corrigé\nDeux\nTrois', 'Un\nDeux\nTrois\nQuatre')).toBe('Un, corrigé\nDeux\nTrois\nQuatre');
  });

  it('même ligne corrigée de deux façons : les deux textes entiers', () => {
    expect(joinTyping('Budget 100', 'Budget 200', 'Budget 300')).toBe('Budget 200\nBudget 300');
  });
});
