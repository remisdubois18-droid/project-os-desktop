/**
 * RES-PERS2 (UC-18, UC-16) — écran : le refus mémorisé (« Ce sont deux personnes différentes ») dans la fenêtre de fusion, la section
 * « Personnes distinctes » et « Proposer à nouveau » dans la liste, une seule
 * fabrique de la liste lue par les calculs. Gardes de source et textes ; le parcours réel est dans `tests/e2e/res-pers2-*.spec.ts`.
 * Relance 1 : un **rendu réel** de la liste (`react-dom/server`) — les gardes de source ne prouvent pas le rendu.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import readSource from '../../src/backend/modules/people/read.ts?raw';
import contextSource from '../../src/renderer/components/people-context.tsx?raw';
import blockSource from '../../src/renderer/features/people/merge.tsx?raw';
import dialogSource from '../../src/renderer/features/people/merge-dialog.tsx?raw';
import pageSource from '../../src/renderer/features/people/PeopleList.tsx?raw';
import providerSource from '../../src/renderer/features/people/PeopleListProvider.tsx?raw';

vi.mock('../../src/renderer/api/client', async () => ({
  call: (method: string) => Promise.reject(new Error(`appel inattendu : ${method}`)),
}));

/**
 * Rendu réel : les lectures de l'écran (`useQuery`) sont servies ici, sans attente. Le reste est le vrai code : `PeopleList`, `PersonRow`.
 */
const screen: { list: unknown; error: unknown } = { list: undefined, error: null };
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => unknown) => {
    const state = (data: unknown, error: unknown = null) => ({ data, error, loading: false, reload: () => undefined });
    // D-328 : la colonne « Capacité » lit les capacités des fiches (aucune ici).
    if (fetcher.toString().includes('resources.capacities')) return state([]);
    return state(screen.list, screen.error);
  },
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined }) }));

const { PeopleList } = await import('../../src/renderer/features/people/PeopleList');
const LIST = {
  people: [{ id: 'p1', name: 'Ana Presta', aliases: [{ name: 'A. Presta', confirmedAt: '2026-10-05T08:00:00.000Z', confirmedBy: 'Rita Chef' }] }],
  distinct: [{ names: ['J. Martin', 'Jean Martin'], decidedAt: '2026-10-05T08:00:00.000Z', decidedBy: 'Rita Chef' }],
};
function render(list: unknown, error: unknown = null): string {
  screen.list = list;
  screen.error = error;
  return renderToStaticMarkup(createElement(PeopleList));
}
/** Le menu « … » de la ligne : fermé au rendu, ses entrées sont lues dans la source et essayées en e2e. */
const GESTURES = 'aria-label="Autres gestes pour Ana Presta"';
const RENAME = 'aria-label="Renommer Ana Presta"';
const AGAIN = 'aria-label="Proposer à nouveau la fusion de « J. Martin » et « Jean Martin »"';

const messages = (await import('../../src/renderer/features/people/people-messages')) as unknown as Record<string, unknown>;
const SCREENS = [contextSource, blockSource, dialogSource, pageSource, providerSource];
const count = (src: string, needle: string) => src.split(needle).length - 1;

describe('retirer une personne', () => {
  it('garde de source : « Retirer » passe par la fenêtre de confirmation', () => {
    expect(count(pageSource, 'void remove()')).toBe(1);
    expect(count(pageSource, "call('people.remove'")).toBe(1);
    expect(pageSource).toMatch(/const remove = async \(\) => \{\s*const ok = await askConfirm\(\{\s*title: p\.profile \? 'Retirer ce profil de la liste \?' : 'Retirer cette personne de la liste \?',[\s\S]*?\}\);\s*if \(ok\) await run\(\(\) => call\('people\.remove', \{ id: p\.id \}\)\);/);
  });
});

describe('rendu réel de la liste', () => {
  it('« Renommer », menu des autres gestes, « Défaire la fusion », « Proposer à nouveau », inscription', () => {
    const html = render(LIST);
    for (const piece of [RENAME, GESTURES, AGAIN, 'data-people="ajout"', 'data-people="fusion-libre"', 'Défaire la fusion']) expect(html, piece).toContain(piece);
    expect(count(html, 'aria-haspopup="menu"')).toBe(1); // une personne : un menu, un seul geste écrit (« Renommer »)
    expect(count(html, '>Renommer</button>')).toBe(1);
  });
  it('garde de source : le menu garde « C’est moi », « Tout ce qui la concerne » et « Retirer de la liste… »', () => {
    for (const label of ['C’est moi', 'Tout ce qui la concerne', 'Retirer de la liste…']) expect(count(pageSource, `label: '${label}'`), label).toBe(1);
    expect(pageSource).toContain("...(p.me || knownMe || p.profile ? [] : [{ key: 'moi', label: 'C’est moi'");
  });
  it('liste non lue : l’écran le dit et n’affiche aucune personne', () => {
    const closed = render(undefined, { code: 'INTERNAL', message: 'Fichier verrouillé.' });
    expect(closed).toContain('Fichier verrouillé.');
    expect(closed).not.toContain('data-person=');
    expect(closed).not.toContain(GESTURES);
  });
});

describe('refus mémorisé : fenêtre de fusion', () => {
  it('textes : le bouton, ce que le refus fait (rien n’est fusionné), où le lever', () => {
    expect(messages.DISTINCT_BUTTON).toBe('Ce sont deux personnes différentes');
    expect((messages.distinctHint as (n: [string, string]) => string)(['J. Martin', 'Jean Martin'])).toBe(
      '« Ce sont deux personnes différentes » : rien n’est fusionné, et la fusion ne sera plus proposée pour « J. Martin » et « Jean Martin ». Vous pourrez la proposer à nouveau dans la liste des personnes.',
    );
    expect((messages.distinctToast as (n: [string, string]) => string)(['J. Martin', 'Jean Martin'])).toBe('La fusion de « J. Martin » et « Jean Martin » ne sera plus proposée');
  });
  it('garde de source : un seul appel de `people.markDistinct`, dans la fenêtre ; il n’envoie aucune marque de confirmation et ne fusionne rien', () => {
    expect(SCREENS.map((src) => count(src, "call('people.markDistinct'"))).toEqual([0, 0, 1, 0, 0]);
    const refuse = dialogSource.slice(dialogSource.indexOf('const refuse = async'), dialogSource.indexOf('return (', dialogSource.indexOf('const refuse = async')));
    expect(refuse).toContain("await call('people.markDistinct', { names: [names[0], names[1]] });");
    expect(refuse).not.toContain('people.merge');
    expect(refuse).not.toContain('confirmed');
    expect(refuse).toMatch(/notifyPeopleChanged\(\);\s*toast\.success\(distinctToast\(names\)\);\s*onDone\(\);/);
    // La fusion, elle, garde son seul envoi confirmé.
    expect(count(dialogSource, "call('people.merge'")).toBe(1);
    expect(count(dialogSource, ', confirmed: true }')).toBe(1);
  });
  it('garde de source : le bouton n’est offert que pour une paire proposée ; « Ne rien fusionner » garde le focus et n’écrit rien', () => {
    expect(dialogSource).toMatch(/\{refusable && \(\s*<Button onClick=\{refuse\} disabled=\{busy\} data-people="personnes-differentes">\s*\{DISTINCT_BUTTON\}/);
    expect(dialogSource).toMatch(/<Button onClick=\{onClose\} disabled=\{busy\} data-autofocus>\s*Ne rien fusionner/);
    expect(count(dialogSource, 'data-autofocus')).toBe(1);
    // Depuis la charge : toujours une proposition. Depuis la saisie libre de la liste : seulement si la paire saisie est une proposition en cours.
    expect(blockSource).toContain('<MergeDialog names={open.names} listed={known} known={known} refusable onDone={done}');
    expect(pageSource).toMatch(/refusable=\{proposals\.some\(/);
  });
});

describe('refus mémorisé : liste des personnes', () => {
  it('textes : la section, la règle et sa limite (deux noms écrits ainsi), « Proposer à nouveau »', () => {
    expect(messages.DISTINCT_SECTION_TITLE).toBe('Personnes distinctes');
    expect(messages.DISTINCT_AGAIN).toBe('Proposer à nouveau');
    expect(messages.DISTINCT_RULE).toBe(
      'Pour ces noms, il a été indiqué qu’il s’agit de deux personnes différentes : la fusion n’est plus proposée, ni au-dessus de la charge du projet, ni au-dessus de la charge partagée, ni ici. Rien n’est fusionné ni séparé par ce choix, et une fusion volontaire reste possible ci-dessus. Le choix vaut pour ces deux noms écrits ainsi : si l’un est renommé, ou fusionné sous un autre nom, une proposition nouvelle peut apparaître.',
    );
    expect((messages.againToast as (n: [string, string]) => string)(['J. Martin', 'Jean Martin'])).toBe('La fusion de « J. Martin » et « Jean Martin » peut de nouveau être proposée');
  });
  it('garde de source : un seul appel de `people.unmarkDistinct`, dans la liste ; il passe par `run` (liste relue, écrans prévenus)', () => {
    expect(SCREENS.map((src) => count(src, "call('people.unmarkDistinct'"))).toEqual([0, 0, 0, 1, 0]);
    expect(pageSource).toMatch(/<Button[\s\S]*?void run\(\(\) => call\('people\.unmarkDistinct', \{ names: \[d\.names\[0\], d\.names\[1\]\] \}\), againToast\(d\.names\)\)/);
    expect(pageSource).toMatch(/const run = async[\s\S]*?await work\(\);\s*notifyPeopleChanged\(\);/);
    expect(pageSource).toContain('data-people="distinctes"');
    expect(pageSource).toContain('DISTINCT_RULE');
  });
});

describe('une seule fabrique de la liste lue par les calculs', () => {
  it('garde de source : plus aucune copie faite main (écrans et lecteur serveur) ; les deux écrans qui proposent passent par `directoryOf`', () => {
    for (const src of [blockSource, pageSource, readSource]) expect(src).not.toContain('aliases: p.aliases.map((a) => a.name)');
    expect(blockSource).toContain('mergeProposals(names, list.data ? directoryOf(list.data) : null)');
    expect(pageSource).toContain('mergeProposals(known, list.data ? directoryOf(list.data) : null)');
    expect(readSource).toMatch(/import \{ directoryOf, EMPTY_PEOPLE, type PeopleDirectory \} from '\.\.\/\.\.\/\.\.\/core\/people';/);
    expect(readSource).not.toMatch(/export function directoryOf/);
  });
});
