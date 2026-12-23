/**
 * SM-18 — Écrans du fichier de méthode : corps de l'aperçu (rendu statique : « Ce qui change », mentions « à vérifier »,
 * « sur ce poste seulement ») et textes de la fenêtre d'export (lecture des sources : le nom est dit, aucune promesse « aucun nom »).
 * Les gestes se prouvent à l'e2e (`sm18-fichier-v2.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PackPreview } from '../../src/core/contracts/api/studio';
import { diffMethods } from '../../src/core/domain/method-diff';
import packDialogsSource from '../../src/renderer/features/studio/PackDialogs.tsx?raw';
import { atelier } from '../fixtures/studio-diff/atelier';

vi.mock('../../src/renderer/api/client', async () =>
  ({
    call: vi.fn(() => new Promise(() => undefined)),
    onAppEvent: () => () => undefined,
    toApiError: (e: unknown) => e,
  }),
);
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { PackPreviewBody, createsMethod } = await import('../../src/renderer/features/studio/PackDialogs');

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const base = (over: Partial<PackPreview> = {}): PackPreview => ({
  path: '/x.json',
  exportedAt: '2026-11-10T08:00:00.000Z',
  author: 'Camille',
  software: { name: 'Project OS', version: '0.9.0' },
  checksum: 'a'.repeat(64),
  key: 'user.atelier',
  version: '1.1.0',
  name: 'Atelier',
  description: '',
  summary: { objectTypes: [], workflows: [], views: [], phases: [] },
  issues: [],
  findings: [],
  install: 'absent',
  installMessage: 'La version 1.1.0 s’ajoute à la méthode « Atelier ».',
  installedVersions: [],
  suggestedKey: null,
  envelope: 2,
  note: 'Ajout du plan de charge',
  appliesTo: 'Projets de moins de 50 000 €',
  collision: 'new_version',
  previous: '1.0.0',
  changes: diffMethods(atelier('1.0.0'), atelier('1.1.0')),
  warnings: [],
  ...over,
});
const render = (preview: PackPreview) => renderToStaticMarkup(createElement(PackPreviewBody, { preview }));

describe('SM-18 (5) — l’aperçu dit ce qui change avant toute écriture', () => {
  const html = render(base());
  it('« Ce qui change » par rapport à la version précédente, avec la phrase de synthèse de SM-16', () => {
    expect(plain(html)).toContain('Ce qui change');
    expect(plain(html)).toContain('Par rapport à la version 1.0.0');
    expect(plain(html)).toContain('+ 2 nouveaux documents, − 1 réunion supprimée, ~ 3 règles de la méthode modifiées, ~ 1 validation modifiée');
  });
  it('la note de version et « À quels projets » du fichier sont lues', () => {
    expect(plain(html)).toContain('Ajout du plan de charge');
    expect(plain(html)).toContain('Projets de moins de 50 000 €');
  });
  it('première version de la méthode dans l’espace : rien à comparer', () => {
    expect(plain(render(base({ changes: null, previous: null, collision: 'none' })))).toContain('Première version de cette méthode : il n’y a rien à comparer.');
  });
  it('aucun identifiant technique, aucun « (s) »', () => {
    expect(plain(html)).not.toMatch(/\(s\)/);
    expect(plain(html)).not.toMatch(/\b(doc|reu|regle|pt)_[a-z_]+\b/);
  });
});

describe('SM-18 — mentions « à vérifier » et « sur ce poste seulement »', () => {
  it('les mentions « à vérifier » sont listées, et ne bloquent pas', () => {
    const t = plain(render(base({ warnings: ['Le modèle de document « Document » n’est pas dans cet Espace de travail : à vérifier après l’import.'] })));
    expect(t).toContain('À vérifier');
    expect(t).toContain('Le modèle de document « Document » n’est pas dans cet Espace de travail');
  });
  it('(7) STU-20 : aucune mention de partage ni d’équipe, l’application s’utilise seule', () => {
    expect(plain(render(base()))).not.toMatch(/équipe|partagée|sur ce poste seulement/);
  });
  it('des problèmes bloquants sont dits, l’import est impossible', () => {
    expect(plain(render(base({ issues: [{ path: 'x', message: 'Le modèle de document « Document » n’a pas le contenu attendu par cette méthode.' }] })))).toContain('elle ne peut pas être importée');
  });
});

describe('SM-18 (9) — texte d’export : le nom est dit, jamais « aucun nom »', () => {
  it('le fichier porte le nom de la personne qui exporte ; « Exporter sans mon nom » le laisse vide', () => {
    expect(packDialogsSource).toContain('porte le nom de la personne qui exporte');
    expect(packDialogsSource).toContain('Exporter sans mon nom');
  });
  it('aucune promesse « aucun nom », aucune phrase « la méthode seule »', () => {
    expect(packDialogsSource).not.toMatch(/aucun nom|sans aucun nom|anonym[ei]\b.*garanti|la méthode seule/i);
  });
  it('aucun appel d’API neuf : les trois méthodes du fichier de méthode et les lectures de droits', () => {
    const calls = new Set([...packDialogsSource.matchAll(/call\(\s*'([^']+)'/g)].map((m) => m[1]));
    // STU-05 : `methods.get`, lecture seule du format de la version exportée (case « Signer » grisée au format 1).
    // V-17 : `methods.list`, lecture seule des noms déjà pris (méthode homonyme signalée avant l'import).
    for (const c of calls) expect(['methods.list', 'studio.exportPack', 'studio.readPack', 'studio.importPack', 'methods.importDefinition', 'methods.get', 'shell.chooseFile', 'shell.chooseSaveFile']).toContain(c);
  });
});

describe('V-17 — nom de la méthode importée', () => {
  it('le nom peut changer quand l’import ajoute une méthode ; jamais pour une version de plus ni un fichier refusé', () => {
    expect(createsMethod(base())).toBe(true);
    expect(createsMethod(base({ install: 'conflict' }))).toBe(true);
    expect(createsMethod(base({ install: 'reserved' }))).toBe(true);
    expect(createsMethod(base({ installedVersions: [{ version: '1.0.0' }] as never }))).toBe(false);
    expect(createsMethod(base({ install: 'conflict', collision: 'other_key' }))).toBe(false);
  });
});
