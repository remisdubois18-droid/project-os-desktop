/**
 * Audit du 21/12/2026, DSA-20 et NOV-14 (point 3) — page de lecture d'une version de méthode : résumé juste sous le titre,
 * un seul bouton principal (« Utiliser pour un projet », règle du « Utiliser » de la galerie), versions rangées dans un
 * bloc replié « Versions (N) », grandes parties repliées avec leur nombre, aucun nom interne hors de « Détails techniques ».
 * Rendu statique + lecture des sources ; le parcours réel est prouvé à l'e2e (`dsa20-lecture-methode.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { MethodVersionRecord } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin';
import studioPageSource from '../../src/renderer/features/studio/StudioPage.tsx?raw';
import { withoutTags } from '../helpers/texte-html';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };
const { MethodOverview, MethodViewer, MethodDefinitionView } = await import('../../src/renderer/features/studio/MethodViewer');

const decode = (html: string) => html.replace(/&#x27;/g, '’').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const plain = (html: string) => decode(withoutTags(html.replace(/</g, ' <'))).replace(/\s+/g, ' ');

const record = {
  key: simpleMethod.key,
  version: simpleMethod.version,
  name: simpleMethod.name,
  status: 'published',
  origin: 'builtin',
  definition: simpleMethod,
  createdAt: '2026-11-08T10:00:00.000Z',
  createdBy: null,
  publishedAt: '2026-11-08T10:00:00.000Z',
  publishedBy: null,
  projectCount: 3,
  appliesTo: 'Petits projets du service',
  releaseNote: null,
  deprecation: null,
} as unknown as MethodVersionRecord;

/** Le rendu sans le bloc « Détails techniques ». */
const outsideTechnical = (html: string) => html.replace(/<details[^>]*data-method-technical[\s\S]*?<\/details>/, '');

/**
 * Noms internes de la méthode qui ne peuvent pas être des mots du texte (`builtin.simple`, `date_debut`…) : clé de la
 * méthode, des types, des champs. Les noms courts qui sont aussi des mots (« besoin », « lieu ») ne se distinguent pas
 * dans le texte : l'absence de `code.studio-key` hors du bloc les couvre.
 */
const internalNames = [simpleMethod.key, ...simpleMethod.projectFields.map((f) => f.key), ...simpleMethod.objectTypes.flatMap((t) => [t.key, ...t.fields.map((f) => f.key)])].filter((k) => /[._]/.test(k));

describe('résumé de la version (MethodOverview)', () => {
  const html = renderToStaticMarkup(createElement(MethodOverview, { record }));
  it('état, origine, « Fournie avec Project OS · 3 projets », « À quels projets », description', () => {
    const text = plain(html);
    expect(text).toContain('Publiée');
    expect(text).toContain('Fournie avec Project OS · 3 projets');
    expect(text).toContain('À quels projets : Petits projets du service');
    if (simpleMethod.description) expect(text).toContain(simpleMethod.description.slice(0, 40));
    expect(html).toContain('data-method-authorship');
  });
  it('aucun nom interne, ni la clé de la méthode', () => {
    expect(html).not.toContain('studio-key');
    expect(html).not.toContain(simpleMethod.key);
  });
});

describe('contenu de la version (MethodViewer)', () => {
  const html = decode(renderToStaticMarkup(createElement(MethodViewer, { record })));
  it('les grandes parties sont des blocs repliés dont le titre dit le nombre', () => {
    const parts = [...html.matchAll(/<details class="studio-lecture-pli"( open="")?>\s*<summary><h2 id="([^"]+)">([^<]*)<\/h2><\/summary>/g)].map((m) => [m[2], m[3], m[1] ?? '']);
    expect(parts).toEqual([
      ['sv-project', `Champs du projet (${simpleMethod.projectFields.length})`, ''],
      ['sv-types', `Types d’éléments (${simpleMethod.objectTypes.length})`, ''],
      ['sv-workflows', `Statuts (${simpleMethod.workflows.length})`, ''],
      ['sv-views', `Vues (${simpleMethod.views.length})`, ''],
      ['sv-dashboard', expect.stringMatching(/^Tableau de bord \(\d+\)$/), ''],
      ['sv-phases', `Étapes (${simpleMethod.phases.length})`, ''],
    ]);
  });
  it('aucun nom interne hors de « Détails techniques » (NOV-14)', () => {
    const outside = outsideTechnical(html);
    expect(outside).not.toContain('studio-key');
    const text = plain(outside);
    expect(internalNames.length).toBeGreaterThan(5);
    for (const name of internalNames) expect(text, name).not.toMatch(new RegExp(`(^|[^\\p{L}\\d_.])${name.replace(/\./g, '\\.')}([^\\p{L}\\d_]|$)`, 'u'));
  });
  it('« Détails techniques », replié : clé de la méthode, version, et chaque nom affiché avec son nom court', () => {
    const technical = /<details[^>]*data-method-technical[^>]*>([\s\S]*?)<\/details>/.exec(html);
    expect(technical).not.toBeNull();
    expect(technical![0]).not.toMatch(/<details[^>]*\bopen\b/);
    expect(technical![1]).toMatch(/^<summary>Détails techniques<\/summary>/);
    const text = plain(technical![1]!);
    expect(text).toContain(`Nom court de la méthode ${simpleMethod.key}`);
    expect(text).toContain(`Version ${simpleMethod.version}`);
    for (const t of simpleMethod.objectTypes) expect(text).toContain(`Type d’élément ${t.label} ${t.key}`);
    const f = simpleMethod.projectFields[0]!;
    expect(text).toContain(`Champ du projet ${f.label} ${f.key}`);
  });
  it('MethodDefinitionView seul : le même rendu replié, sans nom court de champ', () => {
    const view = decode(renderToStaticMarkup(createElement(MethodDefinitionView, { def: simpleMethod })));
    expect(view).not.toContain('studio-key');
    expect(view).not.toMatch(/<details[^>]*\bopen\b/);
  });
});

describe('page d’une version (StudioPage, lecture du source)', () => {
  const page = studioPageSource.slice(studioPageSource.indexOf('function VersionPage('), studioPageSource.indexOf('const maxVersion'));
  it('ordre : titre, résumé, actions, « Versions », changements, contenu', () => {
    const at = (needle: string) => {
      const i = page.indexOf(needle);
      expect(i, needle).toBeGreaterThan(-1);
      return i;
    };
    const order = ['<h1>', '<MethodOverview', 'data-version-actions', '<MethodVersions', '<ChangesAgainstPrevious', '<MethodViewer'].map(at);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it('un seul bouton principal, « Utiliser pour un projet », sous la règle du « Utiliser » de la galerie', () => {
    expect(page.match(/variant="primary"/g)).toHaveLength(1);
    expect(page).toMatch(/const canUse = summary\?\.status === 'published' && rights\.use;/);
    expect(page).toMatch(/\{canUse && \(\s*<Button variant="primary" onClick=\{\(\) => onUse\(\{ key: summary\.key, version: summary\.version \}\)\}>\s*Utiliser pour un projet\s*<\/Button>/);
    // « Utiliser pour un projet » ouvre la création d'un projet avec cette version (même fenêtre que la galerie).
    expect(studioPageSource).toMatch(/onUse=\{setUsing\}/);
  });
  it('rien ne disparaît : Copier, Nouvelle version, Exporter…, Archiver la version…, Restaurer restent secondaires', () => {
    for (const label of ['>Copier</Button>', '>Nouvelle version</Button>', '>Exporter…</Button>', '`Archiver la version ${version}…`', 'Restaurer\n']) expect(page, label).toContain(label);
  });
  it('plus de nom court de la méthode dans la page', () => {
    expect(page).not.toContain('studio-key');
  });
});
