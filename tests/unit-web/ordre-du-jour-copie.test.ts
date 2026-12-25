/**
 * « Copier l'ordre du jour » : l'écran n'a pas accès au presse-papiers (D-582), l'application le refuse. La copie passe par le programme
 * principal (`shell.copyText`), et la confirmation n'est dite qu'après sa réponse.
 */
import { createElement, type ButtonHTMLAttributes } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MeetingDetail } from '../../src/core/contracts/api/meetings';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { 'data-agenda-copy'?: boolean };
const shown = vi.hoisted(() => ({ buttons: [] as ButtonProps[], calls: [] as [string, unknown][] }));
vi.mock('../../src/renderer/api/client', async (original) => ({
  ...(await original<object>()),
  call: (method: string, params: unknown) => {
    shown.calls.push([method, params]);
    return Promise.resolve(null);
  },
}));
vi.mock('../../src/renderer/components/ui', async (original) => ({
  ...(await original<object>()),
  Button: (props: ButtonProps) => {
    shown.buttons.push(props);
    return null;
  },
}));

const { AgendaEditor } = await import('../../src/renderer/features/meetings/AgendaEditor');
const { ToastProvider } = await import('../../src/renderer/components/toast');

const point = (id: string, title: string, durationMin: number) => ({ id, meetingId: 'm1', position: 0, title, itemId: null, notes: 'note de séance', uncertain: false, durationMin, updatedAt: '', updatedBy: '' });
const detail = {
  meeting: { id: 'm1', title: 'Point d’équipe' },
  date: '2026-12-24',
  hours: null,
  editable: { agenda: true, content: true },
  agenda: [point('a', 'Tour de table', 10), point('b', 'Budget', 15)],
  participants: [],
} as unknown as MeetingDetail;

beforeEach(() => {
  shown.buttons.length = 0;
  shown.calls.length = 0;
});

describe('Copier l’ordre du jour', () => {
  it('un clic donne le texte de l’ordre du jour au programme principal, sans les notes', async () => {
    renderToStaticMarkup(createElement(ToastProvider, null, createElement(AgendaEditor, { detail, ctx: { items: [], method: { definition: { objectTypes: [] } } } as never, carry: null })));
    const copy = shown.buttons.find((b) => b['data-agenda-copy']);
    expect(copy?.children).toBe('Copier l’ordre du jour');
    copy!.onClick!({} as never);
    await vi.waitFor(() => expect(shown.calls).toHaveLength(1));
    const [method, params] = shown.calls[0]!;
    expect(method).toBe('shell.copyText');
    const { text } = params as { text: string };
    expect(text).toContain('Point d’équipe');
    expect(text).toMatch(/Tour de table[\s\S]*Budget/);
    expect(text).not.toContain('note de séance');
  });

  it('aucun écran n’appelle le presse-papiers du navigateur, que l’application refuse', () => {
    const sources = import.meta.glob<string>('../../src/renderer/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });
    expect(Object.keys(sources).length).toBeGreaterThan(500);
    expect(Object.entries(sources).filter(([, s]) => /navigator\s*\??\.\s*clipboard/.test(s)).map(([f]) => f)).toEqual([]);
  });
});
