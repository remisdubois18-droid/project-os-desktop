/**
 * Relecture des réunions, ordre du jour et pièces jointes, sans navigateur : les boutons du rendu statique sont retenus avec leur geste.
 * - reunions-1 : « Copier l’ordre du jour » passe par le processus principal et donne le lieu de la fiche ;
 * - reunions-3 : retirer un point qui porte quelque chose, ou une pièce jointe, demande d'abord une confirmation qui dit ce qui se perd.
 */
import { createElement as h, type ComponentProps, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConfirmRequest } from '../../src/renderer/components/confirm-dialog';

(globalThis as unknown as { window: object }).window = {};

const calls: { method: string; params: unknown }[] = [];
const answers: Record<string, unknown> = {};
vi.mock('../../src/renderer/api/client', () => ({
  ApiError: class extends Error {},
  toApiError: (e: unknown) => e,
  hasBridge: () => false,
  onAppEvent: () => () => undefined,
  call: async (method: string, params: unknown) => {
    calls.push({ method, params });
    const a = answers[method];
    if (a instanceof Error) throw a;
    return a ?? null;
  },
}));
const asked: ConfirmRequest[] = [];
let answer = false;
vi.mock('../../src/renderer/components/confirm-dialog', () => ({
  askConfirm: async (r: ConfirmRequest) => {
    asked.push(r);
    return answer;
  },
}));
/** Gestes des boutons rendus, par nom dit (`aria-label`, sinon texte). */
const gestures = new Map<string, () => void>();
vi.mock('../../src/renderer/components/ui', async (orig) => {
  const real = await orig<typeof import('../../src/renderer/components/ui')>();
  return {
    ...real,
    Button: (p: ComponentProps<typeof real.Button>) => {
      gestures.set(p['aria-label'] ?? String(p.children), () => p.onClick?.({} as never));
      return real.Button(p);
    },
  };
});

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { AgendaEditor } = await import('../../src/renderer/features/meetings/AgendaEditor');
const { SessionPanel } = await import('../../src/renderer/features/meetings/SessionPanel');
const { simpleMethod } = await import('../../src/core/methods/builtin/simple');

const render = (el: ReactElement) => renderToStaticMarkup(h(ToastProvider, null, el));
const settle = () => new Promise((r) => setTimeout(r, 0));
const press = async (name: string) => {
  expect([...gestures.keys()]).toContain(name);
  gestures.get(name)!();
  await settle();
  await settle();
};
const methods = () => calls.map((c) => c.method);

const point = (id: string, over: Record<string, unknown> = {}) => ({ id, meetingId: 'm1', position: 1, title: id, itemId: null, notes: '', uncertain: false, updatedAt: '', updatedBy: '', ...over });
const detail = (over: Record<string, unknown> = {}) =>
  ({
    meeting: { id: 'm1', projectId: 'p1', ref: 'R-1', title: 'Comité', typeKey: 'reunion', fields: { lieu: ' Salle 2 ' } },
    date: '2027-01-12',
    category: 'todo',
    hours: null,
    editable: { agenda: true, content: true },
    participants: [],
    agenda: [point('Budget'), point('Planning', { position: 2 })],
    proposals: [],
    attachments: [],
    generalNotes: '',
    modality: null,
    accessLink: null,
    ...over,
  }) as never;
const ctx = { project: { id: 'p1', status: 'active' }, items: [], method: { definition: simpleMethod }, openItem: () => undefined } as never;
const editor = (over: Record<string, unknown> = {}) => render(h(AgendaEditor, { detail: detail(over), ctx, carry: null }));

beforeEach(() => {
  calls.length = 0;
  asked.length = 0;
  gestures.clear();
  answer = false;
  for (const k of Object.keys(answers)) delete answers[k];
  answers['meetings.privateNotes'] = { general: '', points: [] };
});

describe('copier l’ordre du jour (reunions-1)', () => {
  it('le remet au presse-papiers par le processus principal, avec le lieu de la fiche', async () => {
    editor();
    await press('Copier l’ordre du jour');
    expect(calls).toEqual([{ method: 'shell.copyText', params: { text: expect.stringMatching(/^Ordre du jour : Comité\n.*12 janvier 2027\nSalle 2\n\n1\. Budget\n2\. Planning/) } }]);
  });

  it('sans lieu, aucune ligne vide à sa place', async () => {
    editor({ meeting: { id: 'm1', projectId: 'p1', ref: 'R-1', title: 'Comité', typeKey: 'reunion', fields: {} } });
    await press('Copier l’ordre du jour');
    expect((calls[0]!.params as { text: string }).text).toMatch(/2027\n\n1\. Budget/);
  });
});

describe('retirer un point de l’ordre du jour (reunions-3)', () => {
  const REMOVE = 'Retirer le point « Budget »';

  it('sans rien à perdre : retiré tout de suite', async () => {
    editor();
    await press(REMOVE);
    expect(asked).toEqual([]);
    expect(calls.at(-1)).toEqual({ method: 'meetings.removeAgendaPoint', params: { id: 'Budget' } });
  });

  it('avec des notes : dit ce qui se perd ; « Garder » ne retire rien', async () => {
    editor({ agenda: [point('Budget', { notes: 'Voté à l’unanimité' })] });
    await press(REMOVE);
    expect(asked).toHaveLength(1);
    expect(asked[0]!.message).toContain('ses notes');
    expect(asked[0]!.message).not.toContain('note privée');
    expect(methods()).not.toContain('meetings.removeAgendaPoint');
    answer = true;
    await press(REMOVE);
    expect(calls.at(-1)).toEqual({ method: 'meetings.removeAgendaPoint', params: { id: 'Budget' } });
  });

  it('avec une note privée, sans en montrer le texte', async () => {
    answers['meetings.privateNotes'] = { general: 'autre', points: [{ agendaId: 'Budget', text: 'Secret' }] };
    editor();
    await press(REMOVE);
    expect(asked[0]!.message).toContain('votre note privée');
    expect(asked[0]!.message).not.toContain('Secret');
    expect(methods()).not.toContain('meetings.removeAgendaPoint');
  });

  it('avec des notes tapées en séance et pas encore enregistrées', async () => {
    answers['meetings.recovery'] = { value: 'Brouillon de séance', at: '2027-01-12T10:00:00.000Z' };
    editor();
    await press(REMOVE);
    expect(calls).toContainEqual({ method: 'meetings.recovery', params: { key: 'notes:Budget' } });
    expect(asked[0]!.message).toContain('pas encore enregistrées');
    expect(methods()).not.toContain('meetings.removeAgendaPoint');
  });

  it('avec une proposition : dit qu’elle est gardée', async () => {
    editor({
      proposals: [
        { agendaId: 'Budget', proposal: { id: 'x' } },
        { agendaId: 'Planning', proposal: { id: 'y' } },
      ],
    });
    await press(REMOVE);
    expect(asked[0]!.message).toContain('Une proposition');
    expect(asked[0]!.message).toContain('gardée');
    expect(asked[0]!.message).not.toContain('effacé');
    expect(methods()).not.toContain('meetings.removeAgendaPoint');
  });

  it('note privée illisible : rien n’est retiré', async () => {
    answers['meetings.privateNotes'] = new Error('lecture impossible');
    editor();
    await press(REMOVE);
    expect(asked).toEqual([]);
    expect(methods()).not.toContain('meetings.removeAgendaPoint');
  });
});

describe('retirer une pièce jointe (reunions-3)', () => {
  const file = {
    id: 'a1',
    meetingId: 'm1',
    fileName: 'budget.pdf',
    size: 12,
    addedBy: 'Camille',
    addedAt: '2027-01-12T10:00:00.000Z',
    absolutePath: '/espace/files/a1-budget.pdf',
    file: { state: 'available' },
  };
  const session = (over: Record<string, unknown> = {}) => render(h(SessionPanel, { detail: detail({ attachments: [{ ...file, ...over }] }), ctx }));

  it('demande toujours, et ne retire qu’après l’accord', async () => {
    session();
    await press('Retirer budget.pdf');
    expect(asked).toHaveLength(1);
    expect(asked[0]!.message).toContain('budget.pdf');
    expect(methods()).not.toContain('meetings.removeAttachment');
    answer = true;
    await press('Retirer budget.pdf');
    expect(calls.at(-1)).toEqual({ method: 'meetings.removeAttachment', params: { id: 'a1' } });
  });

  it('fichier modifié dans le dossier du projet : dit qu’il y reste, au lieu d’annoncer sa suppression', async () => {
    session({ absolutePath: '/projet/budget.pdf', file: { state: 'modified' } });
    await press('Retirer budget.pdf');
    expect(asked[0]!.message).toContain('il reste dans le dossier du projet');
    expect(asked[0]!.message).not.toContain('supprimée');
  });
});
