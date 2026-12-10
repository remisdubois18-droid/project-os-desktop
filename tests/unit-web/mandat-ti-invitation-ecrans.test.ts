/**
 * Mandat D-288, tranche ti-invitation — écrans, sans navigateur (rendu statique, client simulé, données fictives) :
 * - « Avant la séance » : plateforme reconnue d'après le lien, capacités « à qualifier » ou « sans source », message à copier
 *   pour l'hôte (sans le lien ni son code) ; bloc absent pour une réunion en salle sans lien (comportement existant inchangé) ;
 * - dialogue « Planifier une réunion » : lecture du fichier choisi (taille contrôlée avant lecture, refus nommé), résumé de
 *   l'invitation ; aucun « (s) », « Project OS » en deux mots.
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup as renderBare } from 'react-dom/server';
import type { ReactElement } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/renderer/api/client', async () =>
  (await import('../helpers/client-pin-mock')).withPinned({
    ApiError: class extends Error {},
    toApiError: (e: unknown) => e,
    hasBridge: () => false,
    call: vi.fn(async () => undefined),
    onAppEvent: () => () => undefined,
  }),
);
vi.mock('../../src/renderer/api/hooks', () => ({ useQuery: () => ({ data: undefined, error: null, loading: false, reload: () => undefined }) }));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const render = (el: ReactElement) => renderBare(h(ToastProvider, null, el));
const { BeforeSessionView, HOST_TEXTS, platformSentence } = await import('../../src/renderer/features/meetings/BeforeSession');
const { invitationSummary, readInvitationFile } = await import('../../src/renderer/features/meetings/MeetingsTab');
const { INVITATION_MAX_BYTES, INVITATION_REFUSALS } = await import('../../src/core/meetings/invitation');

const strip = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '\'').replace(/&quot;/g, '"').replace(/&#x2F;/g, '/').replace(/\s+/g, ' ');
const TEAMS = 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_COPILFICTIF%40thread.v2/0?context=fictif';
const detail = (over: Record<string, unknown> = {}) =>
  ({
    meeting: { id: 'm1', projectId: 'p1', ref: 'R-1', title: 'COPIL du partenaire', typeKey: 'reunion' },
    date: '2027-01-12',
    editable: { agenda: true, content: true },
    participants: [],
    agenda: [],
    attachments: [],
    modality: 'remote',
    accessLink: TEAMS,
    ...over,
  }) as never;
const view = (over: Record<string, unknown> = {}) => render(h(BeforeSessionView, { detail: detail(over), source: null, panels: null }));
const file = (text: string, size = new TextEncoder().encode(text).length) => ({ size, text: async () => text });

describe('« Avant la séance » : plateforme et compte rendu de l’hôte (TI-Autre, TI-5)', () => {
  it('Teams : plateforme reconnue, trois capacités « à qualifier », message à copier sans le lien', () => {
    const html = view();
    const text = strip(html);
    expect(text).toContain(HOST_TEXTS.title);
    expect(text).toContain('Plateforme reconnue d’après le lien : Microsoft Teams.');
    expect(html.match(/data-capability-state="to_qualify"/g)?.length).toBe(3);
    expect(text).toContain('à qualifier');
    expect(html).toMatch(/<textarea[^>]*data-host-message/);
    expect(text).toContain('« COPIL du partenaire » du 12/01/2027 que vous organisez sur Microsoft Teams');
    expect(html).toMatch(/<button[^>]*data-host-copy[^>]*>Copier le message<\/button>/);
    expect(text).toContain(HOST_TEXTS.noWrite);
    expect(html).not.toContain('COPILFICTIF');
    expect(text).not.toContain('(s)');
  });

  it('autre plateforme : « sans source » ; à distance sans lien : plateforme inconnue', () => {
    const other = view({ accessLink: 'https://visio.partenaire.example.invalid/salle' });
    expect(other.match(/data-capability-state="no_source"/g)?.length).toBe(3);
    expect(strip(other)).toContain('Plateforme non reconnue d’après le lien : Autre plateforme.');
    expect(strip(view({ accessLink: null }))).toContain(platformSentence(null));
  });

  it('réunion en salle sans lien, ou existante (« Non précisé ») : aucun bloc de l’hôte', () => {
    expect(view({ modality: 'room', accessLink: null })).not.toContain('data-host-platform');
    expect(view({ modality: null, accessLink: null })).not.toContain('data-host-platform');
  });
});

describe('dialogue « Planifier une réunion » : invitation (TI-0)', () => {
  it('fichier Teams lu ; résumé dit', async () => {
    const r = await readInvitationFile(file(readFileSync(join(__dirname, '..', 'fixtures', 'mandat-ti-invitation', 'teams.ics'), 'utf8')));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(invitationSummary(r.invitation)).toBe(
      'Invitation lue : « COPIL du partenaire, lot 2 », le 12/01/2027 à 14:00 (fuseau Romance Standard Time) ; plateforme : Microsoft Teams. Vérifiez puis cliquez sur « Planifier ».',
    );
  });

  it('fichier trop gros refusé avant lecture ; lecture impossible et fichier illisible refusés', async () => {
    let read = false;
    expect(await readInvitationFile({ size: INVITATION_MAX_BYTES + 1, text: async () => ((read = true), '') })).toEqual({ ok: false, refusal: INVITATION_REFUSALS.tooLarge });
    expect(read).toBe(false);
    expect(await readInvitationFile({ size: 10, text: async () => Promise.reject(new Error('coupure')) })).toEqual({ ok: false, refusal: INVITATION_REFUSALS.notCalendar });
    expect(await readInvitationFile(file('Bonjour Claire'))).toEqual({ ok: false, refusal: INVITATION_REFUSALS.notCalendar });
  });
});
