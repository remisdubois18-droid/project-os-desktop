/**
 * EQUIPE-DROITS, étape 5b (UC-36, UC-18 ; D-274, Q-5a-1 tranchée par la coordination) — écran de la fusion : dans `MergeDialog` (seule fenêtre
 * qui appelle `people.merge`, ouverte depuis les propositions de la liste, la fusion libre et les propositions au-dessus de la charge), en équipe,
 * si l'une des deux écritures est la personne du compte courant, ou le deviendrait, « Fusionner » est désactivé et la phrase du refus du
 * serveur est dite ; « Ce sont deux personnes différentes » et « Ne rien fusionner » restent. La règle est **une seule fonction pure**
 * (`keptAfterMerge`, `src/core/people`), lue par le serveur et par la fenêtre. Rendu réel (`react-dom/server`) ; le serveur décide
 * (`tests/integration/equipe-droits-5b-fusion-pas-soi.test.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import serviceSource from '../../src/backend/modules/people/service.ts?raw';
import blockSource from '../../src/renderer/features/people/merge.tsx?raw';
import dialogSource from '../../src/renderer/features/people/merge-dialog.tsx?raw';
import pageSource from '../../src/renderer/features/people/PeopleList.tsx?raw';
import { directoryOf } from '../../src/core/people';

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: (method: string) => Promise.reject(new Error(`appel inattendu : ${method}`)),
}));
vi.mock('../../src/renderer/api/hooks', () => ({
  // Seules lectures de la fenêtre : les droits (`usePeopleRight`, nom de la capacité en dépendance), tous accordés.
  useQuery: (_fetcher: unknown, deps: unknown[]) => {
    if (!(deps.length === 1 && typeof deps[0] === 'string')) throw new Error('lecture inattendue dans la fenêtre de fusion');
    return { data: 'yes', error: null, loading: false, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined }) }));

const { MergeDialog } = await import('../../src/renderer/features/people/merge-dialog');
const messages = (await import('../../src/renderer/features/people/people-messages')) as unknown as Record<string, unknown>;
const people = (await import('../../src/core/people')) as unknown as Record<string, unknown>;

const SELF_MERGE = 'Vous ne pouvez pas fusionner un nom dans votre propre personne : demandez-le à un autre chef de projet ou à l’administrateur.';
const ACCOUNTS = [
  { id: 'acc-admin', name: 'Admin' },
  { id: 'acc-marc', name: 'Marc' },
  { id: 'acc-paul', name: 'Paul' },
];
type Person = { id: string; name: string; accountId: string | null; aliases: { name: string; confirmedAt: string; confirmedBy: string }[] };
type List = { people: Person[]; distinct: { names: [string, string]; decidedAt: string; decidedBy: string }[] };
const person = (id: string, name: string, accountId: string | null = null): Person => ({ id, name, accountId, aliases: [] });
const LIST: List = { people: [person('p-claire', 'Claire'), person('p-hugo', 'Hugo'), person('p-marc', 'Marc', 'acc-marc')], distinct: [] };

/** La fenêtre telle que la liste l'ouvre ; `current` : compte courant en équipe (`null` : poste seul, aucun contexte passé). */
function render(names: readonly [string, string], current: string | null, list: List = LIST): string {
  const self = current === null ? null : { directory: directoryOf(list), accounts: ACCOUNTS, accountId: current };
  return renderToStaticMarkup(
    createElement(MergeDialog, { names, listed: list.people.map((p) => p.name), known: list.people.map((p) => p.name), refusable: true, onDone: () => undefined, onClose: () => undefined, self }),
  );
}
/** Le bouton (balise ouvrante) qui porte cet attribut `data-people`. */
function button(html: string, mark: string): string {
  const m = new RegExp(`<button[^>]*data-people="${mark}"[^>]*>`).exec(html);
  if (!m) throw new Error(`Aucun bouton ${mark}.`);
  return m[0];
}
const disabled = (tag: string) => /\sdisabled=""/.test(tag);
const closeButton = (html: string) => /<button[^>]*data-autofocus[^>]*>Ne rien fusionner<\/button>/.exec(html)?.[0] ?? '';

describe('EQUIPE-DROITS 5b — la fenêtre de fusion ne fusionne pas dans sa propre personne', () => {
  it('Marc, compte courant, personne « Marc » liée à lui : « Fusionner » désactivé, la phrase du refus dite, quel que soit le sens ; les deux autres boutons restent', () => {
    for (const names of [['Claire', 'Marc'], ['Marc', 'Claire']] as const) {
      const html = render(names, 'acc-marc');
      expect(disabled(button(html, 'confirmer-fusion'))).toBe(true);
      expect(html).toContain(SELF_MERGE);
      expect(disabled(button(html, 'personnes-differentes'))).toBe(false);
      expect(closeButton(html)).not.toBe('');
      expect(disabled(closeButton(html))).toBe(false);
    }
  });

  it('personne « Marc » à créer sous le nom du compte de Marc (elle lui serait liée) : désactivé, la phrase dite', () => {
    const list: List = { people: [person('p-claire', 'Claire'), person('p-hugo', 'Hugo')], distinct: [] };
    const html = render(['Marc', 'Claire'], 'acc-marc', list);
    expect(disabled(button(html, 'confirmer-fusion'))).toBe(true);
    expect(html).toContain(SELF_MERGE);
  });

  it('ce qui reste permis : « Claire » dans « Hugo » ; « Marc » créée alors que le compte de Marc est déjà lié à « Robert » (8 (c)) ; personne « Marc » déliée (le détour) ; l’administrateur fusionne dans « Marc »', () => {
    const cases: [readonly [string, string], string, List][] = [
      [['Claire', 'Hugo'], 'acc-marc', LIST],
      [['Marc', 'Claire'], 'acc-marc', { people: [person('p-claire', 'Claire'), person('p-robert', 'Robert', 'acc-marc')], distinct: [] }],
      [['Marc', 'Claire'], 'acc-marc', { people: LIST.people.map((p) => ({ ...p, accountId: null })), distinct: [] }],
      [['Marc', 'Claire'], 'acc-admin', LIST],
    ];
    for (const [names, current, list] of cases) {
      const html = render(names, current, list);
      expect(disabled(button(html, 'confirmer-fusion')), `${names.join(' / ')} par ${current}`).toBe(false);
      expect(html).not.toContain(SELF_MERGE);
    }
  });

  it('poste seul (aucun contexte d’équipe) : rien ne change, même vers une personne qui porte un compte', () => {
    const html = render(['Marc', 'Claire'], null);
    expect(disabled(button(html, 'confirmer-fusion'))).toBe(false);
    expect(html).not.toContain(SELF_MERGE);
  });

  it('la phrase de l’écran est celle du refus du serveur, mot pour mot', () => {
    expect(messages.SELF_MERGE_NOTE).toBe(SELF_MERGE);
    expect(serviceSource).toContain(`'${SELF_MERGE}'`);
  });
});

describe('EQUIPE-DROITS 5b — une seule règle, une seule fenêtre (CH-12)', () => {
  it('le prédicat est une seule fonction pure du noyau, appelée par le serveur et par la fenêtre ; l’écran ne recopie pas la règle', () => {
    expect(typeof people.keptAfterMerge).toBe('function');
    expect(serviceSource.split('keptAfterMerge(').length - 1).toBe(1);
    expect(dialogSource.split('keptAfterMerge(').length - 1).toBe(1);
    // Ni la recherche du compte du même nom, ni la comparaison au compte courant ne sont réécrites dans la fenêtre.
    expect(dialogSource).not.toMatch(/accountId\s*===|sameName\(/);
  });

  it('une seule fenêtre appelle `people.merge` ; ses trois entrées lui passent le contexte du compte courant ; aucune lecture nouvelle dans la liste', () => {
    const renderer = import.meta.glob('../../src/renderer/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const callers = Object.entries(renderer).filter(([, src]) => src.includes("call('people.merge'")).map(([path]) => path);
    expect(callers).toEqual(['../../src/renderer/features/people/merge-dialog.tsx']);
    // Le prop nouveau vient après `onDone={done}` (garde de `res-pers2-ecran.test.ts`).
    expect(blockSource).toContain('<MergeDialog names={open.names} listed={known} known={known} refusable onDone={done} self={self}');
    expect(blockSource.split("call('access.status')").length - 1).toBe(1);
    expect(pageSource).toMatch(/<MergeDialog[\s\S]*?self=\{/);
    expect(pageSource.split('useQuery(').length - 1).toBe(2);
  });
});
