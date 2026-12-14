/**
 * Tranche PIL-P (REV-PI-3, espace individuel D-313 : nom du profil + saisie libre) : personnes proposées dans les champs « personne »,
 * aide « Vouliez-vous dire », absence de liste hors contexte, valeur non textuelle tolérée. Rendu statique (les effets ne
 * s'exécutent pas : les gardes « aucune lecture par champ » et « contexte hors des rubriques » sont des gardes de source,
 * des indices et non des preuves).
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

/** Personnes proposées (liste des personnes, sans compte), dans l'ordre où le contexte les donne. */
const listed = [
  { name: 'Bruno', accountId: null },
  { name: 'Carla', accountId: null },
  { name: 'Zoé', accountId: null },
];

function render(def: FieldDef, value: string, people: ReturnType<typeof peopleFrom> | undefined): string {
  const field = createElement(FieldInput, { def, id: 'f', value, onChange: () => {} });
  const tree: ReactNode = people === undefined ? field : createElement(PeopleContext.Provider, { value: people }, field);
  return renderToStaticMarkup(tree);
}

describe('PIL-P — personnes proposées', () => {
  it('le nom du profil, sans compte', () => {
    expect(peopleFrom({ name: '  Camille  ' })).toEqual([{ name: 'Camille', accountId: null }]);
    expect(peopleFrom({ name: '' })).toEqual([]);
    // Profil pas encore lu : rien n'est proposé plutôt qu'une liste fausse.
    expect(peopleFrom(undefined)).toBeNull();
  });

  it('un champ « personne » sous le contexte se choisit dans la liste, sans saisie libre (D-319)', () => {
    const html = render(person, 'Sophie', listed);
    expect(html).toContain('<select id="f" data-person-picker="">');
    for (const n of ['Bruno', 'Carla', 'Zoé']) expect(html).toContain(`<option value="${n}">${n}</option>`);
    expect(html).toContain('<option value="\u0000add">Ajouter une personne…</option>');
    // Valeur enregistrée hors de la liste (donnée ancienne) : montrée, marquée « hors liste » ; aucune zone de saisie libre.
    expect(html).toContain('<option value="Sophie" selected="">Sophie (hors liste)</option>');
    expect(html).not.toContain('type="text"');
    expect(html).not.toContain('Vouliez-vous dire');
  });

  it('sans contexte (Studio, écran non prévu) : saisie de texte simple, aucune liste', () => {
    const html = render(person, 'Carla', undefined);
    expect(html).toContain('type="text"');
    expect(html).not.toContain('datalist');
    expect(html).not.toContain(' list=');
  });

  it('un champ « texte » ne reçoit jamais la liste, même sous le contexte', () => {
    const html = render(text, '', listed);
    expect(html).not.toContain('datalist');
  });

  it('aide « Vouliez-vous dire » : casse, accents, ponctuation, espaces ; jamais pour un autre nom ni pour le nom exact', () => {
    const people = listed;
    expect(closeChoice('carla', people)?.name).toBe('Carla');
    expect(closeChoice('  zoe ', people)?.name).toBe('Zoé');
    expect(closeChoice('Carla', people)).toBeNull();
    expect(closeChoice('Carla M.', people)).toBeNull();
    expect(closeChoice('Sophie', people)).toBeNull();
    expect(closeChoice('', people)).toBeNull();
    // Deux personnes proches de la saisie : aucune aide (ambiguïté), aucun choix fait à la place de la personne.
    const twins = [
      { name: 'Léa', accountId: 'a' },
      { name: 'LEA', accountId: 'b' },
    ];
    expect(closeChoice('lea', twins)).toBeNull();
    // D-319 : l'aide est montrée pendant l'ajout d'une personne (essai à l'écran : d319-fiches-personnes.spec.ts) ; une valeur enregistrée
    // voisine reste montrée « hors liste », sans rien corriger.
    const html = render(person, 'carla', people);
    expect(html).toContain('<option value="carla" selected="">carla (hors liste)</option>');
  });

  it('nom exact : la personne proposée ; deux personnes du même nom : ambigu, aucune', () => {
    const people = listed;
    expect(choiceNamed('Carla', people)).toEqual({ name: 'Carla', accountId: null });
    expect(choiceNamed(' Carla ', people)).toEqual({ name: 'Carla', accountId: null });
    expect(choiceNamed('carla', people)).toBeNull();
    expect(choiceNamed('Léa', [{ name: 'Léa', accountId: 'a' }, { name: 'Léa', accountId: 'b' }])).toBeNull();
  });

  it('aucune lecture par champ : le champ « personne » ne lit rien lui-même (garde de source)', () => {
    calls.length = 0;
    const people = listed;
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
        createElement(PeopleContext.Provider, { value: listed }, createElement(FieldInput, { def: person, id: 'f', value: v as never, onChange: () => {} })),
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
