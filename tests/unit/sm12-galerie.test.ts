/**
 * SM-12 — Galerie des méthodes, logique pure (`src/core/studio/gallery.ts`) : rubriques et ordre, classement d'une méthode
 * (cas nommés de la fiche, point 2), lignes d'une carte, carte dont le contenu n'a pas pu être lu, noms accessibles (avec la
 * version, uniques, jamais ceux du tableau), actions et chemins selon les droits, méthodes de référence (six cartes, quatre
 * états), méthode proposée à « Utiliser », liste « Versions », 30 méthodes en 100 ms. Aucun écran, aucun React.
 */
import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import type { MethodVersionSummary } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { blankMethod_1_1_0, phasesMethod_1_3_0, simpleMethod_1_6_0 } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import {
  buildGallery,
  cardReads,
  firstSentence,
  contentKey,
  GALLERY,
  GALLERY_RIGHT_METHODS,
  galleryPaths,
  galleryRights,
  methodToUse,
  REFERENCE_METHOD_KEYS,
  versionRows,
  type CardContent,
  type GalleryCard,
  type GalleryModel,
  type GalleryRights,
} from '../../src/core/studio/gallery';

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

/** Les quatre méthodes fournies, dans un ordre volontairement mêlé. */
const BUILTINS: MethodVersionSummary[] = [
  summary({ key: 'builtin.board', version: '1.2.0', name: 'Tableau libre', origin: 'builtin' }),
  summary({ key: 'builtin.blank', version: '1.0.0', name: 'Méthode vierge', origin: 'builtin' }),
  summary({ key: 'builtin.blank', version: '1.1.0', name: 'Méthode vierge', origin: 'builtin' }),
  summary({ key: 'builtin.phases', version: '1.3.0', name: 'Méthode par phases', origin: 'builtin' }),
  summary({ key: 'builtin.simple', version: '1.6.0', name: 'Méthode simple', origin: 'builtin', projectCount: 3 }),
  summary({ key: 'builtin.simple', version: '1.3.0', name: 'Méthode simple', origin: 'builtin', projectCount: 1 }),
];

const NONE: GalleryRights = galleryRights(() => false);
const rights = (...methods: string[]): GalleryRights => galleryRights((m) => methods.includes(m));
const OPEN_ONLY = rights('projects.create');
const READ_ONLY = rights('projects.create', 'studio.exportPack', 'studio.readPack');
const WRITER = rights('projects.create', 'studio.exportPack', 'studio.readPack', 'methods.createDraft', 'methods.updateDraft');
const ADMIN = galleryRights(() => true);

const read = (definition: MethodDefinition): CardContent => ({ state: 'read', definition });
const contents = (...defs: MethodDefinition[]) => new Map(defs.map((d) => [contentKey(d.key, d.version), read(d)] as const));
const atelierDef = (over: Partial<MethodDefinition> = {}): MethodDefinition => ({ ...structuredClone(phasesMethod_1_3_0), key: 'user.atelier', version: '1.0.0', name: 'Méthode Atelier', ...over });

const section = (g: GalleryModel, id: string) => g.sections.find((s) => s.id === id)!;
const card = (g: GalleryModel, name: string): GalleryCard => {
  const found = g.sections.flatMap((s) => s.cards).filter((c) => c.name === name);
  expect(found, `une seule carte « ${name} »`).toHaveLength(1);
  return found[0]!;
};
const kinds = (c: GalleryCard) => c.actions.map((a) => a.kind);
const allNames = (g: GalleryModel) => g.sections.flatMap((s) => s.cards).flatMap((c) => [...c.actions.map((a) => a.name), ...(c.actions.some((a) => a.menu) ? [c.moreName] : [])]);

describe('rubriques et ordre', () => {
  it('quatre rubriques dans l’ordre, avec leur titre et leur nombre', () => {
    const g = buildGallery({ methods: BUILTINS, rights: ADMIN });
    expect(g.sections.map((s) => s.id)).toEqual(['provided', 'space', 'imported', 'archived']);
    expect(g.sections.map((s) => s.title)).toEqual(['Fournies avec Project OS (10)', 'Méthodes de l’espace (0)', 'Importées (0)', 'Archivées (0)']);
  });
  it('fournies dans l’ordre du croquis, puis les six méthodes de référence dans l’ordre de D-139', () => {
    const g = buildGallery({ methods: BUILTINS, rights: ADMIN });
    expect(section(g, 'provided').cards.map((c) => c.name)).toEqual([
      'Méthode simple',
      'Méthode par phases',
      'Méthode vierge',
      'Tableau libre',
      'Étapes contrôlées (inspirée de PRINCE2®)',
      'Management de projet (inspirée du PMBOK® Guide)',
      'Scrum : itérations courtes',
      'Kanban : flux continu',
      'Cycle en V',
      'Services et changements (inspirée d’ITIL®)',
    ]);
    expect(REFERENCE_METHOD_KEYS).toEqual(['pret.etapes', 'pret.cinq_temps', 'pret.iterations_courtes', 'pret.flux', 'pret.cycle_v', 'pret.services']);
  });
  it('aucune carte hors de la bibliothèque : ni AgilePM, ni SAFe, ni MSP, ni MoP ; chaque clé de référence existe dans la bibliothèque', () => {
    const g = buildGallery({ methods: [], rights: ADMIN });
    const names = g.sections.flatMap((s) => s.cards).map((c) => c.name);
    expect(names).toHaveLength(6);
    expect(names.join(' | ')).not.toMatch(/AgilePM|SAFe|MSP|MoP/);
    for (const key of REFERENCE_METHOD_KEYS) expect(METHOD_LIBRARY.some((e) => e.definition.key === key), key).toBe(true);
    for (const c of section(g, 'provided').cards) expect(METHOD_LIBRARY.map((e) => e.definition.name)).toContain(c.name);
  });
  it('méthodes de l’espace et importées : ordre alphabétique français ; brouillon seul en « Méthodes de l’espace »', () => {
    const methods = [
      ...BUILTINS,
      summary({ key: 'user.zebre', name: 'Zèbre' }),
      summary({ key: 'user.ecole', name: 'École' }),
      draft({ key: 'user.neuf', name: 'Idée neuve' }),
      summary({ key: 'user.venue', name: 'Venue d’ailleurs', origin: 'imported' }),
      summary({ key: 'user.autre', name: 'Autre venue', origin: 'imported' }),
    ];
    const g = buildGallery({ methods, rights: ADMIN });
    expect(section(g, 'space').cards.map((c) => c.name)).toEqual(['École', 'Idée neuve', 'Zèbre']);
    expect(section(g, 'space').title).toBe('Méthodes de l’espace (3)');
    expect(section(g, 'imported').cards.map((c) => c.name)).toEqual(['Autre venue', 'Venue d’ailleurs']);
  });
  it('« Agile itératif » et « Hybride » ne sont jamais dans « Fournies » : absentes tant qu’elles ne sont pas ajoutées, puis dans « Méthodes de l’espace »', () => {
    expect(buildGallery({ methods: BUILTINS, rights: ADMIN }).sections.flatMap((s) => s.cards).map((c) => c.name)).not.toContain('Agile itératif');
    const methods = [...BUILTINS, summary({ key: 'pret.agile', name: 'Agile itératif', origin: 'imported' }), summary({ key: 'pret.hybride', name: 'Hybride : jalons et itérations', origin: 'imported' })];
    const g = buildGallery({ methods, rights: ADMIN });
    expect(section(g, 'provided').cards.map((c) => c.name)).not.toContain('Agile itératif');
    expect(section(g, 'space').cards.map((c) => c.name)).toEqual(['Agile itératif', 'Hybride : jalons et itérations']);
    expect(card(g, 'Agile itératif').lines).toContain('Prête à l’emploi');
    expect(kinds(card(g, 'Agile itératif'))).not.toContain('newVersion');
  });
});

describe('classement : la première règle qui s’applique l’emporte (cas nommés du point 2)', () => {
  it('méthode fournie dont toutes les versions sont archivées : une seule carte, dans « Fournies », « Ouvrir » et « Restaurer »', () => {
    const methods = [...BUILTINS.filter((m) => m.key !== 'builtin.blank'), archived({ key: 'builtin.blank', version: '1.0.0', name: 'Méthode vierge', origin: 'builtin' }), archived({ key: 'builtin.blank', version: '1.1.0', name: 'Méthode vierge', origin: 'builtin' })];
    const g = buildGallery({ methods, rights: ADMIN });
    const c = card(g, 'Méthode vierge');
    expect(c.section).toBe('provided');
    expect(c.lines[0]).toBe('Archivée · version 1.1.0');
    expect(kinds(c)).toEqual(['open', 'restore']);
    expect(c.actions.map((a) => a.name)).toEqual(['Ouvrir la version 1.1.0 de « Méthode vierge »', 'Restaurer la version 1.1.0 de « Méthode vierge »']);
    expect(section(g, 'archived').cards).toEqual([]);
    expect(section(g, 'provided').restoreNote).toBe(true);
  });
  it('méthode de référence archivée dans l’espace : reste dans « Fournies »', () => {
    const cycle = METHOD_LIBRARY.find((e) => e.definition.key === 'pret.cycle_v')!.definition;
    const methods = [...BUILTINS, archived({ key: 'pret.cycle_v', name: 'Cycle en V', origin: 'imported' })];
    const g = buildGallery({ methods, contents: contents(cycle), rights: ADMIN });
    const c = card(g, 'Cycle en V');
    expect(c.section).toBe('provided');
    expect(c.lines[0]).toBe('Archivée · version 1.0.0');
    expect(kinds(c)).toEqual(['open', 'restore']);
  });
  it('méthode de l’espace dont toutes les versions sont archivées : « Archivées »', () => {
    const g = buildGallery({ methods: [...BUILTINS, archived(), archived({ version: '1.1.0' })], rights: ADMIN });
    const c = card(g, 'Méthode Atelier');
    expect(c.section).toBe('archived');
    expect(c.lines[0]).toBe('Archivée · version 1.1.0');
    expect(kinds(c)).toEqual(['open', 'restore']);
    expect(section(g, 'archived').title).toBe('Archivées (1)');
    expect(section(g, 'archived').restoreNote).toBe(true);
    expect(section(g, 'provided').restoreNote).toBe(false);
  });
  it('version publiée archivée avec un brouillon en cours : « Méthodes de l’espace », jamais « jamais publiée »', () => {
    const g = buildGallery({ methods: [...BUILTINS, archived(), draft({ version: '1.1.0' })], rights: ADMIN });
    const c = card(g, 'Méthode Atelier');
    expect(c.section).toBe('space');
    expect(c.lines[0]).toBe('Archivée · version 1.0.0 · Brouillon 1.1.0 en cours');
    expect(c.lines.join(' ')).not.toContain('jamais publiée');
    // STU-10 (audit du 21/12/2026) : le brouillon en cours se reprend depuis la carte, avec sa pastille.
    expect(c.badge).toBe('Brouillon en cours');
    expect(c.actions[0]).toMatchObject({ kind: 'openDraft', version: '1.1.0', label: 'Reprendre le brouillon 1.1.0', name: 'Reprendre le brouillon 1.1.0 de « Méthode Atelier »', menu: false });
    expect(c.actions[1]!.name).toBe('Ouvrir la version 1.0.0 de « Méthode Atelier »');
    expect(kinds(c)).toEqual(['openDraft', 'open', 'restore']);
  });
  it('méthode importée dont une version a été publiée dans l’espace : « Méthodes de l’espace »', () => {
    const methods = [...BUILTINS, summary({ key: 'user.structure', name: 'Méthode Structure', origin: 'imported' }), summary({ key: 'user.structure', name: 'Méthode Structure', version: '1.1.0', origin: 'user' })];
    const g = buildGallery({ methods, rights: ADMIN });
    expect(card(g, 'Méthode Structure').section).toBe('space');
    expect(card(g, 'Méthode Structure').lines[0]).toBe('Publiée · version 1.1.0');
  });
  it('méthode importée dont toutes les versions sont archivées : « Archivées »', () => {
    const g = buildGallery({ methods: [...BUILTINS, archived({ key: 'user.structure', name: 'Méthode Structure', origin: 'imported' })], rights: ADMIN });
    expect(card(g, 'Méthode Structure').section).toBe('archived');
  });
});

describe('lignes d’une carte', () => {
  it('états, brouillon en cours, étapes, points de validation, « Utilisée par », « À quels projets » ; ni clé ni « (s) »', () => {
    const def = atelierDef();
    const methods = [...BUILTINS, summary({ projectCount: 1, appliesTo: 'Travaux de voirie' }), draft({ version: '1.1.0' })];
    const c = card(buildGallery({ methods, contents: contents(def), rights: ADMIN }), 'Méthode Atelier');
    expect(c.lines).toEqual(['Publiée · version 1.0.0 · Brouillon 1.1.0 en cours', '3 étapes : Cadrage → Réalisation → Clôture', '3 points de validation', 'Utilisée par 1 projet', 'À quels projets : Travaux de voirie']);
    expect(c.content).toBe('read');
    expect(c.lines.join(' ')).not.toMatch(/user\.|builtin\.|pret\.|\(s\)/);
  });
  it('« Utilisée par » additionne les versions de la méthode : aucun projet, 1 projet, 3 projets', () => {
    const g = buildGallery({ methods: [...BUILTINS, summary({ projectCount: 2 }), archived({ version: '0.9.0', projectCount: 1 }), summary({ key: 'user.seule', name: 'Seule' })], rights: ADMIN });
    expect(card(g, 'Méthode Atelier').lines).toContain('Utilisée par 3 projets');
    expect(card(g, 'Seule').lines).toContain('Utilisée par aucun projet');
    expect(card(g, 'Méthode simple').lines).toContain('Utilisée par 4 projets');
  });
  it('un seul point de validation s’écrit au singulier ; une étape sans sortie ne compte pas', () => {
    const def = atelierDef();
    def.phases = def.phases.map((p, i) => (i === 0 ? p : { key: p.key, label: p.label }));
    const c = card(buildGallery({ methods: [summary()], contents: contents(def), rights: ADMIN }), 'Méthode Atelier');
    expect(c.lines).toContain('1 point de validation');
  });
  it('méthode sans étape : sa description, sinon « Sans étapes. »', () => {
    const g = buildGallery({ methods: BUILTINS, contents: contents(simpleMethod_1_6_0, blankMethod_1_1_0), rights: ADMIN });
    // Audit de simplicité (S4, D-448) : la première phrase seulement.
    expect(card(g, 'Méthode simple').lines[1]).toBe(firstSentence(simpleMethod_1_6_0.description!));
    expect(firstSentence('Une phrase. Une autre.')).toBe('Une phrase.');
    const sans = { ...structuredClone(blankMethod_1_1_0), key: 'user.sans', name: 'Sans rien', description: '' };
    expect(card(buildGallery({ methods: [summary({ key: 'user.sans', name: 'Sans rien', version: sans.version })], contents: contents(sans), rights: ADMIN }), 'Sans rien').lines[1]).toBe('Sans étapes.');
  });
  it('« jamais publiée » seulement pour le brouillon sans aucune autre version', () => {
    const c = card(buildGallery({ methods: [draft()], rights: ADMIN }), 'Méthode Atelier');
    expect(c.lines[0]).toBe('Brouillon 1.0.0 · jamais publiée');
    expect(kinds(c)).toEqual(['openDraft']);
    expect(c.actions[0]!.name).toBe('Ouvrir le brouillon 1.0.0 de « Méthode Atelier »');
  });
  it('origine d’une extension : la mention existante, telle qu’elle est rendue', () => {
    const c = card(buildGallery({ methods: [summary()], rights: ADMIN, extensionOrigin: (k, v) => (k === 'user.atelier' && v === '1.0.0' ? 'issue de l’extension « Structure » 1.0.0' : null) }), 'Méthode Atelier');
    expect(c.lines).toContain('issue de l’extension « Structure » 1.0.0');
  });
  it('lectures à faire : une par carte présente dans l’espace, celle de la version décrite', () => {
    const methods = [summary(), draft({ version: '1.1.0' }), archived({ key: 'user.vieille', name: 'Vieille' }), draft({ key: 'user.neuf', name: 'Neuf' })];
    expect(cardReads(methods)).toEqual([
      { key: 'user.atelier', version: '1.0.0' },
      { key: 'user.vieille', version: '1.0.0' },
      { key: 'user.neuf', version: '1.0.0' },
    ]);
  });
});

describe('carte dont le contenu n’a pas pu être lu', () => {
  it('première ligne, « Utilisée par » et actions gardées ; phrase fixe à la place des étapes ; les autres cartes complètes', () => {
    const map = new Map<string, CardContent>([[contentKey('user.atelier', '1.0.0'), { state: 'failed' }], [contentKey('user.autre', '1.0.0'), read(atelierDef({ key: 'user.autre', name: 'Autre' }))]]);
    const g = buildGallery({ methods: [summary({ projectCount: 2 }), summary({ key: 'user.autre', name: 'Autre' })], contents: map, rights: ADMIN });
    const c = card(g, 'Méthode Atelier');
    expect(c.content).toBe('failed');
    expect(c.lines).toEqual(['Publiée · version 1.0.0', 'Le contenu de cette méthode n’a pas pu être lu.', 'Utilisée par 2 projets']);
    expect(GALLERY.unreadable).toBe('Le contenu de cette méthode n’a pas pu être lu.');
    expect(kinds(c)).toEqual(['use', 'open', 'copy', 'newVersion', 'export', 'archive']);
    expect(card(g, 'Autre').lines[1]).toBe('3 étapes : Cadrage → Réalisation → Clôture');
    expect(card(g, 'Autre').content).toBe('read');
  });
  it('lecture en cours : ni étapes ni phrase d’échec', () => {
    const c = card(buildGallery({ methods: [summary()], rights: ADMIN }), 'Méthode Atelier');
    expect(c.content).toBe('loading');
    expect(c.lines).toEqual(['Publiée · version 1.0.0', 'Utilisée par aucun projet']);
  });
});

describe('noms accessibles', () => {
  const g = buildGallery({ methods: [...BUILTINS, summary(), archived({ key: 'user.vieille', name: 'Vieille' }), draft({ key: 'user.neuf', name: 'Neuf' })], rights: ADMIN });
  it('chaque nom porte la version et le nom de la méthode', () => {
    const c = card(g, 'Méthode Atelier');
    expect(c.actions.map((a) => [a.kind, a.label, a.name, a.menu])).toEqual([
      ['use', 'Utiliser', 'Utiliser la version 1.0.0 de « Méthode Atelier »', false],
      ['open', 'Ouvrir', 'Ouvrir la version 1.0.0 de « Méthode Atelier »', false],
      ['copy', 'Copier', 'Copier la version 1.0.0 de « Méthode Atelier »', false],
      ['newVersion', 'Nouvelle version', 'Nouvelle version depuis la version 1.0.0 de « Méthode Atelier »', true],
      ['export', 'Exporter la version…', 'Exporter la version 1.0.0 de « Méthode Atelier »', true],
      ['archive', 'Archiver…', 'Archiver la version 1.0.0 de « Méthode Atelier »', true],
    ]);
    expect(c.moreName).toBe('Plus d’actions pour « Méthode Atelier »');
    expect(card(g, 'Vieille').actions.map((a) => a.name)).toEqual(['Ouvrir la version 1.0.0 de « Vieille »', 'Restaurer la version 1.0.0 de « Vieille »']);
  });
  it('aucun nom de la galerie ne commence comme un nom du tableau', () => {
    for (const name of allNames(g)) expect(name).not.toMatch(/^(Copier «|Modifier «|Consulter «|Exporter «|Nouvelle version de «|Ouvrir «|Archiver le brouillon)/);
  });
  it('tous distincts, deux méthodes de même nom et de même version comprises : la rubrique, puis un rang, jamais la clé', () => {
    const methods = [
      ...BUILTINS,
      summary({ key: 'user.atelier', name: 'Méthode Atelier' }),
      summary({ key: 'user.atelier_2', name: 'Méthode Atelier' }),
      summary({ key: 'user.atelier_3', name: 'Méthode Atelier', origin: 'imported' }),
      summary({ key: 'user.simple', name: 'Méthode simple', version: '1.6.0' }),
    ];
    const twins = buildGallery({ methods, rights: ADMIN });
    const names = allNames(twins);
    expect(new Set(names).size, names.filter((n, i) => names.indexOf(n) !== i).join(' | ')).toBe(names.length);
    expect(names.join(' | ')).not.toMatch(/user\.|builtin\.|pret\./);
    const ateliers = twins.sections.flatMap((s) => s.cards).filter((c) => c.name === 'Méthode Atelier');
    expect(ateliers.map((c) => c.actions.find((a) => a.kind === 'open')!.name)).toEqual([
      'Ouvrir la version 1.0.0 de « Méthode Atelier », méthode de l’espace',
      'Ouvrir la version 1.0.0 de « Méthode Atelier », méthode de l’espace, n° 2',
      'Ouvrir la version 1.0.0 de « Méthode Atelier », méthode importée',
    ]);
    const simples = twins.sections.flatMap((s) => s.cards).filter((c) => c.name === 'Méthode simple');
    expect(simples.map((c) => c.moreName)).toEqual(['Plus d’actions pour « Méthode simple », méthode fournie', 'Plus d’actions pour « Méthode simple », méthode de l’espace']);
    // Une méthode seule de son nom ne reçoit aucun complément.
    expect(card(twins, 'Tableau libre').moreName).toBe('Plus d’actions pour « Tableau libre »');
  });
});

describe('actions selon les droits', () => {
  const methods = [...BUILTINS, summary(), archived({ key: 'user.vieille', name: 'Vieille' }), draft({ key: 'user.neuf', name: 'Neuf' })];
  const of = (r: GalleryRights, name: string) => kinds(card(buildGallery({ methods, rights: r }), name));
  it('les droits lus sont ceux des méthodes d’API attendues', () => {
    expect(GALLERY_RIGHT_METHODS).toEqual({
      use: 'projects.create',
      createDraft: 'methods.createDraft',
      updateDraft: 'methods.updateDraft',
      exportPack: 'studio.exportPack',
      readPack: 'studio.readPack',
      importPack: 'studio.importPack',
      importDefinition: 'methods.importDefinition',
      archive: 'methods.deprecate',
      restore: 'methods.reinstate',
    });
  });
  it('compte sans attribution : Ouvrir, Utiliser', () => {
    expect(of(OPEN_ONLY, 'Méthode Atelier')).toEqual(['use', 'open']);
    expect(of(OPEN_ONLY, 'Vieille')).toEqual(['open']);
    expect(of(OPEN_ONLY, 'Neuf')).toEqual(['openDraft']);
    expect(of(OPEN_ONLY, 'Cycle en V')).toEqual([]);
  });
  it('sans même le droit de créer un projet : Ouvrir seul', () => {
    expect(of(NONE, 'Méthode Atelier')).toEqual(['open']);
  });
  it('lecture seule : + Exporter la version…', () => {
    expect(of(READ_ONLY, 'Méthode Atelier')).toEqual(['use', 'open', 'export']);
    expect(of(READ_ONLY, 'Méthode simple')).toEqual(['use', 'open', 'export']);
    expect(of(READ_ONLY, 'Vieille')).toEqual(['open']);
  });
  it('écriture : + Copier, Nouvelle version ; jamais « Nouvelle version » pour une méthode fournie', () => {
    expect(of(WRITER, 'Méthode Atelier')).toEqual(['use', 'open', 'copy', 'newVersion', 'export']);
    expect(of(WRITER, 'Méthode simple')).toEqual(['use', 'open', 'copy', 'export']);
    expect(of(WRITER, 'Cycle en V')).toEqual([]);
  });
  it('administration : + Archiver…, Restaurer, Ajouter', () => {
    expect(of(ADMIN, 'Méthode Atelier')).toEqual(['use', 'open', 'copy', 'newVersion', 'export', 'archive']);
    expect(of(ADMIN, 'Méthode simple')).toEqual(['use', 'open', 'copy', 'export', 'archive']);
    expect(of(ADMIN, 'Vieille')).toEqual(['open', 'restore']);
    expect(of(ADMIN, 'Cycle en V')).toEqual(['add']);
  });
  it('jamais « Nouvelle version » pour une clé de la bibliothèque, ajoutée ou non', () => {
    const cycle = METHOD_LIBRARY.find((e) => e.definition.key === 'pret.cycle_v')!.definition;
    const g = buildGallery({ methods: [...methods, summary({ key: 'pret.cycle_v', name: 'Cycle en V', origin: 'imported' })], contents: contents(cycle), rights: ADMIN });
    expect(kinds(card(g, 'Cycle en V'))).toEqual(['use', 'open', 'copy', 'export', 'archive']);
  });
});

describe('chemins de création selon les droits (cinq comptes nommés)', () => {
  const ids = (r: GalleryRights) => galleryPaths(r).map((p) => p.id);
  it('ordre, titres et phrases exacts d’E01b', () => {
    expect(galleryPaths(ADMIN).map((p) => [p.id, p.title, p.text])).toEqual([
      ['adapt', 'Adapter une méthode existante (recommandé)', 'Partez d’une méthode proche de la vôtre ; l’originale ne change pas.'],
      ['assistant', 'Créer avec un assistant', 'Quelques questions simples, puis un brouillon à essayer.'],
      ['import', 'Importer un fichier', 'Une méthode exportée depuis Project OS.'],
      ['blank', 'Créer une méthode vide', 'Pour les personnes habituées.'],
    ]);
  });
  it('lecture seule : aucun chemin', () => {
    expect(ids(READ_ONLY)).toEqual([]);
  });
  it('lectures et « importer un pack » sans « importer une définition » : « Importer un fichier » seul', () => {
    expect(ids(rights('projects.create', 'studio.exportPack', 'studio.readPack', 'studio.importPack'))).toEqual(['import']);
  });
  it('lectures et « importer une définition » sans « importer un pack » : « Importer un fichier » seul', () => {
    expect(ids(rights('projects.create', 'studio.exportPack', 'studio.readPack', 'methods.importDefinition'))).toEqual(['import']);
  });
  it('créer un brouillon sans aucun droit d’import : trois chemins, sans « Importer un fichier »', () => {
    expect(ids(rights('projects.create', 'studio.readPack', 'methods.createDraft'))).toEqual(['adapt', 'assistant', 'blank']);
  });
  it('« importer un pack » sans pouvoir lire un fichier : pas d’« Importer un fichier »', () => {
    expect(ids(rights('projects.create', 'studio.importPack', 'methods.importDefinition'))).toEqual([]);
  });
});

describe('méthodes de référence : six cartes, quatre états (point 7)', () => {
  const entry = METHOD_LIBRARY.find((e) => e.definition.key === 'pret.cycle_v')!;
  it('pas encore dans l’espace : nom, version, idée, étapes, mention, « Ajouter » avec le droit ; ni « Utiliser » ni « Copier »', () => {
    const g = buildGallery({ methods: BUILTINS, rights: ADMIN });
    const c = card(g, 'Cycle en V');
    expect(c.reference).toBe('absent');
    expect(c.badge).toBe('Pas encore dans l’espace');
    expect(c.lines).toEqual(['version 1.0.0', entry.idea, '7 étapes : Exigences → Conception générale → Conception détaillée → Réalisation et tests unitaires → Intégration → Validation (recette) → Mise en service', '7 points de validation']);
    expect(c.actions.map((a) => [a.kind, a.label, a.name])).toEqual([['add', 'Ajouter à l’espace', 'Ajouter à l’espace la méthode « Cycle en V »']]);
    expect(section(g, 'provided').addNote).toBe(true);
    expect(GALLERY.addNote).toBe('L’ajout est définitif (une version ajoutée peut ensuite être archivée).');
    const lecteur = buildGallery({ methods: BUILTINS, rights: READ_ONLY });
    expect(kinds(card(lecteur, 'Cycle en V'))).toEqual([]);
    expect(section(lecteur, 'provided').addNote).toBe(false);
    expect(card(lecteur, 'Cycle en V').badge).toBe('Pas encore dans l’espace');
  });
  it('déjà dans l’espace avec le même contenu : carte ordinaire, dans « Fournies », à son rang', () => {
    const methods = [...BUILTINS, summary({ key: 'pret.cycle_v', name: 'Cycle en V', origin: 'imported', projectCount: 1 })];
    const g = buildGallery({ methods, contents: contents(entry.definition), rights: ADMIN });
    const c = card(g, 'Cycle en V');
    expect(c.reference).toBe('added');
    expect(c.section).toBe('provided');
    expect(c.badge).toBeNull();
    expect(c.lines[0]).toBe('Publiée · version 1.0.0');
    expect(c.lines).toContain('Utilisée par 1 projet');
    expect(kinds(c)).toEqual(['use', 'open', 'copy', 'export', 'archive']);
    expect(section(g, 'provided').cards.map((x) => x.name).indexOf('Cycle en V')).toBe(8);
    expect(section(g, 'space').cards).toEqual([]);
  });
  it('archivée dans l’espace : reste dans « Fournies », « Ouvrir » et « Restaurer »', () => {
    const g = buildGallery({ methods: [...BUILTINS, archived({ key: 'pret.cycle_v', name: 'Cycle en V', origin: 'imported' })], contents: contents(entry.definition), rights: ADMIN });
    expect(card(g, 'Cycle en V').reference).toBe('deprecated');
    expect(kinds(card(g, 'Cycle en V'))).toEqual(['open', 'restore']);
  });
  it('même nom court avec un autre contenu, ou en brouillon : la mention, aucune action, jamais la clé', () => {
    const autre = { ...structuredClone(entry.definition), description: 'Autre contenu.' };
    for (const methods of [[...BUILTINS, summary({ key: 'pret.cycle_v', name: 'Cycle en V', origin: 'imported' })], [...BUILTINS, draft({ key: 'pret.cycle_v', name: 'Cycle en V' })]]) {
      const g = buildGallery({ methods, contents: contents(autre), rights: ADMIN });
      const c = card(g, 'Cycle en V');
      expect(c.reference).toBe('key_taken');
      expect(c.section).toBe('provided');
      expect(c.lines).toEqual(['version 1.0.0', 'Une méthode de l’espace porte déjà ce nom court avec un autre contenu : cette méthode ne peut pas être ajoutée.']);
      expect(c.actions).toEqual([]);
      expect(c.lines.join(' ')).not.toContain('pret.');
    }
  });
});

describe('méthode proposée à « Utiliser »', () => {
  const methods = [summary(), archived({ version: '0.9.0' }), draft({ version: '1.1.0' })];
  it('version publiée : gardée', () => {
    expect(methodToUse(methods, { key: 'user.atelier', version: '1.0.0' })).toEqual({ key: 'user.atelier', version: '1.0.0' });
  });
  it('version archivée, en brouillon, absente, ou aucune demande : aucune', () => {
    expect(methodToUse(methods, { key: 'user.atelier', version: '0.9.0' })).toBeNull();
    expect(methodToUse(methods, { key: 'user.atelier', version: '1.1.0' })).toBeNull();
    expect(methodToUse(methods, { key: 'user.partie', version: '1.0.0' })).toBeNull();
    expect(methodToUse(methods, undefined)).toBeNull();
  });
});

describe('liste « Versions » de la page d’une version', () => {
  const methods = [summary({ version: '2.1.0' }), summary({ version: '2.0.0' }), archived({ version: '1.0.0' }), draft({ version: '2.2.0' }), summary({ key: 'user.autre', name: 'Autre' })];
  const date = (iso: string) => `le ${iso.slice(0, 10)}`;
  it('brouillons d’abord, puis les versions de la plus récente à la plus ancienne ; aucune action sur la version affichée', () => {
    const rows = versionRows({ methods, key: 'user.atelier', shown: '2.1.0', rights: ADMIN, formatDate: date });
    expect(rows.map((r) => r.label)).toEqual(['2.2.0 · Brouillon', '2.1.0 · Publiée', '2.0.0 · Publiée', '1.0.0 · Archivée le 2026-11-03 par Paul : remplacée']);
    expect(rows.map((r) => r.actions.map((a) => a.name))).toEqual([
      ['Ouvrir le brouillon 2.2.0 de « Méthode Atelier »'],
      [],
      ['Ouvrir la version 2.0.0 de « Méthode Atelier »'],
      ['Ouvrir la version 1.0.0 de « Méthode Atelier »', 'Restaurer la version 1.0.0 de « Méthode Atelier »'],
    ]);
    expect(rows.map((r) => r.shown)).toEqual([false, true, false, false]);
  });
  it('sans droit de restaurer : « Ouvrir » seulement ; le brouillon reste joignable', () => {
    const rows = versionRows({ methods, key: 'user.atelier', shown: '2.1.0', rights: OPEN_ONLY, formatDate: date });
    expect(rows.flatMap((r) => r.actions.map((a) => a.kind))).toEqual(['openDraft', 'open', 'open']);
  });
  it('page d’une version archivée : pas de « Restaurer » en double pour elle ; les autres versions archivées gardent le leur', () => {
    const two = [archived({ version: '1.0.0' }), archived({ version: '1.1.0' })];
    const rows = versionRows({ methods: two, key: 'user.atelier', shown: '1.1.0', rights: ADMIN, formatDate: date });
    expect(rows.map((r) => r.actions.map((a) => a.kind))).toEqual([[], ['open', 'restore']]);
  });
});

describe('volume', () => {
  it('30 méthodes classées et décrites en 100 ms au plus', () => {
    const many: MethodVersionSummary[] = [...BUILTINS];
    const map = new Map<string, CardContent>();
    for (let i = 0; i < 30; i++) {
      const key = `user.m${i}`;
      many.push(summary({ key, name: `Méthode ${String(i).padStart(2, '0')}`, origin: i % 3 === 0 ? 'imported' : 'user' }), draft({ key, name: `Méthode ${String(i).padStart(2, '0')}`, version: '1.1.0' }));
      map.set(contentKey(key, '1.0.0'), read(atelierDef({ key })));
    }
    const t0 = performance.now();
    const g = buildGallery({ methods: many, contents: map, rights: ADMIN });
    const elapsed = performance.now() - t0;
    expect(g.sections.flatMap((s) => s.cards)).toHaveLength(40);
    expect(section(g, 'space').cards).toHaveLength(20);
    expect(section(g, 'imported').cards).toHaveLength(10);
    expect(elapsed).toBeLessThan(100);
  });
});
