/**
 * RES-PERS (UC-16, UC-18) — écran : la liste proposée dans un champ « personne » (comptes d'avant + liste des personnes, sans doublon),
 * l'autre écriture reconnue et dite, l'initiale seulement proposée, le nom gardé proposé à la fusion, l'emplacement commun des
 * propositions de fusion. Rendu statique (les effets ne s'exécutent pas) ; le parcours réel est dans `tests/e2e/res-pers-personnes.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PeopleState } from '../../src/core/contracts/api/people';
import peopleSource from '../../src/renderer/components/people-context.tsx?raw';
import blockSource from '../../src/renderer/features/people/merge.tsx?raw';
import mergeSource from '../../src/renderer/features/people/merge-dialog.tsx?raw';
import pageSource from '../../src/renderer/features/people/PeopleList.tsx?raw';
import cssSource from '../../src/renderer/features/people/people.css?raw';

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: (method: string) => Promise.reject(new Error(`appel inattendu : ${method}`)),
}));

const { PersonInput } = await import('../../src/renderer/components/PersonInput');
const { aliasChoice, closeChoice, MergeProposals, registerMergeProposals, withPeopleList } = await import('../../src/renderer/components/people-context');
const { mergeConfirmText, preferredKeep, proposalText } = await import('../../src/renderer/features/people/people-messages');

const alias = (name: string) => ({ name, confirmedAt: '2026-11-18T10:00:00.000Z', confirmedBy: 'Marc' });
const list: PeopleState = {
  people: [
    { id: 'p1', name: 'Jean Martin', accountId: null, aliases: [alias('J. Martin')], me: false },
    { id: 'p2', name: 'Carla', accountId: 'acc-carla', aliases: [alias('C. Dupont')], me: false },
    { id: 'p3', name: 'Ancien nom de Zoé', accountId: 'acc-zoe', aliases: [], me: false },
  ],
  distinct: [],
};
const accounts = [
  { name: 'Bruno', accountId: 'acc-bruno' },
  { name: 'Carla', accountId: 'acc-carla' },
  { name: 'Zoé', accountId: 'acc-zoe' },
];

describe('withPeopleList : comptes d’avant plus personnes de la liste', () => {
  it('ajoute les personnes sans compte, sans doublon pour une personne liée à un compte ; tri par nom', () => {
    const out = withPeopleList(accounts, list)!;
    expect(out.map((c) => [c.name, c.accountId, c.aliases ?? []])).toEqual([
      ['Bruno', 'acc-bruno', []],
      ['Carla', 'acc-carla', ['C. Dupont']],
      ['Jean Martin', null, ['J. Martin']],
      // Le nom du compte fait foi : le nom encore porté par la personne liée est reconnu comme une autre écriture.
      ['Zoé', 'acc-zoe', ['Ancien nom de Zoé']],
    ]);
  });
  it('hors équipe : le nom du profil et les personnes inscrites ; une personne du même nom que le profil ne fait pas de doublon', () => {
    const out = withPeopleList([{ name: 'Jean Martin', accountId: null }], list)!;
    expect(out.map((c) => c.name)).toEqual(['Ancien nom de Zoé', 'Carla', 'Jean Martin']);
    expect(out.find((c) => c.name === 'Jean Martin')!.aliases).toEqual(['J. Martin']);
  });
  it('liste d’avant non lue : rien n’est proposé ; liste des personnes non lue, refusée ou vide : la liste d’avant, telle quelle', () => {
    expect(withPeopleList(null, list)).toBeNull();
    for (const l of [undefined, null, { people: [], distinct: [] }]) expect(withPeopleList(accounts, l)).toBe(accounts);
  });
  it('ne modifie pas la liste d’avant', () => {
    const before = JSON.stringify(accounts);
    withPeopleList(accounts, list);
    expect(JSON.stringify(accounts)).toBe(before);
  });
});

describe('autre écriture reconnue, initiale proposée', () => {
  const choices = withPeopleList(accounts, list)!;
  it('aliasChoice : l’écriture exacte d’un alias désigne sa personne ; un nom proposé ou une écriture voisine non fusionnée, non', () => {
    expect(aliasChoice(' J. Martin ', choices)?.name).toBe('Jean Martin');
    expect(aliasChoice('Jean Martin', choices)).toBeNull();
    expect(aliasChoice('j. martin', choices)).toBeNull();
    expect(aliasChoice('', choices)).toBeNull();
  });
  it('closeChoice : casse et accents comme avant, initiale en plus ; jamais pour une autre écriture déjà reconnue ni pour deux noms possibles', () => {
    expect(closeChoice('zoe', choices)?.name).toBe('Zoé');
    expect(closeChoice('J Martin', choices)?.name).toBe('Jean Martin');
    expect(closeChoice('J. Martin', choices)).toBeNull();
    expect(closeChoice('Zoé', choices)).toBeNull();
    const two = [...choices, { name: 'Jacques Martin', accountId: null }];
    expect(closeChoice('J Martin', two)).toBeNull();
  });
  it('D-319 : la liste ne propose que des noms de personnes (jamais une autre écriture) ; une valeur enregistrée hors liste reste montrée', () => {
    const html = renderToStaticMarkup(createElement(PersonInput, { id: 'who', value: 'J. Martin', onChange: () => {}, choices }));
    expect(html).not.toContain('Vouliez-vous dire');
    const options = [...html.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]);
    expect(options).toEqual(['', 'J. Martin', 'Bruno', 'Carla', 'Jean Martin', 'Zoé', '\u0000add']);
    expect(html).toContain('J. Martin (hors liste)');
  });
  it('champ désactivé ou sans liste : aucune aide', () => {
    expect(renderToStaticMarkup(createElement(PersonInput, { id: 'who', value: 'J. Martin', onChange: () => {}, choices, disabled: true }))).not.toContain('autre écriture');
    expect(renderToStaticMarkup(createElement(PersonInput, { id: 'who', value: 'J. Martin', onChange: () => {}, choices: null }))).not.toContain('autre écriture');
  });
});

describe('fusion : textes et nom gardé proposé', () => {
  it('nom gardé proposé : celui déjà connu, sinon le plus long ; jamais imposé (la fenêtre laisse choisir)', () => {
    expect(preferredKeep(['J. Martin', 'Jean Martin'], [])).toBe('Jean Martin');
    expect(preferredKeep(['J. Martin', 'Jean Martin'], ['J. Martin'])).toBe('J. Martin');
    expect(preferredKeep(['Jean Martin', 'J. Martin'], ['J. Martin', 'Jean Martin'])).toBe('Jean Martin');
    expect(mergeSource).toContain('type="radio"');
  });
  it('la confirmation dit ce qui change et ce qui ne change pas ; la proposition dit pourquoi', () => {
    const text = mergeConfirmText('Jean Martin', 'J. Martin');
    expect(text).toContain('Seule l’écriture « J. Martin » est déplacée : elle deviendra une autre écriture de « Jean Martin ».');
    // D-319 : une écriture hors liste n'est citée par aucun champ « personne » ; seule une fiche absorbée y est réécrite.
    expect(text).toContain('Ce qui est encore noté sous « J. Martin » sera compté avec « Jean Martin »');
    expect(mergeConfirmText('Jean Martin', 'J. Martin', { keepListed: true, absorbListed: true })).toContain('Les champs « personne » des projets qui citent « J. Martin » prendront le nom « Jean Martin ».');
    expect(text).toContain('Vous pourrez défaire cette fusion');
    expect(proposalText({ names: ['J. Martin', 'Jean Martin'], reason: 'initial' })).toBe('« J. Martin » et « Jean Martin » : écritures voisines (une initiale à la place d’un prénom).');
    expect(proposalText({ names: ['Zoe', 'Zoé'], reason: 'writing' })).toBe('« Zoe » et « Zoé » : écritures voisines (casse, accents, ponctuation ou espaces).');
  });
  it('garde de source : `confirmed: true` n’est envoyé que par la fenêtre de confirmation, sur le clic « Fusionner »', () => {
    // Un seul appel de `people.merge` dans tous les écrans : celui de la fenêtre de confirmation.
    const sends = [peopleSource, mergeSource, pageSource, blockSource].map((src) => src.split("call('people.merge'").length - 1);
    expect(sends).toEqual([0, 1, 0, 0]);
    expect(mergeSource).toMatch(/const confirm = async \(\) => \{[\s\S]*?call\('people\.merge', \{ keep, absorb, confirmed: true \}\)/);
    expect(mergeSource).toMatch(/<Button variant="primary" onClick=\{confirm\}/);
    // Le bouton sûr a le focus à l'ouverture.
    expect(mergeSource).toMatch(/<Button onClick=\{onClose\} disabled=\{busy\} data-autofocus>\s*Ne rien fusionner/);
  });
});

describe('emplacement commun des propositions de fusion', () => {
  it('sans bloc inscrit : rien ; avec : le bloc reçoit les noms', () => {
    registerMergeProposals(null);
    expect(renderToStaticMarkup(createElement(MergeProposals, { names: ['A', 'B'] }))).toBe('');
    registerMergeProposals(({ names }) => createElement('p', null, names.join('+')));
    expect(renderToStaticMarkup(createElement(MergeProposals, { names: ['A', 'B'] }))).toBe('<p>A+B</p>');
    registerMergeProposals(null);
  });
  it('gardes de source : le fichier partagé ne lit rien lui-même ; aucune couleur en dur dans la feuille de style', () => {
    expect(peopleSource).not.toMatch(/from '\.\.\/api\//);
    expect(peopleSource).not.toMatch(/\b(useQuery|call)\(/);
    expect(cssSource).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|rgba\(|hsl\(/);
  });
});
