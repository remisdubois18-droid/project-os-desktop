/**
 * SM-12 — Écrans de la galerie des méthodes, preuves unitaires (rendu statique et lecture des sources) : bandeau des quatre
 * chemins, rubriques, repliements, méthodes de référence et avertissement d'avant l'ajout, aucune clé en vue simple, carte dont
 * la lecture a échoué, attributs réservés aux essais existants, phrase d'ARB-R-08 (une par rubrique, une par page d'une version),
 * compte en lecture seule (rien de grisé), fenêtre de création, liste « Versions », sources de `StudioPage.tsx` et de
 * `extension-origins.ts`. Les gestes (clic, clavier, droits réels) se prouvent à l'e2e (`sm12-galerie.spec.ts`).
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MethodVersionSummary } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod_1_3_0 } from '../../src/core/methods/builtin';
import { buildGallery, contentKey, galleryRights, versionRows, type CardContent, type GalleryRights } from '../../src/core/studio/gallery';
import extensionOriginsSource from '../../src/renderer/features/projects/extension-origins.ts?raw';
import createDialogsSource from '../../src/renderer/features/studio/CreateDialogs.tsx?raw';
import libraryDialogSource from '../../src/renderer/features/studio/LibraryDialog.tsx?raw';
import studioPageSource from '../../src/renderer/features/studio/StudioPage.tsx?raw';

vi.mock('../../src/renderer/api/client', async () =>
  ({
    call: vi.fn(() => new Promise(() => undefined)),
    onAppEvent: () => () => undefined,
    toApiError: (e: unknown) => e,
  }),
);
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { MethodGallery } = await import('../../src/renderer/features/studio/MethodGallery');
const { MethodVersions } = await import('../../src/renderer/features/studio/MethodVersions');
const { CreateDialog } = await import('../../src/renderer/features/studio/CreateDialogs');

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const decode = (html: string) => html.replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/&amp;/g, '&');
const count = (text: string, part: string) => text.split(part).length - 1;

const summary = (over: Partial<MethodVersionSummary> = {}): MethodVersionSummary => ({
  key: 'user.atelier',
  version: '1.0.0',
  name: 'Méthode Atelier',
  description: '',
  status: 'published',
  origin: 'user',
  createdAt: '2026-10-01T10:00:00.000Z',
  publishedAt: '2026-10-02T10:00:00.000Z',
  projectCount: 0,
  deprecation: null,
  ...over,
});
const archived = (over: Partial<MethodVersionSummary> = {}): MethodVersionSummary =>
  summary({ status: 'deprecated', deprecation: { at: '2026-11-03T09:00:00.000Z', by: 'Paul', reason: 'remplacée' }, ...over });
const draft = (over: Partial<MethodVersionSummary> = {}): MethodVersionSummary => summary({ status: 'draft', publishedAt: null, ...over });
const atelierDef = (over: Partial<MethodDefinition> = {}): MethodDefinition => ({ ...structuredClone(phasesMethod_1_3_0), key: 'user.atelier', version: '1.0.0', name: 'Méthode Atelier', ...over });

const BUILTINS: MethodVersionSummary[] = [
  summary({ key: 'builtin.simple', version: '1.6.0', name: 'Méthode simple', origin: 'builtin' }),
  summary({ key: 'builtin.phases', version: '1.3.0', name: 'Méthode par phases', origin: 'builtin' }),
  summary({ key: 'builtin.blank', version: '1.1.0', name: 'Méthode vierge', origin: 'builtin' }),
  summary({ key: 'builtin.board', version: '1.2.0', name: 'Tableau libre', origin: 'builtin' }),
];
const ADMIN = galleryRights(() => true);
const READ_ONLY = galleryRights((m) => ['projects.create', 'studio.exportPack', 'studio.readPack'].includes(m));

const TABLE = createElement('table', { className: 'table studio-catalog' }, createElement('tbody', null, createElement('tr', { 'data-method': 'builtin.simple@1.6.0' }, createElement('td', null, 'builtin.simple'))));
const noop = () => undefined;
const gallery = (methods: MethodVersionSummary[], rights: GalleryRights, contents?: Map<string, CardContent>, children?: ReactElement) =>
  renderToStaticMarkup(createElement(MethodGallery, { gallery: buildGallery({ methods, rights, ...(contents ? { contents } : {}) }), onPath: noop, onAction: noop, onLibrary: noop }, children));

const RESTORE_NOTE = 'La version redevient proposée pour les nouveaux projets ; son contenu ne change pas.';
const ADD_NOTE = 'L’ajout est définitif (une version ajoutée peut ensuite être archivée).';

describe('bandeau « Créer une méthode » (E01b)', () => {
  const html = gallery(BUILTINS, ADMIN);
  it('quatre boutons, dans l’ordre, avec leur titre et leur phrase exacts', () => {
    expect(plain(html)).toContain('Créer une méthode');
    const band = html.slice(html.indexOf('data-gallery-paths'), html.indexOf('data-gallery-section'));
    const titles = [...band.matchAll(/<button[^>]*data-gallery-path="([a-z]+)"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => [m[1], plain(decode(m[2]!)).trim()]);
    expect(titles).toEqual([
      ['adapt', 'Adapter une méthode existante (recommandé)'],
      ['assistant', 'Créer avec un assistant'],
      ['import', 'Importer un fichier'],
      ['blank', 'Créer une méthode vide'],
    ]);
    for (const text of ['Partez d’une méthode proche de la vôtre ; l’originale ne change pas.', 'Quelques questions simples, puis un brouillon à essayer.', 'Une méthode exportée depuis Project OS.', 'Pour les personnes habituées.']) {
      expect(count(plain(decode(band)), text), text).toBe(1);
    }
  });
  it('le nom accessible de chaque bouton est son titre exact : la phrase est sa description (aria-describedby)', () => {
    const band = html.slice(html.indexOf('data-gallery-paths'), html.indexOf('data-gallery-section'));
    const buttons = [...band.matchAll(/<button[^>]*aria-describedby="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g)];
    expect(buttons).toHaveLength(4);
    for (const [, id, inner] of buttons) {
      // Le bouton ne contient que son titre ; la phrase est hors du bouton, sous l'identifiant cité.
      expect(inner).not.toContain('<span');
      expect(decode(band)).toMatch(new RegExp(`id="${id}"[^>]*>[^<]+\\.<`));
    }
    expect(band).not.toContain('aria-label');
  });
});

describe('page et rubriques (E01)', () => {
  const html = gallery([...BUILTINS, summary(), archived({ key: 'user.vieille', name: 'Vieille' })], ADMIN, undefined, TABLE);
  const text = plain(decode(html));
  it('titres des rubriques, dans l’ordre, avec leur nombre ; « Importées » masquée si vide', () => {
    const order = ['Créer une méthode', 'Fournies avec Project OS (10)', 'Méthodes de l’espace (1)', 'Archivées (1)', 'Méthodes prêtes à l’emploi : à ajouter si vous le souhaitez', 'Plus d’options'];
    const at = order.map((t) => text.indexOf(t));
    for (const [i, t] of order.entries()) expect(at[i], t).toBeGreaterThanOrEqual(0);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(text).not.toContain('Importées');
    expect(plain(decode(gallery([...BUILTINS, summary({ key: 'user.venue', name: 'Venue', origin: 'imported' })], ADMIN)))).toContain('Importées (1)');
  });
  it('« Archivées » et « Plus d’options » sont repliés au rendu ; « Plus d’options » porte la classe du harnais et contient le tableau', () => {
    const details = [...html.matchAll(/<details([^>]*)>\s*<summary[^>]*>([^<]*)</g)].map((m) => [decode(m[2]!), m[1]!]);
    const archivees = details.find(([s]) => s!.startsWith('Archivées'))!;
    const plus = details.find(([s]) => s === 'Plus d’options')!;
    expect(archivees[1]).not.toMatch(/\bopen\b/);
    expect(plus[1]).not.toMatch(/\bopen\b/);
    expect(plus[1]).toMatch(/class="[^"]*\bstudio-more\b/);
    expect(archivees[1]).not.toMatch(/studio-more|studio-reglages/);
    const inside = html.slice(html.indexOf('Plus d’options') > 0 ? html.indexOf('Plus d’options') : html.indexOf('Plus d&#x27;options'));
    expect(decode(inside)).toContain('Toutes les versions');
    expect(inside).toContain('<table');
  });
  it('texte de la rubrique des méthodes de référence, et le bouton gardé « Méthodes prêtes à l’emploi… »', () => {
    expect(text).toContain('Les méthodes de référence sont montrées d’office, dans leur ordre de priorité. Aucune n’est imposée : la « Méthode simple » reste proposée par défaut à chaque nouveau projet.');
    expect(text).not.toContain('Les dix méthodes de référence');
    expect(decode(html)).toMatch(/<button[^>]*>Méthodes prêtes à l’emploi…<\/button>/);
  });
  it('aucune table dans la galerie hors « Plus d’options » ; les cartes sont une liste', () => {
    // « Nouvelle méthode… » (S4, D-448) est aussi un `details.studio-more` : la coupe se fait au repli « Plus d’options ».
    const before = html.slice(0, html.search(/<details[^>]*studio-gallery-more/));
    expect(before).not.toContain('<table');
    expect(before).toMatch(/<ul[^>]*>\s*<li[^>]*data-gallery-card/);
    expect(gallery(BUILTINS, ADMIN)).not.toContain('<table');
  });
});

describe('aucune clé, aucun attribut des essais existants', () => {
  const methods = [...BUILTINS, summary({ appliesTo: 'Travaux' }), draft({ version: '1.1.0' }), archived({ key: 'user.vieille', name: 'Vieille' }), summary({ key: 'pret.agile', name: 'Agile itératif', origin: 'imported' })];
  const html = gallery(methods, ADMIN, new Map([[contentKey('user.atelier', '1.0.0'), { state: 'read', definition: atelierDef() } as CardContent]]));
  it('ni « builtin. », ni « user. », ni « pret. » dans le rendu de la vue simple (texte et attributs)', () => {
    expect(html).not.toMatch(/builtin\.|user\.|pret\./);
    expect(plain(decode(html))).not.toMatch(/\(s\)/);
  });
  it('ni data-method, ni data-origin, ni data-deprecation, ni data-applies-to, ni les autres attributs lus par des essais existants', () => {
    for (const attr of ['data-method', 'data-origin', 'data-deprecation', 'data-applies-to', 'data-release-note', 'data-method-versions', 'data-method-authorship', 'data-library']) expect(html, attr).not.toContain(attr);
    const rows = versionRows({ methods: [summary({ version: '2.0.0' }), archived(), draft({ version: '2.1.0' })], key: 'user.atelier', shown: '2.0.0', rights: ADMIN, formatDate: () => 'le 3 novembre' });
    const list = renderToStaticMarkup(createElement(MethodVersions, { rows, headerNoteId: null, onAction: noop }));
    // Le bloc « Versions (N) » est un tableau depuis l'audit du 21/12/2026 (DSA-20) : il ne porte aucun attribut lu ailleurs.
    for (const attr of ['data-method', 'data-origin', 'data-deprecation', 'data-applies-to']) expect(list, attr).not.toContain(attr);
    expect(list).not.toMatch(/builtin\.|user\.|pret\./);
  });
  it('les lignes d’une carte lue : étapes, points de validation, « Utilisée par », « À quels projets »', () => {
    const text = plain(decode(html));
    expect(text).toContain('Publiée · version 1.0.0 · Brouillon 1.1.0 en cours');
    expect(text).toContain('3 étapes : Cadrage → Réalisation → Clôture');
    expect(text).toContain('3 points de validation');
    expect(text).toContain('À quels projets : Travaux');
  });
});

describe('carte dont la lecture a échoué', () => {
  it('la phrase fixe ; ni clé, ni « empreinte », ni le message du noyau ; les autres cartes complètes', () => {
    const contents = new Map<string, CardContent>([
      [contentKey('user.atelier', '1.0.0'), { state: 'failed' }],
      [contentKey('user.autre', '1.0.0'), { state: 'read', definition: atelierDef({ key: 'user.autre', name: 'Autre' }) }],
    ]);
    const html = gallery([...BUILTINS, summary({ projectCount: 2 }), summary({ key: 'user.autre', name: 'Autre' })], ADMIN, contents);
    const text = plain(decode(html));
    expect(count(text, 'Le contenu de cette méthode n’a pas pu être lu.')).toBe(1);
    expect(text).not.toMatch(/empreinte|altérée|user\.atelier/);
    expect(text).toContain('Utilisée par 2 projets');
    expect(decode(html)).toContain('aria-label="Ouvrir la version 1.0.0 de « Méthode Atelier »"');
    expect(text).toContain('3 étapes : Cadrage → Réalisation → Clôture');
    expect(html).toMatch(/data-gallery-content="failed"/);
    expect(count(html, 'data-gallery-content="read"')).toBe(1);
  });
});

describe('méthodes de référence : avertissement d’avant l’ajout', () => {
  it('la phrase de la fenêtre actuelle, mot pour mot, une fois, citée par chaque « Ajouter … à l’espace »', () => {
    expect(libraryDialogSource).toContain(ADD_NOTE);
    const html = decode(gallery(BUILTINS, ADMIN));
    expect(count(plain(html), ADD_NOTE)).toBe(1);
    const id = /<p[^>]*id="([^"]+)"[^>]*>L’ajout est définitif/.exec(html)![1]!;
    const adds = [...html.matchAll(/<button[^>]*aria-label="Ajouter à l’espace la méthode « [^"]+ »"[^>]*>/g)].map((m) => m[0]);
    expect(adds).toHaveLength(6);
    for (const b of adds) expect(b).toContain(`aria-describedby="${id}"`);
    expect(count(plain(html), 'Pas encore dans l’espace')).toBe(6);
  });
  it('absente pour un compte qui ne peut pas ajouter ; les six cartes restent visibles', () => {
    const html = decode(gallery(BUILTINS, READ_ONLY));
    expect(plain(html)).not.toContain('L’ajout est définitif');
    expect(html).not.toMatch(/Ajouter « /);
    expect(count(plain(html), 'Pas encore dans l’espace')).toBe(6);
  });
});

describe('phrase d’ARB-R-08', () => {
  it('galerie : une par rubrique qui montre un « Restaurer », jamais une par carte ; chaque « Restaurer » la cite', () => {
    const methods = [...BUILTINS.filter((m) => m.key !== 'builtin.blank'), archived({ key: 'builtin.blank', name: 'Méthode vierge', origin: 'builtin', version: '1.1.0' }), archived({ key: 'user.a', name: 'Ancienne A' }), archived({ key: 'user.b', name: 'Ancienne B' })];
    const html = decode(gallery(methods, ADMIN));
    expect(count(plain(html), RESTORE_NOTE)).toBe(2);
    const ids = [...html.matchAll(/<p[^>]*id="([^"]+)"[^>]*>La version redevient proposée/g)].map((m) => m[1]!);
    expect(new Set(ids).size).toBe(2);
    const restores = [...html.matchAll(/<button[^>]*aria-label="Restaurer la version [^"]+"[^>]*>/g)].map((m) => m[0]);
    expect(restores).toHaveLength(3);
    for (const b of restores) expect(ids.some((id) => b.includes(`aria-describedby="${id}"`)), b).toBe(true);
    // Sans le droit de restaurer : ni bouton, ni phrase.
    const lecteur = decode(gallery(methods, READ_ONLY));
    expect(plain(lecteur)).not.toContain(RESTORE_NOTE);
    expect(lecteur).not.toMatch(/aria-label="Restaurer/);
  });
  it('liste « Versions » : aucune quand l’en-tête la porte, une sinon ; chaque « Restaurer » cite un identifiant présent', () => {
    const methods = [summary({ version: '2.0.0' }), archived({ version: '1.0.0' }), archived({ version: '1.1.0' })];
    const rows = (shown: string) => versionRows({ methods, key: 'user.atelier', shown, rights: ADMIN, formatDate: () => 'le 3 novembre' });
    // Page d'une version publiée : l'en-tête ne porte pas la phrase, la liste en rend une.
    const own = decode(renderToStaticMarkup(createElement(MethodVersions, { rows: rows('2.0.0'), headerNoteId: null, onAction: noop })));
    expect(count(plain(own), RESTORE_NOTE)).toBe(1);
    const id = /<p[^>]*id="([^"]+)"[^>]*>La version redevient proposée/.exec(own)![1]!;
    const restores = [...own.matchAll(/<button[^>]*aria-label="Restaurer la version [^"]+"[^>]*>/g)].map((m) => m[0]);
    expect(restores).toHaveLength(2);
    for (const b of restores) expect(b).toContain(`aria-describedby="${id}"`);
    // Page d'une version archivée : l'en-tête la porte déjà (identifiant gardé dans StudioPage.tsx), la liste n'en rend aucune.
    const header = decode(renderToStaticMarkup(createElement(MethodVersions, { rows: rows('1.1.0'), headerNoteId: 'note-de-l-en-tete', onAction: noop })));
    expect(plain(header)).not.toContain(RESTORE_NOTE);
    const others = [...header.matchAll(/<button[^>]*aria-label="Restaurer la version [^"]+"[^>]*>/g)].map((m) => m[0]);
    expect(others).toHaveLength(1);
    expect(others[0]).toContain('aria-describedby="note-de-l-en-tete"');
    expect(studioPageSource).toMatch(/id=\{`restore-version-note-/);
    expect(studioPageSource).toMatch(/headerNoteId=\{/);
    expect(count(studioPageSource, RESTORE_NOTE)).toBe(1);
  });
});

describe('compte en lecture seule', () => {
  const html = decode(gallery([...BUILTINS, summary(), archived({ key: 'user.vieille', name: 'Vieille' }), draft({ key: 'user.neuf', name: 'Neuf' })], READ_ONLY));
  it('ni bandeau, ni « Copier », ni « Nouvelle version », ni « Archiver », ni « Restaurer », ni « Ajouter »', () => {
    expect(html).not.toContain('data-gallery-paths');
    expect(plain(html)).not.toContain('Créer une méthode');
    for (const name of ['Copier la version', 'Nouvelle version depuis', 'Archiver la version', 'Restaurer la version', 'Ajouter « ']) expect(html, name).not.toContain(name);
  });
  it('« Utiliser », « Ouvrir » et « Exporter la version… » restent', () => {
    expect(html).toContain('aria-label="Utiliser la version 1.0.0 de « Méthode Atelier »"');
    expect(html).toContain('aria-label="Ouvrir la version 1.0.0 de « Méthode Atelier »"');
    expect(html).toContain('aria-label="Plus d’actions pour « Méthode Atelier »"');
    expect(html).toContain('aria-label="Ouvrir le brouillon 1.0.0 de « Neuf »"');
  });
  it('aucun contrôle désactivé ni grisé', () => {
    expect(html).not.toMatch(/\sdisabled(=|\s|>)/);
    expect(html).not.toContain('aria-disabled');
  });
});

describe('« Plus ▾ »', () => {
  it('bouton nommé, replié au rendu (aria-expanded="false"), absent quand il serait vide', () => {
    const html = decode(gallery([...BUILTINS, summary(), draft({ key: 'user.neuf', name: 'Neuf' })], ADMIN));
    expect(html).toMatch(/<button[^>]*aria-expanded="false"[^>]*aria-label="Plus d’actions pour « Méthode Atelier »"|<button[^>]*aria-label="Plus d’actions pour « Méthode Atelier »"[^>]*aria-expanded="false"/);
    expect(html).not.toContain('Plus d’actions pour « Neuf »');
    const sansRien = decode(gallery([summary()], galleryRights((m) => m === 'projects.create')));
    expect(sansRien).not.toContain('Plus d’actions pour');
  });
});

describe('fenêtre de création', () => {
  const methods = [...BUILTINS, summary()];
  const dialog = (request: Parameters<typeof CreateDialog>[0]['request']) => decode(renderToStaticMarkup(createElement(CreateDialog, { request, methods, onClose: noop, onCreated: noop })));
  const more = (html: string) => /<details[^>]*class="[^"]*\bstudio-more\b[^"]*"[^>]*>([\s\S]*?)<\/details>/.exec(html)?.[1] ?? '';
  it('adapter : titre, « Partir de » sans valeur d’office, nom court et numéro sous « Plus d’options »', () => {
    const html = dialog({ kind: 'copy' });
    expect(plain(html)).toContain('Adapter une méthode existante');
    expect(html).toMatch(/<label[^>]*for="studio-create-from"[^>]*>[\s\S]*?Partir de/);
    expect(html).toMatch(/<option value="" selected="">/);
    // ERG-09, STU-13 : la dernière version de chaque méthode, sous son seul nom (sans numéro de version).
    expect(html).toMatch(/<option value="builtin\.simple@1\.6\.0">Méthode simple<\/option>/);
    expect(html).toMatch(/<option value="user\.atelier@1\.0\.0">Méthode Atelier<\/option>/);
    expect(plain(html)).not.toContain('— version');
    expect(html).not.toMatch(/<option[^>]*>[^<]*(builtin\.|user\.)/);
    expect(more(html)).toContain('Nom court de la méthode');
    expect(more(html)).toContain('Numéro de version');
    expect(html).toMatch(/<details[^>]*studio-more[^>]*>\s*<summary[^>]*>Plus d’options<\/summary>/);
    expect(html.replace(more(html), '')).not.toContain('Nom court de la méthode');
    expect(plain(html)).toContain('Créer le brouillon');
    expect(plain(html)).toContain('Nom de la méthode');
    // Le bouton attend le choix, et dit pourquoi.
    expect(plain(html)).toContain('Choisissez d’abord la méthode de départ.');
  });
  it('copier depuis une carte : la méthode de départ est déjà choisie, le nom proposé suit', () => {
    const html = dialog({ kind: 'copy', from: summary() });
    expect(plain(html)).toContain('Adapter une méthode existante');
    expect(html).toMatch(/<option[^>]*selected=""[^>]*>Méthode Atelier<\/option>/);
    expect(html).toContain('value="Méthode Atelier (copie)"');
    expect(plain(html)).not.toContain('Choisissez d’abord la méthode de départ.');
  });
  it('méthode vide : titre, nom seul en vue simple, nom court et numéro sous « Plus d’options », pas de « Partir de »', () => {
    const html = dialog({ kind: 'blank' });
    expect(plain(html)).toContain('Créer une méthode vide');
    expect(plain(html)).not.toContain('Partir de');
    expect(more(html)).toContain('Nom court de la méthode');
    expect(more(html)).toContain('Numéro de version');
    expect(html.replace(more(html), '')).not.toContain('Numéro de version');
  });
  it('nouvelle version : le numéro reste visible, pas de nom court', () => {
    const html = dialog({ kind: 'version', from: summary() });
    expect(plain(html)).toContain('Nouvelle version de « Méthode Atelier »');
    expect(more(html)).toBe('');
    expect(plain(html)).toContain('Numéro de version');
    expect(plain(html)).not.toContain('Nom court de la méthode');
    expect(html).toContain('value="1.1.0"');
  });
  it('la création est un appel direct (V1 locale sans droits, D-428)', () => {
    expect(createDialogsSource).toMatch(/\bcall\('methods\.createDraft'/);
  });
});

describe('liste « Versions » (E12)', () => {
  const methods = [summary({ version: '2.1.0' }), summary({ version: '2.0.0' }), archived({ version: '1.0.0' }), draft({ version: '2.2.0' })];
  const rows = versionRows({ methods, key: 'user.atelier', shown: '2.1.0', rights: ADMIN, formatDate: () => 'le 3 novembre' });
  const html = decode(renderToStaticMarkup(createElement(MethodVersions, { rows, headerNoteId: null, onAction: noop })));
  const cells = (row: string) => [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => plain(m[1]!).trim());
  const bodyRows = () => [...(/<tbody>([\s\S]*?)<\/tbody>/.exec(html)?.[1] ?? '').matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((m) => m[0]);
  it('bloc replié « Versions (N) », tableau Version / État / Action, brouillons puis versions dans l’ordre (DSA-20)', () => {
    expect(html).toMatch(/^<details[^>]*data-gallery-versions[^>]*>\s*<summary><h2>Versions \(4\)<\/h2><\/summary>/);
    expect(html).not.toMatch(/<details[^>]*\bopen\b/);
    expect([...html.matchAll(/<th scope="col">([^<]*)<\/th>/g)].map((m) => m[1])).toEqual(['Version', 'État', 'Action']);
    expect(bodyRows().map((r) => cells(r).slice(0, 2))).toEqual([
      ['2.2.0', 'Brouillon'],
      ['2.1.0', 'Publiée (version affichée)'],
      ['2.0.0', 'Publiée'],
      ['1.0.0', 'Archivée le 3 novembre par Paul : remplacée'],
    ]);
    // Colonne « Action » : chaque bouton est dans la troisième cellule de sa ligne.
    for (const r of bodyRows()) expect(cells(r)).toHaveLength(3);
    expect(bodyRows().map((r) => /<td class="studio-lecture-action">([\s\S]*?)<\/td>/.exec(r)![1]!.match(/<button/g)?.length ?? 0)).toEqual([1, 0, 1, 2]);
  });
  it('la ligne de la version affichée porte aria-current, les autres non', () => {
    expect(bodyRows().map((r) => /^<tr[^>]*aria-current="true"/.test(r))).toEqual([false, true, false, false]);
  });
  it('noms des boutons ; aucune action sur la version affichée', () => {
    const names = [...html.matchAll(/aria-label="([^"]+)"/g)].map((m) => m[1]);
    expect(names).toEqual(['Ouvrir le brouillon 2.2.0 de « Méthode Atelier »', 'Ouvrir la version 2.0.0 de « Méthode Atelier »', 'Ouvrir la version 1.0.0 de « Méthode Atelier »', 'Restaurer la version 1.0.0 de « Méthode Atelier »']);
    expect(html).toMatch(/2\.1\.0<\/td><td>Publiée[\s\S]*?version affichée/);
  });
  it('une méthode qui n’a qu’une version : pas de liste', () => {
    const one = versionRows({ methods: [summary()], key: 'user.atelier', shown: '1.0.0', rights: ADMIN, formatDate: () => '' });
    expect(renderToStaticMarkup(createElement(MethodVersions, { rows: one, headerNoteId: null, onAction: noop }))).toBe('');
  });
});

describe('sources', () => {
  it('StudioPage : « Retour aux méthodes » ; plus de « Retour au catalogue », de « Trois façons de commencer » ni de mot « catalogue » à l’écran', () => {
    expect(studioPageSource).toContain('Retour aux méthodes');
    expect(studioPageSource).not.toContain('Retour au catalogue');
    expect(studioPageSource).not.toContain('Trois façons de commencer');
    expect(studioPageSource).toContain('Toutes les versions des méthodes');
    expect(studioPageSource).not.toContain('Catalogue des méthodes');
    for (const old of ['Créer ma méthode\n', 'Importer un pack…', '>Nouvelle méthode<']) expect(studioPageSource, old).not.toContain(old);
  });
  it('StudioPage : le tableau et la page d’une version lisent le droit de « Copier », « Nouvelle version », « Exporter », « Modifier »', () => {
    expect(studioPageSource).toContain('useGalleryRights(');
    // Tableau « Toutes les versions ».
    expect(studioPageSource).toMatch(/canCreate && \(\s*<Button size="sm" aria-label=\{`Copier \$\{label\}`\}/);
    expect(studioPageSource).toMatch(/canCreate && m\.origin !== 'builtin' && !isLibraryKey\(m\.key\) && \(\s*<Button size="sm" aria-label=\{`Nouvelle version de \$\{label\}`\}/);
    expect(studioPageSource).toMatch(/canExport && \(\s*<Button size="sm" aria-label=\{`Exporter \$\{label\}`\}/);
    expect(studioPageSource).toMatch(/aria-label=\{`\$\{canEdit \? 'Modifier' : 'Ouvrir'\} \$\{label\}`\}/);
    // Page d'une version.
    expect(studioPageSource).toMatch(/rights\.createDraft && <Button onClick=\{\(\) => onCreate\(\{ kind: 'copy', from: summary \}\)\}>Copier<\/Button>/);
    expect(studioPageSource).toMatch(/rights\.createDraft && summary\.origin !== 'builtin' && !isLibraryKey\(summary\.key\) && <Button/);
    expect(studioPageSource).toMatch(/rights\.exportPack && summary\.status !== 'draft' && <Button onClick=\{\(\) => onExport\(summary\)\}>Exporter…<\/Button>/);
  });
  it('StudioPage garde le tableau, ses noms et ses attributs (les essais existants les lisent)', () => {
    expect(studioPageSource).toContain('data-method={`${m.key}@${m.version}`}');
    expect(studioPageSource).toContain('aria-label={`Consulter ${label}`}');
    expect(studioPageSource).toContain('<MethodGallery');
    expect(studioPageSource).toContain('<MethodVersions');
    expect(studioPageSource).toContain('<NewProjectWizard');
    expect(studioPageSource).toMatch(/initialMethod=\{/);
  });
  it('extension-origins : lecture directe (V1 locale sans droits, D-428), relue aux changements d’extension', () => {
    expect(extensionOriginsSource).toMatch(/[^A-Za-z]call\('extensions\.origins', \{\}\)/);
    expect(extensionOriginsSource).toMatch(/entityKind\.startsWith\('access'\)/);
    expect(extensionOriginsSource).toContain('export function extensionOriginText(');
  });
});
