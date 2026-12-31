/** « Rappels » (D-1271) : une connexion que Project OS ne peut plus relire est dite à part d'un changement, avec son propre geste. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ConnectionChange } from '../../src/core/contracts/api/connectors-sante';

vi.mock('../../src/renderer/api/client', async () => ({ call: async () => undefined, onAppEvent: () => () => undefined, toApiError: (e: unknown) => e }));
vi.mock('../../src/renderer/components/toast', async (orig) => ({ ...(await orig<object>()), useToast: () => ({}) }));
const { ConnectionChanges, CHANGES_TITLE, MAIL_TITLE, STOPPED_TITLE } = await import('../../src/renderer/features/reminders/ConnectionChanges');

const change = (over: Partial<ConnectionChange>): ConnectionChange => ({ family: 'agenda', id: 'a', label: 'Agenda commun', projectId: 'p', projectName: 'Refonte', at: '2026-12-30T08:00:00.000Z', count: 2, stopped: null, ...over });
const shown = (data: ConnectionChange[]) => renderToStaticMarkup(createElement(ConnectionChanges, { read: { data, error: null, loading: false, reload: () => undefined } as never, onOpen: () => undefined }));

describe('agendas et outils dans « Rappels »', () => {
  it('un changement garde « J’ai vu » ; un mot de passe refusé propose « Ne plus surveiller »', () => {
    const html = shown([change({ stopped: 'Mot de passe ou jeton refusé : saisissez le nouveau.', count: null }), change({ id: 'b', label: 'Tickets', family: 'connection', count: null })]);
    const [stopped, changed] = html.split('</section>');
    expect(stopped).toContain(`${STOPPED_TITLE} (1)`);
    expect(stopped).toContain('Mot de passe ou jeton refusé : saisissez le nouveau. Refonte');
    expect(stopped).toContain('aria-label="Ne plus surveiller : Agenda commun"');
    expect(changed).toContain(`${CHANGES_TITLE} (1)`);
    expect(changed).toContain('aria-label="J’ai vu : Tickets"');
    expect(html).not.toContain('J’ai vu : Agenda');
  });
  it('D-1399 : les nouveaux messages d’une messagerie ont leur propre titre', () => {
    const html = shown([change({}), change({ id: 'm', family: 'mail', label: 'Boîte du projet', count: 3 })]);
    const [agendas, mails] = html.split('</section>');
    expect(agendas).toContain(`${CHANGES_TITLE} (1)`);
    expect(agendas).not.toContain('Boîte du projet');
    expect(mails).toContain(`${MAIL_TITLE} (1)`);
    expect(mails).toContain('3 nouveaux messages. Refonte');
    expect(mails).toContain('aria-label="J’ai vu : Boîte du projet"');
  });
  it('rien à dire : rien d’affiché', () => {
    expect(shown([])).toBe('');
    expect(shown([change({})])).not.toContain(STOPPED_TITLE);
  });
});
