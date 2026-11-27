/**
 * EQUIPE-DROITS, étape 5a (UC-36, UC-18 ; D-274, réponse 10 : « Pas soi-même ») — écran de la liste des personnes : dans le choix « Compte lié à … »,
 * le compte courant n'est pas proposé pour une autre personne ; la personne déjà liée au compte courant garde son option (délier reste permis) ;
 * une phrase le dit. Rendu réel (`react-dom/server`) de `PeopleList` ; le serveur décide (`tests/integration/equipe-droits-5a-pas-soi.test.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import serviceSource from '../../src/backend/modules/people/service.ts?raw';

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: (method: string) => Promise.reject(new Error(`appel inattendu : ${method}`)),
}));

const screen: { list: unknown; status: unknown; plain: number } = { list: null, status: null, plain: 0 };
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (_fetcher: unknown, deps: unknown[]) => {
    const state = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    // Chaque droit lu (`usePeopleRight`, nom de la capacité en dépendance) : accordé.
    if (deps.length === 1 && typeof deps[0] === 'string') return state('yes');
    screen.plain += 1;
    // Dans `PeopleList` : d'abord la liste, puis `access.status`.
    return state(screen.plain % 2 === 1 ? screen.list : screen.status);
  },
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined }) }));

const { PeopleList } = await import('../../src/renderer/features/people/PeopleList');
const messages = (await import('../../src/renderer/features/people/people-messages')) as unknown as Record<string, unknown>;

const SELF = 'Vous ne pouvez pas vous relier vous-même à une personne de la liste : demandez-le à un autre chef de projet ou à l’administrateur.';
const ACCOUNTS = [
  { id: 'acc-admin', name: 'Admin' },
  { id: 'acc-marc', name: 'Marc' },
  { id: 'acc-paul', name: 'Paul' },
];
const LIST = {
  people: [
    { id: 'p-hugo', name: 'Hugo', accountId: null, aliases: [{ name: 'Claire', confirmedAt: '2026-11-27T08:00:00.000Z', confirmedBy: 'Marc' }] },
    { id: 'p-marc', name: 'Marc', accountId: 'acc-marc', aliases: [] },
  ],
  distinct: [],
};
function render(current: { id: string; name: string } | null, list: unknown = LIST): string {
  screen.list = list;
  screen.status = { team: true, selectableAccounts: ACCOUNTS, currentAccount: current };
  screen.plain = 0;
  return renderToStaticMarkup(createElement(PeopleList));
}
/** Les options (valeur, texte) du choix « Compte lié à <nom> ». */
function options(html: string, name: string): [string, string][] {
  const m = new RegExp(`<select aria-label="Compte lié à ${name}"[^>]*>([\\s\\S]*?)</select>`).exec(html);
  if (!m) throw new Error(`Aucun choix de compte pour ${name}.`);
  return [...m[1]!.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map((o) => [o[1]!, o[2]!]);
}

describe('EQUIPE-DROITS 5a — le choix du compte lié ne propose pas le compte courant', () => {
  it('Marc, compte courant : Hugo ne lui propose que les autres comptes ; sa propre personne garde son option et « Aucun compte »', () => {
    const html = render({ id: 'acc-marc', name: 'Marc' });
    expect(options(html, 'Hugo')).toEqual([
      ['', 'Aucun compte'],
      ['acc-admin', 'Admin'],
      ['acc-paul', 'Paul'],
    ]);
    expect(options(html, 'Marc')).toEqual([
      ['', 'Aucun compte'],
      ['acc-marc', 'Marc'],
      ['acc-admin', 'Admin'],
      ['acc-paul', 'Paul'],
    ]);
    expect(html).toMatch(/<option value="acc-marc" selected="">Marc<\/option>/);
    expect(html).toContain(SELF);
  });

  it('Marc délié de sa personne : elle ne lui propose plus son compte (« Aucun compte » reste choisi)', () => {
    const html = render({ id: 'acc-marc', name: 'Marc' }, { ...LIST, people: LIST.people.map((p) => ({ ...p, accountId: null })) });
    expect(options(html, 'Marc').map((o) => o[0])).toEqual(['', 'acc-admin', 'acc-paul']);
    expect(options(html, 'Hugo').map((o) => o[0])).toEqual(['', 'acc-admin', 'acc-paul']);
  });

  it('l’Administrateur, compte courant : son compte n’est pas proposé, celui de Marc l’est', () => {
    const html = render({ id: 'acc-admin', name: 'Admin' });
    expect(options(html, 'Hugo').map((o) => o[0])).toEqual(['', 'acc-marc', 'acc-paul']);
    expect(options(html, 'Marc').map((o) => o[0])).toEqual(['', 'acc-marc', 'acc-paul']);
  });

  it('aucun compte courant connu : rien n’est retiré, aucune phrase', () => {
    const html = render(null);
    expect(options(html, 'Hugo').map((o) => o[0])).toEqual(['', 'acc-admin', 'acc-marc', 'acc-paul']);
    expect(html).not.toContain('vous relier vous-même');
  });

  it('la phrase de l’écran est celle du refus du serveur, mot pour mot', () => {
    expect(messages.SELF_LINK_NOTE).toBe(SELF);
    expect(serviceSource).toContain(`'${SELF}'`);
  });
});
