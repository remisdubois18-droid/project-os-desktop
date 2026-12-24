/** Relecture, documents-5 : la recherche de l'onglet Documents plie les mêmes signes que la recherche générale (apostrophes, œ, espaces). */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { excerptOfPhrase, searchFold } from '../../src/core/domain/search-text';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Hébergement', methodKey: NOTE_METHOD_KEY, fields: {} })).id;
});
afterEach(() => env.cleanup());

const add = (title: string, text: string) =>
  app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: writeDocx(join(env.root, `${title.replace(/\W/g, '')}.docx`), p(text), 'x'), title });
const search = async (query: string) => (await app.call('documents.search', { projectId, query })).map((h) => ({ title: h.document.item.title, matchedIn: h.matchedIn, excerpt: h.excerpt }));

describe('recherche de l’onglet Documents', () => {
  it('apostrophe du clavier, « oeuvre », « d\'art », espace insécable : comme la recherche générale', async () => {
    await add('Page', 'L’hébergeur livre une œuvre d’art à 1\u202f200\u00a0euros');
    for (const query of ['l\'hébergeur', 'l’hébergeur', 'hebergeur', 'oeuvre', 'œuvre', 'ŒUVRE', 'd\'art', '1 200 euros']) {
      expect(await search(query), query).toEqual([{ title: 'Page', matchedIn: ['text'], excerpt: expect.stringContaining('livre une œuvre d’art') }]);
      expect((await app.call('search.run', { query })).total, `recherche générale : ${query}`).toBeGreaterThan(0);
    }
  });

  it('titre plié de la même façon ; les mots d’une requête restent une suite', async () => {
    await add('L’œuvre à livrer', 'Texte neutre');
    expect((await search('l\'oeuvre a')).map((h) => h.matchedIn)).toEqual([['title']]);
    expect(await search('livrer oeuvre')).toEqual([]);
    expect(await search('neutre texte')).toEqual([]);
    expect(await search('texte   neutre')).toHaveLength(1);
  });

  it('l’extrait entoure le mot trouvé, même après beaucoup de « œ »', async () => {
    await add('Long', `${'œ'.repeat(400)} début ${'mot '.repeat(40)}la cible exacte ${'suite '.repeat(40)}`);
    const [hit] = await search('cible exacte');
    expect(hit!.excerpt).toMatch(/^….*la cible exacte suite.*…$/);
    expect(hit!.excerpt!.length).toBeLessThanOrEqual('cible exacte'.length + 122);
    expect(hit!.excerpt).not.toContain('œ');
  });
});

describe('extrait d’une suite de mots', () => {
  const at = (text: string, words: string) => {
    const from = searchFold(text).indexOf(searchFold(words));
    return excerptOfPhrase(text, from, searchFold(words).length);
  };
  it('texte court entier ; coupes marquées ; jamais au milieu d’un signe', () => {
    expect(at('Une œuvre d’art', 'oeuvre')).toBe('Une œuvre d’art');
    expect(at(`${'a'.repeat(100)} cible`, 'cible')).toBe(`…${'a'.repeat(59)} cible`);
    expect(at(`cible ${'b'.repeat(100)}`, 'cible')).toBe(`cible ${'b'.repeat(59)}…`);
    // Trente caractères de deux unités de chaque côté, aucun coupé en deux.
    expect(at(`a${'😀'.repeat(80)}cible${'😀'.repeat(80)}`, 'cible')).toBe(`…${'😀'.repeat(30)}cible${'😀'.repeat(30)}…`);
  });

  it('long texte : le temps reste proportionnel', () => {
    const text = `${'Œuvre élevée, '.repeat(150_000)}cible finale`;
    const start = performance.now();
    expect(at(text, 'cible finale')).toMatch(/^….*Œuvre élevée, cible finale$/);
    expect(performance.now() - start).toBeLessThan(5_000);
  });
});
