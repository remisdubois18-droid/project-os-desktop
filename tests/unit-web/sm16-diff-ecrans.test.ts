/**
 * SM-16 — Écrans de « Ce qui change » : rendu statique de `ChangesView`, et lecture des sources de `PublishDialog.tsx`,
 * `StudioPage.tsx` et `ChangesView.tsx` (aucun appel d'API neuf, aucune écriture). Les gestes se prouvent à l'e2e
 * (`sm16-ce-qui-change.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { diffMethods } from '../../src/core/domain/method-diff';
import changesViewSource from '../../src/renderer/features/studio/ChangesView.tsx?raw';
import publishDialogSource from '../../src/renderer/features/studio/PublishDialog.tsx?raw';
import studioPageSource from '../../src/renderer/features/studio/StudioPage.tsx?raw';
import { atelier, ID_ATELIER } from '../fixtures/studio-diff/atelier';

vi.mock('../../src/renderer/api/client', async () =>
  (await import('../helpers/client-pin-mock')).withPinned({
    call: vi.fn(() => new Promise(() => undefined)),
    onAppEvent: () => () => undefined,
    toApiError: (e: unknown) => e,
  }),
);
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { ChangesView } = await import('../../src/renderer/features/studio/ChangesView');

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const render = (state: Parameters<typeof ChangesView>[0]['state'], level: 2 | 3 = 2) => renderToStaticMarkup(createElement(ChangesView, { state, level }));

describe('SM-16 — ChangesView', () => {
  const changes = diffMethods(atelier('1.0.0'), atelier('1.1.0'));
  const html = render({ kind: 'ready', previous: '1.0.0', changes });
  it('titre, version comparée, phrase de synthèse, détail au clavier', () => {
    expect(html).toContain('<h2');
    expect(plain(html)).toContain('Ce qui change');
    expect(plain(html)).toContain('Par rapport à la version 1.0.0');
    expect(plain(html)).toContain('+ 2 nouveaux documents, − 1 réunion supprimée, ~ 3 règles de la méthode modifiées, ~ 1 validation modifiée');
    expect(html).toContain('<details');
    expect(html).toContain('<summary');
    expect(plain(html)).toContain('Voir le détail');
  });
  it('une région nommée « Ce qui change »', () => {
    expect(html).toMatch(/<section[^>]*aria-labelledby="([^"]+)"/);
    const id = /aria-labelledby="([^"]+)"/.exec(html)![1]!;
    expect(html).toContain(`id="${id}"`);
  });
  it('le détail dit chaque élément par son nom, jamais par un identifiant', () => {
    const t = plain(html);
    expect(t).toContain('Charte de projet');
    expect(t).toContain('Comité de pilotage');
    for (const id of ID_ATELIER) expect(t, id).not.toContain(id);
  });
  it('un signe est toujours suivi de ses mots (le signe ne porte pas seul le sens)', () => {
    const items = html.match(/<li[^>]*>.*?<\/li>/g) ?? [];
    expect(items.length).toBeGreaterThanOrEqual(7);
    for (const li of items) expect(plain(li)).toMatch(/(ajouté|supprimé|modifié|renommé)/);
  });
  it('niveau de titre choisi (fenêtre de publication : 3)', () => {
    expect(render({ kind: 'ready', previous: '1.0.0', changes }, 3)).toContain('<h3');
  });
  it('première version, aucune différence, lecture en cours, lecture échouée', () => {
    expect(plain(render({ kind: 'first' }))).toContain('Première version de cette méthode : il n’y a rien à comparer.');
    expect(plain(render({ kind: 'ready', previous: '1.0.0', changes: diffMethods(atelier('1.0.0'), atelier('1.0.0')) }))).toContain('Aucune différence.');
    expect(plain(render({ kind: 'loading' }))).toContain('Comparaison avec la version précédente…');
    expect(plain(render({ kind: 'failed' }))).toContain('La comparaison avec la version précédente n’a pas pu être faite : rien n’est bloqué.');
  });
});

describe('SM-16 — sources : aucun appel neuf, aucune écriture', () => {
  it('ChangesView n’appelle que deux lectures existantes', () => {
    const calls = [...changesViewSource.matchAll(/call\(\s*'([^']+)'/g)].map((m) => m[1]);
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) expect(['methods.list', 'methods.get']).toContain(c);
  });
  it('la fenêtre de publication et la page d’une version posent le bloc', () => {
    expect(publishDialogSource).toContain('ChangesAgainstPrevious');
    expect(studioPageSource).toContain('ChangesAgainstPrevious');
  });
  it('le bouton et le texte de publication ne changent pas', () => {
    expect(publishDialogSource).toContain('publishButtonLabel(def.version');
    expect(publishDialogSource).toContain('PUBLISH_PARTS.strong');
  });
});
