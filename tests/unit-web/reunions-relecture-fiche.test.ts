/**
 * Relecture des réunions : l'écran de la réunion et sa fiche disent la même chose (rendu statique, données fictives).
 * - reunions-7 : présence de départ d'un participant ajouté, « Non renseignée » en préparation, « Présent » pendant la tenue ;
 * - reunions-13 : lieu et participants notés dans la fiche montrés à l'écran de la réunion ;
 * - reunions-17 : une réunion passée ne commence pas sa ligne par une virgule.
 */
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { services_2_4_0 } from '../../src/core/methods/library/services-2.4.0';

vi.mock('../../src/renderer/features/registry', () => ({ openedBy: () => null, meetingPanels: () => [], meetingPreparationPanels: () => [] }));
(globalThis as unknown as { window: object }).window = {};

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { PreparationPanel } = await import('../../src/renderer/features/meetings/PreparationPanel');
const { SessionPanel } = await import('../../src/renderer/features/meetings/SessionPanel');
const { MeetingContent } = await import('../../src/renderer/features/meetings/MeetingView');
const { PlaceForm } = await import('../../src/renderer/features/meetings/BeforeSession');
const { MeetingRow } = await import('../../src/renderer/features/meetings/MeetingsTab');

const render = (el: ReactElement) => renderToStaticMarkup(h(ToastProvider, null, el));
const strip = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

const detail = (over: Record<string, unknown> = {}, fields: Record<string, unknown> = {}) =>
  ({
    meeting: { id: 'm1', projectId: 'p1', ref: 'R-1', title: 'Comité', typeKey: 'reunion', state: 'planifiee', rev: 3, fields: { date_reunion: '2027-01-12', ...fields } },
    meetingType: { key: 'x', label: 'Comité', sections: [] },
    date: '2027-01-12',
    category: 'todo',
    hours: null,
    editable: { agenda: true, content: true },
    participants: [],
    agenda: [],
    proposals: [],
    produced: [],
    attachments: [],
    generalNotes: '',
    minutesDraft: null,
    minutesVersions: [],
    modality: null,
    accessLink: null,
    ...over,
  }) as never;
const ctxOf = (definition: MethodDefinition = services_2_4_0, project: Record<string, unknown> = {}) =>
  ({ project: { id: 'p1', status: 'active', ...project }, items: [], method: { definition }, openItem: () => undefined }) as never;
const without = (key: string): MethodDefinition => ({ ...services_2_4_0, objectTypes: services_2_4_0.objectTypes.map((t) => ({ ...t, fields: t.fields.filter((f) => f.key !== key) })) });

/** Valeur choisie de la liste « Présence » du formulaire d'ajout. */
const startAttendance = (html: string) => /<select id="meetings-part-att">.*?<option value="(\w+)" selected="">/s.exec(html)?.[1];

describe('présence d’un participant ajouté (reunions-7)', () => {
  it('en préparation, personne n’est encore présent', () => {
    expect(startAttendance(render(h(PreparationPanel, { detail: detail(), ctx: ctxOf() })))).toBe('unknown');
  });
  it('pendant la tenue, « Présent » est proposé', () => {
    expect(startAttendance(render(h(SessionPanel, { detail: detail(), ctx: ctxOf() })))).toBe('present');
  });
});

describe('lieu de la fiche (reunions-13)', () => {
  const place = (html: string) => /<div data-before-place[^>]*>.*?<\/div>/s.exec(html)?.[0] ?? null;

  it('se voit et se modifie dans « Horaire et lieu »', () => {
    const html = place(render(h(PreparationPanel, { detail: detail({}, { lieu: 'Salle 2' }), ctx: ctxOf() })));
    expect(html).toContain('Salle 2');
    expect(html).toContain('Modifier le lieu');
  });
  it('vide, le dit ; en lecture, ne se modifie pas', () => {
    expect(place(render(h(PreparationPanel, { detail: detail(), ctx: ctxOf() })))).toContain('Aucun lieu indiqué.');
    for (const html of [
      render(h(PreparationPanel, { detail: detail({ editable: { agenda: false, content: false } }), ctx: ctxOf() })),
      render(h(PreparationPanel, { detail: detail(), ctx: ctxOf(services_2_4_0, { teamRights: { owner: false, rights: { reunions: 'read' } } }) })),
    ])
      expect(place(html)).not.toContain('Modifier le lieu');
  });
  it('un type sans ce champ n’a rien de plus', () => {
    expect(place(render(h(PreparationPanel, { detail: detail(), ctx: ctxOf(without('lieu')) })))).toBeNull();
  });
  it('la saisie reprend la valeur de la fiche et son étiquette', () => {
    const field = services_2_4_0.objectTypes.find((t) => t.key === 'reunion')!.fields.find((f) => f.key === 'lieu')!;
    const html = render(h(PlaceForm, { meeting: (detail({}, { lieu: 'Salle 2' }) as { meeting: never }).meeting, field, onDone: () => undefined }));
    const id = /<label for="([^"]+)">Lieu<\/label>/.exec(html)?.[1];
    expect(html).toMatch(new RegExp(`<input id="${id}"[^>]*value="Salle 2"`));
  });
});

describe('participants notés dans la fiche (reunions-13)', () => {
  const noted = { participants: 'Nadia Benali, Thomas Girard' };
  it('montrés tant que la liste est vide, en préparation comme en tenue', () => {
    for (const panel of [PreparationPanel, SessionPanel]) {
      const text = strip(render(h(panel, { detail: detail({}, noted), ctx: ctxOf() })));
      expect(text).toContain('Notés dans la fiche : Nadia Benali, Thomas Girard');
      expect(text).not.toContain('Aucun participant');
    }
  });
  it('cachés dès que la liste a quelqu’un', () => {
    const people = [{ id: 'x', meetingId: 'm1', position: 1, name: 'Alex', role: null, attendance: 'present', email: null }];
    expect(strip(render(h(SessionPanel, { detail: detail({ participants: people }, noted), ctx: ctxOf() })))).not.toContain('Nadia Benali');
  });
  it('l’en-tête ne dit pas « Aucun participant »', () => {
    const header = (fields: Record<string, unknown>) => /<header.*?<\/header>/s.exec(render(h(MeetingContent, { detail: detail({}, fields), ctx: ctxOf(), types: [], reload: () => undefined })))![0];
    expect(header(noted)).not.toContain('Aucun participant');
    expect(header(noted)).toContain('Participants notés dans la fiche');
    expect(header({})).toContain('Aucun participant');
  });
});

describe('ligne d’une réunion (reunions-17)', () => {
  const row = (date: string | null, hours: unknown = { start: '09:00', end: '10:00', timeZone: 'Europe/Paris' }) => {
    const m = {
      item: { id: 'm1', ref: 'R-1', title: 'Point', typeKey: 'reunion', state: 'planifiee' },
      date,
      hours,
      meetingTypeLabel: 'Réunion',
      pendingProposals: 0,
      seriesId: null,
      minutesVersion: null,
    };
    const html = render(h(MeetingRow, { m: m as never, ctx: ctxOf(), selected: false, onSelect: () => undefined, today: '2027-01-12' }));
    const meta = /<span class="meetings-row-meta small">(.*?)<\/span><span class="(?:badge|state)/s.exec(html)![1]!;
    /** Ce qui se voit : sans les textes réservés aux lecteurs d'écran. */
    return { seen: strip(meta.replace(/<span class="sr-only">[^<]*<\/span>/g, '')).trim(), read: strip(meta).trim() };
  };
  it('passée : commence par l’heure, et se lit toujours séparée de la date', () => {
    expect(row('2027-01-05').seen).toMatch(/^09/);
    expect(row('2027-01-05').read).toMatch(/^05\/01\/2027 , 09/);
  });
  it('à venir ou sans date : la virgule sépare toujours ce qui précède', () => {
    expect(row('2027-01-13').seen).toMatch(/^Demain , 09/);
    expect(row(null).seen).toMatch(/^Sans date , 09/);
  });
});
