/**
 * Tranche PIL-P (REV-PI-3 : liste des comptes de l'équipe + saisie libre) : personnes proposées dans les champs « personne »,
 * aide « Vouliez-vous dire », absence de liste hors contexte, valeur non textuelle tolérée. Rendu statique (les effets ne
 * s'exécutent pas : les gardes « aucune lecture par champ » et « contexte hors des rubriques » sont des gardes de source,
 * des indices et non des preuves). Le parcours réel (équipe, Studio sans liste, rôle relié au compte, compte créé puis
 * proposé) est dans `tests/e2e/pil-champ-personne.spec.ts`.
 */
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import layoutSource from '../../src/renderer/shell/WorkspaceLayout.tsx?raw';
import fieldInputSource from '../../src/renderer/components/FieldInput.tsx?raw';
import personInputSource from '../../src/renderer/components/PersonInput.tsx?raw';
import peopleSource from '../../src/renderer/components/people-context.tsx?raw';
import { describe, expect, it, vi } from 'vitest';
import type { FieldDef } from '../../src/core/contracts/method';

const calls: string[] = [];
vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: (method: string) => {
    calls.push(method);
    return Promise.reject(new Error(`appel inattendu : ${method}`));
  },
}));

const { FieldInput } = await import('../../src/renderer/components/FieldInput');
const { PeopleContext, choiceNamed, closeChoice, peopleFrom } = await import('../../src/renderer/components/people-context');

const person: FieldDef = { key: 'responsable', label: 'Responsable', type: 'person' } as FieldDef;
const text: FieldDef = { key: 'titre', label: 'Titre', type: 'text' } as FieldDef;

const team = {
  team: true,
  selectableAccounts: [
    { id: 'acc-zoe', name: 'Zoé', hasCode: null },
    { id: 'acc-carla', name: 'Carla', hasCode: false },
    { id: 'acc-bruno', name: 'Bruno', hasCode: null },
  ],
};

function render(def: FieldDef, value: string, people: ReturnType<typeof peopleFrom> | undefined): string {
  const field = createElement(FieldInput, { def, id: 'f', value, onChange: () => {} });
  const tree: ReactNode = people === undefined ? field : createElement(PeopleContext.Provider, { value: people }, field);
  return renderToStaticMarkup(tree);
}

describe('PIL-P — personnes proposées', () => {
  it('en équipe : les comptes actifs (ceux que rend access.status), triés par nom ; hors équipe : le nom du profil', () => {
    expect(peopleFrom(team, 'Profil')).toEqual([
      { name: 'Bruno', accountId: 'acc-bruno' },
      { name: 'Carla', accountId: 'acc-carla' },
      { name: 'Zoé', accountId: 'acc-zoe' },
    ]);
    expect(peopleFrom({ team: false, selectableAccounts: [] }, '  Camille  ')).toEqual([{ name: 'Camille', accountId: null }]);
    expect(peopleFrom({ team: false, selectableAccounts: [] }, '')).toEqual([]);
    // État des comptes pas encore lu : rien n'est proposé plutôt qu'une liste fausse.
    expect(peopleFrom(undefined, 'Camille')).toBeNull();
  });

  it('un champ « personne » sous le contexte propose la liste et garde la saisie libre', () => {
    const html = render(person, 'Sophie', peopleFrom(team, null));
    expect(html).toContain('list="f-people"');
    expect(html).toContain('<datalist id="f-people">');
    for (const n of ['Bruno', 'Carla', 'Zoé']) expect(html).toContain(`<option value="${n}">`);
    // Saisie libre (prestataire sans compte) : valeur gardée telle quelle, aucune aide.
    expect(html).toContain('value="Sophie"');
    expect(html).not.toContain('Vouliez-vous dire');
  });

  it('sans contexte (Studio, écran non prévu) : saisie de texte simple, aucune liste', () => {
    const html = render(person, 'Carla', undefined);
    expect(html).toContain('type="text"');
    expect(html).not.toContain('datalist');
    expect(html).not.toContain(' list=');
  });

  it('un champ « texte » ne reçoit jamais la liste, même sous le contexte', () => {
    const html = render(text, '', peopleFrom(team, null));
    expect(html).not.toContain('datalist');
  });

  it('aide « Vouliez-vous dire » : casse, accents, ponctuation, espaces ; jamais pour un autre nom ni pour le nom exact', () => {
    const people = peopleFrom(team, null)!;
    expect(closeChoice('carla', people)?.name).toBe('Carla');
    expect(closeChoice('  zoe ', people)?.name).toBe('Zoé');
    expect(closeChoice('Carla', people)).toBeNull();
    expect(closeChoice('Carla M.', people)).toBeNull();
    expect(closeChoice('Sophie', people)).toBeNull();
    expect(closeChoice('', people)).toBeNull();
    // Deux comptes proches de la saisie : aucune aide (ambiguïté), aucun choix fait à la place de la personne.
    const twins = [
      { name: 'Léa', accountId: 'a' },
      { name: 'LEA', accountId: 'b' },
    ];
    expect(closeChoice('lea', twins)).toBeNull();
    const html = render(person, 'carla', people);
    expect(html).toContain('Vouliez-vous dire « Carla » (compte de l’équipe) ?');
    expect(html).toContain('aria-describedby="f-person-near"');
    expect(html).toContain('Utiliser « Carla »');
  });

  it('nom exact d’un compte : relie au compte ; deux comptes du même nom : ambigu, aucun compte', () => {
    const people = peopleFrom(team, null)!;
    expect(choiceNamed('Carla', people)?.accountId).toBe('acc-carla');
    expect(choiceNamed(' Carla ', people)?.accountId).toBe('acc-carla');
    expect(choiceNamed('carla', people)).toBeNull();
    expect(choiceNamed('Léa', [{ name: 'Léa', accountId: 'a' }, { name: 'Léa', accountId: 'b' }])).toBeNull();
  });

  it('aucune lecture par champ : le champ « personne » ne lit rien lui-même (garde de source)', () => {
    calls.length = 0;
    const people = peopleFrom(team, null);
    const fields = Array.from({ length: 10 }, (_, i) => createElement(FieldInput, { key: i, def: person, id: `p${i}`, value: '', onChange: () => {} }));
    renderToStaticMarkup(createElement(PeopleContext.Provider, { value: people }, ...fields));
    expect(calls).toEqual([]);
    // Le rendu statique n'exécute pas les effets : la garde porte aussi sur les sources (ni client d'API ni requête).
    for (const src of [fieldInputSource, personInputSource, peopleSource]) {
      expect(src).not.toMatch(/from '\.\.\/api\//);
      expect(src).not.toMatch(/\b(useQuery|call)\(/);
    }
  });

  it('valeur non textuelle dans un champ « personne » : montrée vide, sans erreur', () => {
    for (const v of [42, ['Carla'], true]) {
      const html = renderToStaticMarkup(
        createElement(PeopleContext.Provider, { value: peopleFrom(team, null) }, createElement(FieldInput, { def: person, id: 'f', value: v as never, onChange: () => {} })),
      );
      expect(html).toContain('value=""');
    }
  });

  it('le cadre de l’espace ne pose le contexte qu’autour des écrans des projets, de « Mon travail » et des réunions', () => {
    // Garde de structure (D-PIL-13) : les rubriques (`route.kind === 'section'`, dont le Studio) restent hors du contexte.
    const src = layoutSource;
    // Un seul fournisseur dans le cadre (un second, autour des rubriques, serait vu ici) ; le Studio est vérifié en e2e.
    expect(src.split('<PeopleContext.Provider').length - 1).toBe(1);
    const open = src.indexOf('<PeopleContext.Provider');
    const close = src.indexOf('</PeopleContext.Provider>');
    expect(open).toBeGreaterThan(-1);
    const inside = src.slice(open, close);
    for (const kind of ["'my-work'", "'meetings'", "'projects'", "'project'"]) expect(inside).toContain(`route.kind === ${kind}`);
    expect(inside).not.toContain("route.kind === 'section'");
    expect(src.slice(close)).toContain("route.kind === 'section'");
  });
});
