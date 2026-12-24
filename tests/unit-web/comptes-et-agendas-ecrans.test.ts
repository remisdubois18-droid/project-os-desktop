/**
 * Comptes Google et Microsoft 365, et agendas reliés, à l'écran (UC-39) : ce qu'un retrait arrête est nommé avant l'accord ; un agenda
 * dont le compte est retiré le dit et propose d'en choisir un autre. Rendu statique : `useQuery` rend les données de l'essai.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountUse } from '../../src/core/contracts/api/connectors';
import type { AgendaConnection } from '../../src/core/contracts/api/connectors-agenda';

let answers: unknown[] = [];
vi.mock('../../src/renderer/api/hooks', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useQuery: () => ({ data: answers.shift(), error: null, loading: false, reload: () => undefined }),
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
const { AccountRemoval } = await import('../../src/renderer/features/connectors/AccountRemoval');
const { AgendaPanel } = await import('../../src/renderer/features/connectors/agenda/AgendaPanel');
const { AgendaEdit } = await import('../../src/renderer/features/connectors/agenda/AgendaForm');

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const none = () => undefined;
beforeEach(() => {
  answers = [];
});

const agenda = (over: Partial<AgendaConnection> = {}): AgendaConnection => ({
  id: 'g1', projectId: 'p1', projectName: 'Refonte', label: 'Agenda commun', provider: 'google', accountId: 'c1', account: { label: 'Ancien compte', removed: false }, server: null, calendarLabel: 'Équipe',
  include: { actions: true, meetings: true, milestones: true }, proposeNew: true, backDays: 7, aheadDays: 90, secret: 'none', linked: 3, lastRun: null, rev: 1, createdAt: '2026-12-01T08:00:00.000Z', createdBy: 'Camille', ...over,
});
const panel = (c: AgendaConnection) => {
  answers = [[c]];
  return renderToStaticMarkup(createElement(AgendaPanel, { creating: false, onCreatingChange: none }));
};

describe('retirer un compte', () => {
  const usedBy: AccountUse[] = [
    { kind: 'agenda', label: 'Agenda commun', project: { name: 'Refonte', trashed: false } },
    { kind: 'agenda', label: 'Comités', project: { name: 'Accueil', trashed: true } },
    { kind: 'mail', label: 'Boîte du projet', project: { name: 'Refonte', trashed: false } },
    { kind: 'account', label: 'Second compte', project: null },
  ];
  const shown = (uses: AccountUse[], also: string[] = []) => text(renderToStaticMarkup(createElement(AccountRemoval, { account: { label: 'Compte de Camille', usedBy: uses }, also, remove: () => Promise.resolve(), onClose: none, onDone: none })));

  it('nomme les agendas, puis ce que Google couperait avec lui, et comment garder un agenda', () => {
    const t = shown(usedBy, ['les documents Google Drive']);
    expect(t).toContain('Retirer le compte « Compte de Camille »');
    expect(t).toMatch(/s’arrêtent : agenda « Agenda commun », projet « Refonte » agenda « Comités », projet « Accueil » \(projet supprimé\)/);
    expect(t).toMatch(/Il faudra reconnecter : messagerie « Boîte du projet », projet « Refonte » compte « Second compte »/);
    expect(t).toContain('choisissez un autre compte');
    expect(t).toContain('Ce compte ne servira plus non plus pour : les documents Google Drive.');
  });

  it('compte dont rien ne se sert : aucune liste vide', () => {
    const t = shown([]);
    expect(t).not.toMatch(/agendas reliés s’arrêtent|reconnecter|non plus/);
    expect(t).toContain('Rien n’est supprimé dans vos projets ni dans vos agendas.');
  });
});

describe('agenda relié par un compte', () => {
  it('compte retiré : dit sur la ligne, avec quoi faire ; « Comparer » ne se clique plus', () => {
    const html = panel(agenda({ account: { label: 'Ancien compte', removed: true } }));
    expect(text(html)).toMatch(/Compte retiré.*Le compte « Ancien compte » a été retiré.*choisissez un autre compte/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Comparer</);
    expect(text(panel(agenda()))).not.toContain('retiré');
  });

  it('réglages : le compte actuel d’abord, même retiré, puis les autres comptes du même service', () => {
    answers = [[{ id: 'c2', label: 'Nouveau compte' }]];
    const html = renderToStaticMarkup(createElement(AgendaEdit, { connection: agenda({ account: { label: 'Ancien compte', removed: true } }), onDone: none, onCancel: none }));
    expect(html).toContain('<option value="c1" selected="">Ancien compte (retiré)</option><option value="c2">Nouveau compte</option>');
    answers = [[]];
    const server = agenda({ provider: 'caldav', accountId: null, account: null, server: { url: 'https://agenda.exemple.org/', auth: 'basic', username: 'camille' } });
    expect(renderToStaticMarkup(createElement(AgendaEdit, { connection: server, onDone: none, onCancel: none }))).not.toContain('>Compte<');
  });

  it('jeton ou mot de passe : le bouton dit ce qu’il enregistre', () => {
    const missing = (auth: 'basic' | 'bearer') => text(panel(agenda({ provider: 'caldav', accountId: null, account: null, secret: 'missing', server: { url: 'https://agenda.exemple.org/', auth } })));
    expect(missing('bearer')).toMatch(/Jeton à saisir.*Enregistrer le jeton/);
    expect(missing('bearer')).not.toContain('mot de passe');
    expect(missing('basic')).toMatch(/Mot de passe à saisir.*Enregistrer le mot de passe/);
  });
});
