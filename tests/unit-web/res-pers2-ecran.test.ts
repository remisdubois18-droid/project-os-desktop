/**
 * RES-PERS2 (UC-18, UC-16) — écran : le refus mémorisé (« Ce sont deux personnes différentes ») dans la fenêtre de fusion, la section
 * « Personnes distinctes » et « Proposer à nouveau » dans la liste, les droits lus au serveur (aucun rôle codé à l'écran), une seule
 * fabrique de la liste lue par les calculs. Gardes de source et textes ; le parcours réel est dans `tests/e2e/res-pers2-*.spec.ts`.
 * Relance 1 : un **rendu réel** de la liste (`react-dom/server`) selon les droits lus — les gardes de source ne prouvent pas le rendu.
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

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: (method: string) => Promise.reject(new Error(`appel inattendu : ${method}`)),
}));

/**
 * Rendu réel : les lectures de l'écran (`useQuery`) sont servies ici, sans attente — la liste, l'état de l'équipe, et chaque droit
 * (`usePeopleRight` passe le nom de la capacité en dépendance). Le reste est le vrai code : `PeopleList`, `PersonRow`, `usePeopleRight`.
 */
type Right = 'yes' | 'no';
const screen: { rights: Record<string, Right>; list: unknown; plain: number } = { rights: {}, list: null, plain: 0 };
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => unknown, deps: unknown[]) => {
    const state = (data: unknown) => ({ data, error: null, loading: false, reload: () => undefined });
    if (deps.length === 1 && typeof deps[0] === 'string') return state(screen.rights[deps[0]]);
    // D-328 : la colonne « Capacité » lit les capacités des fiches (aucune ici).
    if (fetcher.toString().includes('resources.capacities')) return state([]);
    screen.plain += 1;
    // Dans `PeopleList` : d'abord la liste, puis `access.status`.
    return state(screen.plain % 2 === 1 ? screen.list : { team: false });
  },
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined }) }));

const { PeopleList } = await import('../../src/renderer/features/people/PeopleList');
const LIST = {
  people: [{ id: 'p1', name: 'Ana Presta', accountId: null, aliases: [{ name: 'A. Presta', confirmedAt: '2026-10-05T08:00:00.000Z', confirmedBy: 'Rita Chef' }] }],
  distinct: [{ names: ['J. Martin', 'Jean Martin'], decidedAt: '2026-10-05T08:00:00.000Z', decidedBy: 'Rita Chef' }],
};
const ALL: Record<string, Right> = { 'people.merge': 'yes', 'people.remove': 'yes', 'people.unmarkDistinct': 'yes' };
function render(rights: Record<string, Right>, list: unknown = LIST): string {
  screen.rights = rights;
  screen.list = list;
  screen.plain = 0;
  return renderToStaticMarkup(createElement(PeopleList));
}
const REMOVE = 'aria-label="Retirer Ana Presta de la liste"';
const RENAME = 'aria-label="Renommer Ana Presta"';
const AGAIN = 'aria-label="Proposer à nouveau la fusion de « J. Martin » et « Jean Martin »"';

const messages = (await import('../../src/renderer/features/people/people-messages')) as unknown as Record<string, unknown>;
const SCREENS = [contextSource, blockSource, dialogSource, pageSource, providerSource];
const count = (src: string, needle: string) => src.split(needle).length - 1;

describe('droits : la liste est tenue par l’Administrateur et les responsables de projet', () => {
  it('le texte « sans le droit » ne dit plus « seul l’Administrateur »', () => {
    expect(messages.PEOPLE_NO_RIGHT).toBe('Vous pouvez consulter la liste des personnes ; l’Administrateur et les responsables de projet l’écrivent et confirment une fusion.');
    // D-256 (« Oui, eux aussi ») : plus aucune note « retirer reste réservé à l'Administrateur ».
    expect(messages.PEOPLE_REMOVE_NOTE).toBeUndefined();
    for (const src of SCREENS) expect(src).not.toMatch(/PEOPLE_REMOVE_NOTE|note-retirer|réservé à l’Administrateur/);
  });
  it('garde de source : aucun rôle ni préréglage codé dans les écrans — le droit est lu au serveur, capacité par capacité', () => {
    for (const src of SCREENS) {
      expect(src).not.toMatch(/responsable-projet|administrateur'|fromPreset|roleName|\.roles\b/);
    }
    expect(dialogSource).toMatch(/export function usePeopleRight\(method: PeopleWrite\)[\s\S]*?permissionFor\(method\)/);
    expect(dialogSource).toMatch(/export function useCanMerge\(\)[^}]*usePeopleRight\('people\.merge'\)/);
  });
  it('garde de source : « Retirer » n’est offert qu’avec le droit de retirer, lu à part (un rôle fait main peut tenir la liste sans lui) ; il passe par la fenêtre de confirmation', () => {
    expect(pageSource).toContain("const canRemove = usePeopleRight('people.remove') === true;");
    expect(pageSource).toMatch(/\{canRemove && \(\s*<Button size="sm" disabled=\{busy\} onClick=\{\(\) => void remove\(\)\}/);
    expect(count(pageSource, 'void remove()')).toBe(1);
    expect(count(pageSource, "call('people.remove'")).toBe(1);
    expect(pageSource).toMatch(/const remove = async \(\) => \{\s*const ok = await askConfirm\(\{\s*title: 'Retirer cette personne de la liste \?',[\s\S]*?\}\);\s*if \(ok\) await run\(\(\) => call\('people\.remove', \{ id: p\.id \}\)\);/);
  });
});

describe('rendu réel de la liste selon les droits lus (aucun rôle : seulement la réponse du serveur, capacité par capacité)', () => {
  it('qui tient la liste et peut retirer (Administrateur, responsable de projet) : « Renommer », « Retirer », « Défaire la fusion », « Proposer à nouveau », inscription ; aucune note', () => {
    const html = render(ALL);
    for (const piece of [RENAME, REMOVE, AGAIN, 'data-people="ajout"', 'data-people="fusion-libre"', 'Défaire la fusion']) expect(html, piece).toContain(piece);
    expect(count(html, '>Retirer</button>')).toBe(1);
    expect(html).not.toContain('note-retirer');
    expect(html).not.toContain('réservé à l’Administrateur');
    expect(html).not.toContain(messages.PEOPLE_NO_RIGHT as string);
  });
  it('qui tient la liste sans la capacité « retirer » (rôle fait main) : pas de bouton « Retirer », le reste est offert, et aucune note ne dit « réservé à l’Administrateur »', () => {
    const html = render({ ...ALL, 'people.remove': 'no' });
    expect(html).toContain(RENAME);
    expect(html).not.toContain(REMOVE);
    expect(html).not.toContain('>Retirer</button>');
    expect(html).not.toContain('note-retirer');
    expect(html).not.toContain('réservé à l’Administrateur');
  });
  it('qui consulte seulement (Observateur) : ni « Retirer », ni « Renommer », ni inscription, ni « Proposer à nouveau » ; le texte « sans le droit » est affiché, la liste reste lisible', () => {
    const html = render({ 'people.merge': 'no', 'people.remove': 'no', 'people.unmarkDistinct': 'no' });
    for (const piece of [REMOVE, RENAME, AGAIN, '>Retirer</button>', 'data-people="ajout"', 'data-people="fusion-libre"', 'Défaire la fusion', '<th scope="col">Modifier</th>']) expect(html, piece).not.toContain(piece);
    expect(html).toContain(messages.PEOPLE_NO_RIGHT as string);
    expect(html).toContain('data-person="Ana Presta"');
    expect(html).toContain('« J. Martin » et « Jean Martin »');
  });
  it('« retirer » accordé seul (capacité nommée, sans le droit de fusionner) : l’écran n’offre aucun geste — le serveur, lui, accepterait l’appel (limite écrite)', () => {
    const html = render({ 'people.merge': 'no', 'people.remove': 'yes', 'people.unmarkDistinct': 'no' });
    expect(html).not.toContain(REMOVE);
    expect(html).not.toContain(RENAME);
  });
  it('droit pas encore lu : aucun geste offert d’avance ; sans le droit de lire la liste : l’écran le dit et n’affiche aucune personne', () => {
    const pending = render({});
    for (const piece of [REMOVE, RENAME, AGAIN, 'data-people="ajout"']) expect(pending, piece).not.toContain(piece);
    const closed = render(ALL, null);
    expect(closed).toContain(messages.PEOPLE_LIST_NO_RIGHT as string);
    expect(closed).not.toContain('data-person=');
    expect(closed).not.toContain(REMOVE);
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
  it('garde de source : le bouton n’est offert que pour une paire proposée, avec le droit ; « Ne rien fusionner » garde le focus et n’écrit rien', () => {
    expect(dialogSource).toContain("const canRefuse = usePeopleRight('people.markDistinct') === true && refusable;");
    expect(dialogSource).toMatch(/\{canRefuse && \(\s*<Button onClick=\{refuse\} disabled=\{busy\} data-people="personnes-differentes">\s*\{DISTINCT_BUTTON\}/);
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
  it('garde de source : un seul appel de `people.unmarkDistinct`, dans la liste, avec le droit ; il passe par `run` (liste relue, écrans prévenus)', () => {
    expect(SCREENS.map((src) => count(src, "call('people.unmarkDistinct'"))).toEqual([0, 0, 0, 1, 0]);
    expect(pageSource).toContain("const canUnmark = usePeopleRight('people.unmarkDistinct') === true;");
    expect(pageSource).toMatch(/\{canUnmark && \(\s*<Button[\s\S]*?void run\(\(\) => call\('people\.unmarkDistinct', \{ names: \[d\.names\[0\], d\.names\[1\]\] \}\), againToast\(d\.names\)\)/);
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
