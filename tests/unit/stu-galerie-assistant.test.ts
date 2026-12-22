/**
 * Audit du 21/12/2026, chantier studio-assistant — règles pures de la galerie et de la fenêtre « Adapter une méthode existante » :
 * - STU-10 : une méthode publiée avec un brouillon en cours offre « Reprendre le brouillon x.y.z » sur sa carte, avec sa pastille ;
 * - STU-13, ERG-09 : « Partir de » ne propose d'abord que la dernière version de chaque méthode, sous son seul nom ; les anciennes
 *   sur demande, marquées ; la version déjà choisie par « Copier » reste dans la liste ;
 * - STU-06 : deux méthodes de même nom se distinguent par leur origine (liste et cartes) ; un nom déjà pris est signalé, avec un nom
 *   libre proposé ; ERG-22 : le bouton qui déplie les chemins n'a plus de points de suspension.
 */
import { describe, expect, it } from 'vitest';
import type { MethodVersionSummary } from '../../src/core/contracts/entities';
import { buildGallery, GALLERY, choiceOrigin, galleryRights, originWord, sameNameWarning, sourceChoices } from '../../src/core/studio/gallery';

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
const ADMIN = galleryRights(() => true);
const SIMPLE = ['1.3.0', '1.6.0', '1.13.0', '1.14.0'].map((version) => summary({ key: 'builtin.simple', version, name: 'Méthode simple', origin: 'builtin' }));
const PHASES = ['1.0.0', '1.11.0'].map((version) => summary({ key: 'builtin.phases', version, name: 'Méthode par phases', origin: 'builtin' }));

describe('STU-10 — reprendre le brouillon depuis la carte', () => {
  it('publiée avec un brouillon : « Reprendre le brouillon 1.1.0 » en premier, visant le brouillon ; pastille « Brouillon en cours »', () => {
    const g = buildGallery({ methods: [summary(), summary({ version: '1.1.0', status: 'draft', publishedAt: null })], rights: ADMIN });
    const c = g.sections.flatMap((s) => s.cards).find((x) => x.key === 'user.atelier')!;
    expect(c.version).toBe('1.0.0');
    expect(c.badge).toBe(GALLERY.draftBadge);
    expect(c.actions[0]).toEqual({ kind: 'openDraft', version: '1.1.0', label: 'Reprendre le brouillon 1.1.0', name: 'Reprendre le brouillon 1.1.0 de « Méthode Atelier »', menu: false });
    expect(c.actions.slice(1).map((a) => a.kind)).toEqual(['use', 'open', 'copy', 'newVersion', 'export', 'archive']);
  });
  it('sans brouillon, ou brouillon jamais publié : ni pastille ni reprise en plus', () => {
    const g = buildGallery({ methods: [summary(), summary({ key: 'user.neuve', name: 'Neuve', status: 'draft', publishedAt: null })], rights: ADMIN });
    const cards = g.sections.flatMap((s) => s.cards);
    expect(cards.find((c) => c.key === 'user.atelier')!.badge).toBeNull();
    expect(cards.find((c) => c.key === 'user.atelier')!.actions.some((a) => a.label.startsWith('Reprendre'))).toBe(false);
    expect(cards.find((c) => c.key === 'user.neuve')!.actions.map((a) => a.kind)).toEqual(['openDraft']);
  });
});

describe('STU-13, ERG-09 — « Partir de »', () => {
  const methods = [...SIMPLE, ...PHASES, summary(), summary({ key: 'builtin.simple', version: '1.15.0', status: 'draft', origin: 'builtin', name: 'Méthode simple' })];
  it('d’office : une entrée par méthode, la dernière publiée, sans numéro ; fournies d’abord', () => {
    const c = sourceChoices(methods, false);
    expect(c.map((x) => [x.label, x.summary.version, x.latest])).toEqual([
      ['Méthode simple', '1.14.0', true],
      ['Méthode par phases', '1.11.0', true],
      ['Méthode Atelier', '1.0.0', true],
    ]);
  });
  it('anciennes versions demandées : après la dernière de leur méthode, de la plus récente à la plus ancienne, marquées', () => {
    const c = sourceChoices(methods, true).map((x) => x.label);
    expect(c).toEqual([
      'Méthode simple',
      'Méthode simple — version 1.13.0 (ancienne)',
      'Méthode simple — version 1.6.0 (ancienne)',
      'Méthode simple — version 1.3.0 (ancienne)',
      'Méthode par phases',
      'Méthode par phases — version 1.0.0 (ancienne)',
      'Méthode Atelier',
    ]);
  });
  it('la version déjà choisie par « Copier » reste proposée même ancienne', () => {
    const c = sourceChoices(methods, false, { key: 'builtin.simple', version: '1.6.0' });
    expect(c.map((x) => x.label)).toContain('Méthode simple — version 1.6.0 (ancienne)');
    expect(c.filter((x) => !x.latest)).toHaveLength(1);
  });
});

describe('STU-06 — méthodes de même nom', () => {
  const copie = summary({ key: 'user.methode_simple', name: 'Méthode simple' });
  it('« Partir de » : l’origine entre parenthèses pour les homonymes seulement', () => {
    const c = sourceChoices([...SIMPLE, copie, summary()], false).map((x) => x.label);
    expect(c).toEqual(['Méthode simple (fournie)', 'Méthode Atelier', 'Méthode simple (de l’espace)']);
  });
  it('cartes : une ligne dit l’origine de chacune des deux « Méthode simple »', () => {
    const g = buildGallery({ methods: [...SIMPLE, copie, summary({ key: 'user.phases', name: 'Méthode par phases', origin: 'imported' }), ...PHASES], rights: ADMIN });
    const cards = g.sections.flatMap((s) => s.cards);
    expect(cards.find((c) => c.key === 'builtin.simple')!.lines.at(-1)).toBe('Même nom qu’une autre méthode : celle-ci est fournie avec Project OS.');
    expect(cards.find((c) => c.key === 'user.methode_simple')!.lines.at(-1)).toBe('Même nom qu’une autre méthode : celle-ci a été créée dans l’espace.');
    // Une imitation importée d'une méthode fournie se signale aussi (constat : « Méthode par phases » importée, signée « Project OS »).
    expect(cards.find((c) => c.key === 'user.phases')!.lines.at(-1)).toBe('Même nom qu’une autre méthode : celle-ci a été importée d’un fichier.');
    expect(cards.find((c) => c.key === 'user.atelier')).toBeUndefined();
  });
  it('nom déjà pris : signalé sans casse ni blancs, nom libre proposé ; jamais pour la méthode elle-même', () => {
    const all = [...SIMPLE, copie, summary({ key: 'user.x', name: 'Méthode simple (copie)' })];
    expect(sameNameWarning('  méthode SIMPLE ', all)).toEqual({ taken: 'Méthode simple', suggestion: 'méthode SIMPLE (copie 2)', origin: 'fournie' });
    expect(sameNameWarning('Méthode simple', [copie], 'user.methode_simple')).toBeNull();
    expect(sameNameWarning('Méthode Structure', all)).toBeNull();
    expect(sameNameWarning('   ', all)).toBeNull();
    expect(sameNameWarning('Méthode simple (copie)', all)!.suggestion).toBe('Méthode simple (copie 2)');
  });
  it('« Nouveau projet » (V-17) : origine dite pour ce qui n’est pas fourni, et pour une méthode fournie qui a une homonyme', () => {
    const fournie = summary({ key: 'builtin.phases', name: 'Méthode par phases', origin: 'builtin' });
    const importee = summary({ key: 'user.phases', name: ' méthode par phases', origin: 'imported' });
    expect(choiceOrigin(fournie, [fournie])).toBeNull();
    expect(choiceOrigin(fournie, [...PHASES, fournie])).toBeNull();
    expect(choiceOrigin(fournie, [fournie, importee])).toBe('fournie avec Project OS');
    expect(choiceOrigin(importee, [importee])).toBe('importée d’un fichier');
    expect(choiceOrigin(summary({ key: 'pret.agile', origin: 'imported' }), [])).toBe('prête à l’emploi');
    expect(choiceOrigin(summary({}), [])).toBe('méthode de l’espace');
  });
  it('mots d’origine', () => {
    expect([originWord({ origin: 'builtin', key: 'builtin.simple' }), originWord({ origin: 'imported', key: 'pret.agile' }), originWord({ origin: 'imported', key: 'user.a' }), originWord({ origin: 'user', key: 'user.b' })]).toEqual([
      'fournie',
      'prête à l’emploi',
      'importée',
      'de l’espace',
    ]);
  });
});

describe('ERG-22', () => {
  it('« Nouvelle méthode » déplie la page : flèche de dépliage, pas de points de suspension', () => {
    expect(GALLERY.newMethod).toBe('Nouvelle méthode ▾');
    expect(GALLERY.newMethod).not.toContain('…');
  });
});
