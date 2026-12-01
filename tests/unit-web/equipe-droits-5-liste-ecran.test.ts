/**
 * EQUIPE-DROITS, étape 5 (UC-36 ; D-274, réponse 27 : « Garder un historique ») — écran de la liste des personnes : sous « compte de l'équipe »,
 * « liée par Paul, le … » ; « Historique du lien (N) », replié ; rien pour qui ne reçoit pas `accountLinks`. Noms tirés des comptes déjà lus
 * (`access.status`) ; aucun appel nouveau. Rendu réel (`react-dom/server`) de `PeopleList`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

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
    // Dans `PeopleList` : d'abord la liste, puis `access.status` — et rien d'autre (aucun `useQuery` nouveau).
    if (screen.plain > 2) throw new Error('lecture inattendue : un troisième `useQuery` dans PeopleList');
    return state(screen.plain === 1 ? screen.list : screen.status);
  },
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined }) }));

const { PeopleList } = await import('../../src/renderer/features/people/PeopleList');
const { formatDateTime } = await import('../../src/renderer/components/ui');
const { accountLinkText } = await import('../../src/renderer/features/people/people-messages');

const ACCOUNTS = [
  { id: 'acc-admin', name: 'Admin' },
  { id: 'acc-claire', name: 'Claire' },
  { id: 'acc-marc', name: 'Marc' },
  { id: 'acc-tom', name: 'Tom' },
];
const T1 = '2026-12-02T09:00:00.000Z';
const T2 = '2026-12-03T10:30:00.000Z';
const T3 = '2026-12-04T08:15:00.000Z';
const link = (personId: string, accountId: string, byAccountId: string, at: string, linked: boolean) => ({ personId, accountId, byAccountId, at, linked });
const PEOPLE = [
  { id: 'p-claire', name: 'Claire', accountId: 'acc-claire', aliases: [] },
  { id: 'p-hugo', name: 'Hugo', accountId: null, aliases: [] },
  { id: 'p-marc', name: 'Marc', accountId: 'acc-marc', aliases: [] },
  { id: 'p-tom', name: 'Tom', accountId: 'acc-tom', aliases: [] },
];
/** Plus récent d'abord, comme le serveur : Claire reliée par Paul (compte désactivé), déliée par l'Administrateur, reliée par l'Administrateur. */
const LINKS = [
  link('p-claire', 'acc-claire', 'acc-admin', T3, true),
  link('p-hugo', 'acc-parti', 'acc-admin', T3, false),
  link('p-claire', 'acc-claire', 'acc-admin', T2, false),
  link('p-marc', 'acc-marc', 'acc-marc', T2, true),
  link('p-hugo', 'acc-parti', 'acc-paul', T1, true),
  link('p-claire', 'acc-claire', 'acc-paul', T1, true),
];
function render(list: unknown, team = true): string {
  screen.list = list;
  screen.status = { team, selectableAccounts: team ? ACCOUNTS : [], currentAccount: team ? ACCOUNTS[0] : null };
  screen.plain = 0;
  return renderToStaticMarkup(createElement(PeopleList));
}
const cell = (html: string, name: string) => new RegExp(`<tr data-person="${name}">[\\s\\S]*?<td data-people="compte">([\\s\\S]*?)</td>`).exec(html)![1]!;
const INACTIVE = 'un compte qui n’est plus actif';

describe('EQUIPE-DROITS 5 — liste des personnes : qui a posé le lien, et son historique', () => {
  it('« liée par … » (dernière ligne « posé » du compte lié) sous « compte de l’équipe » ; « Historique du lien (N) » replié, plus récent d’abord', () => {
    const html = render({ people: PEOPLE, distinct: [], accountLinks: LINKS });
    const claire = cell(html, 'Claire');
    expect(claire).toContain('compte de l’équipe');
    expect(claire).toContain(`<span class="small muted" data-people="lien-par" style="display:block">liée par Admin, le ${formatDateTime(T3)}</span>`);
    expect(claire).toContain('<details data-people="lien-historique"><summary>Historique du lien (3)</summary>');
    expect(claire).not.toContain('<details open');
    const lines = [...claire.matchAll(/<li>([^<]*)<\/li>/g)].map((m) => m[1]);
    expect(lines).toEqual([
      `reliée au compte de Claire par Admin, le ${formatDateTime(T3)}`,
      `déliée du compte de Claire par Admin, le ${formatDateTime(T2)}`,
      `reliée au compte de Claire par ${INACTIVE}, le ${formatDateTime(T1)}`,
    ]);
    // Marc s'est inscrit lui-même sous le nom de son compte (lien automatique) : l'écran le dit.
    expect(cell(html, 'Marc')).toContain(`liée par Marc, le ${formatDateTime(T2)}`);
    expect(cell(html, 'Marc')).toContain('Historique du lien (1)');
  });

  it('personne aujourd’hui sans compte : son historique reste lu ; compte relié inconnu : « un compte qui n’est plus actif »', () => {
    const html = render({ people: PEOPLE, distinct: [], accountLinks: LINKS });
    const hugo = cell(html, 'Hugo');
    expect(hugo).toContain('sans compte');
    expect(hugo).not.toContain('lien-par');
    expect(hugo).toContain('Historique du lien (2)');
    expect([...hugo.matchAll(/<li>([^<]*)<\/li>/g)].map((m) => m[1])).toEqual([
      `déliée d’${INACTIVE} par Admin, le ${formatDateTime(T3)}`,
      `reliée à ${INACTIVE} par ${INACTIVE}, le ${formatDateTime(T1)}`,
    ]);
  });

  it('lien posé avant cette version (aucune ligne) : dit en équipe, sans historique', () => {
    const html = render({ people: PEOPLE, distinct: [], accountLinks: LINKS });
    const tom = cell(html, 'Tom');
    expect(tom).toContain('<span class="small muted" data-people="lien-par" style="display:block">lien posé avant cette version</span>');
    expect(tom).not.toContain('Historique du lien');
    // Une seule ligne « retiré » pour le compte lié ne vaut pas « posé » : même phrase.
    const only = render({ people: PEOPLE, distinct: [], accountLinks: [link('p-tom', 'acc-tom', 'acc-admin', T1, false), link('p-tom', 'acc-claire', 'acc-admin', T1, true)] });
    expect(cell(only, 'Tom')).toContain('lien posé avant cette version');
    expect(cell(only, 'Tom')).toContain('Historique du lien (2)');
  });

  it('champ `accountLinks` absent (lecteur qui ne tient pas la liste) : ni « liée par », ni « lien posé avant cette version », ni historique', () => {
    const html = render({ people: PEOPLE, distinct: [] });
    for (const hidden of ['liée par', 'lien posé avant', 'Historique du lien', 'lien-par', 'lien-historique', INACTIVE]) expect(html, hidden).not.toContain(hidden);
    expect(cell(html, 'Claire')).toContain('compte de l’équipe');
  });

  it('poste seul (`accountLinks` présent et vide) : rien n’est ajouté', () => {
    const html = render({ people: PEOPLE.map((p) => ({ ...p, accountId: null })), distinct: [], accountLinks: [] }, false);
    for (const hidden of ['liée par', 'lien posé avant', 'Historique du lien']) expect(html, hidden).not.toContain(hidden);
  });

  it('une seule aide de texte (`accountLinkText`) : les quatre formes', () => {
    expect(accountLinkText(null)).toBe('lien posé avant cette version');
    expect(accountLinkText({ linked: true, account: 'Tom', by: 'Paul', when: 'D' }, 'current')).toBe('liée par Paul, le D');
    expect(accountLinkText({ linked: true, account: 'Tom', by: 'Paul', when: 'D' })).toBe('reliée au compte de Tom par Paul, le D');
    expect(accountLinkText({ linked: false, account: 'Tom', by: null, when: 'D' })).toBe(`déliée du compte de Tom par ${INACTIVE}, le D`);
  });
});
