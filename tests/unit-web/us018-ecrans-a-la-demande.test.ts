/**
 * US-018 (audit du 2026-12-11, ARCH-04 ; D-327) — écrans chargés à la demande : « Chargement… » tant que le morceau n'est pas lu,
 * l'écran lui-même ensuite (sans attente) ; une lecture manquée est réessayée ; la lecture en tâche de fond prend tous les écrans,
 * y compris ceux déclarés après son départ. Garde : les écrans lourds de l'espace ne sont plus importés de façon statique.
 * (Fichier `.test.ts` : la configuration des essais ne prend que ce suffixe dans `tests/unit-web`.)
 */
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { lazyScreen, preloadLazyScreens, preloadScreen } from '../../src/renderer/components/lazy-screen';
import { cheminDe } from './chemin-fichier';

const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string };

const flush = () => new Promise((r) => setTimeout(r, 0));
const Hello = ({ name }: { name: string }) => createElement('p', null, `Bonjour ${name}`);

describe('lazyScreen', () => {
  it('affiche « Chargement… » avant la lecture du morceau, puis l’écran directement', async () => {
    let reads = 0;
    const Screen = lazyScreen(async () => {
      reads += 1;
      return { Hello };
    }, 'Hello');
    expect(renderToStaticMarkup(createElement(Screen, { name: 'Rémis' }))).toContain('Chargement…');
    preloadScreen(Screen);
    await flush();
    expect(renderToStaticMarkup(createElement(Screen, { name: 'Rémis' }))).toBe('<p>Bonjour Rémis</p>');
    preloadScreen(Screen);
    await flush();
    expect(reads).toBe(1);
  });

  it('réessaie une lecture manquée au prochain affichage', async () => {
    let fail = true;
    const Screen = lazyScreen(async () => {
      if (fail) throw new Error('lecture impossible');
      return { Hello };
    }, 'Hello');
    preloadScreen(Screen);
    await flush();
    expect(renderToStaticMarkup(createElement(Screen, { name: 'A' }))).toContain('Chargement…');
    await flush();
    fail = false;
    preloadScreen(Screen);
    await flush();
    expect(renderToStaticMarkup(createElement(Screen, { name: 'A' }))).toBe('<p>Bonjour A</p>');
  });

  it('lit en tâche de fond tous les écrans, y compris ceux déclarés après le départ', async () => {
    const read: string[] = [];
    const make = (key: string): ComponentType<{ name: string }> =>
      lazyScreen(async () => {
        read.push(key);
        return { Hello };
      }, 'Hello');
    make('avant');
    preloadLazyScreens();
    make('après');
    for (let i = 0; i < 40 && read.length < 2; i += 1) await new Promise((r) => setTimeout(r, 60));
    expect(read).toEqual(expect.arrayContaining(['avant', 'après']));
  });
});

describe('écrans lourds hors du démarrage', () => {
  const source = (p: string) => fs.readFileSync(cheminDe(new URL(`../../src/renderer/${p}`, import.meta.url)), 'utf8');

  it('le cadre de l’espace et ses pages principales sont lus à la demande', () => {
    expect(source('App.tsx')).not.toMatch(/import \{[^}]*\bWorkspaceLayout\b[^}]*\} from/);
    const layout = source('shell/WorkspaceLayout.tsx');
    for (const page of ['ProjectPage', 'ProjectsPage', 'AllMeetingsPage', 'MyWorkPage', 'HelpPage']) {
      expect(layout).not.toMatch(new RegExp(`import \\{[^}]*\\b${page}\\b[^}]*\\} from`));
      expect(layout).toContain(`lazyScreen(() => import(`);
    }
  });

  it('la bibliothèque des méthodes (~1 Mo) n’est pas importée de façon statique par un composant commun', () => {
    expect(source('components/reserve-follow.tsx')).not.toMatch(/^import .*core\/methods\/library/m);
  });
});
