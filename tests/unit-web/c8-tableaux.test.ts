/**
 * Audit du 18/12/2026, chantier C8 (VIS-08, VIS-16) : colonnes visibles d'office du RAID, et carte du Studio à un seul bouton.
 * (Fichier `.test.ts` : la configuration des essais ne prend que ce suffixe dans `tests/unit-web`.)
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { defaultShown, RAID_VISIBLE_MAX } from '../../src/renderer/features/raid/RaidColumns';
import { buildGallery } from '../../src/core/studio/gallery';
import { MethodCard } from '../../src/renderer/features/studio/MethodCard';

describe('RAID : colonnes visibles d’office', () => {
  it('garde les six plus importantes, dans l’ordre du tableau', () => {
    const cols = [
      { head: 'Réf.', prio: 0 },
      { head: 'Titre', prio: 1 },
      { head: 'Type', prio: 7 },
      { head: 'État', prio: 2 },
      { head: 'Personne en charge', prio: 5 },
      { head: 'Date', prio: 6 },
      { head: 'Probabilité', prio: 8 },
      { head: 'Niveau', prio: 3 },
      { head: 'Traitement', prio: 3 },
    ];
    expect(RAID_VISIBLE_MAX).toBe(6);
    expect([...defaultShown(cols)].sort((a, b) => a - b).map((i) => cols[i]!.head)).toEqual(['Réf.', 'Titre', 'État', 'Personne en charge', 'Niveau', 'Traitement']);
  });
  it('montre tout quand il y a six colonnes ou moins', () => {
    const cols = ['Réf.', 'Titre', 'État'].map((head, prio) => ({ head, prio }));
    expect(defaultShown(cols).size).toBe(3);
  });
});

describe('Studio : une carte, un seul bouton', () => {
  const method = {
    key: 'user.atelier',
    version: '1.0.0',
    name: 'Méthode Atelier',
    status: 'published',
    origin: 'user',
    description: '',
    publishedAt: '2026-12-01T00:00:00.000Z',
    createdAt: '2026-12-01T00:00:00.000Z',
    projectCount: 0,
  };
  it('le nom ouvre la version ; « Utiliser » seul ; « Copier » sous « Autres choix ▾ »', () => {
    const g = buildGallery({ methods: [method] as never, rights: { use: true, createDraft: true, export: true, archive: true, restore: true, importDefinition: true } as never });
    const card = g.sections.flatMap((s) => s.cards).find((c) => c.name === 'Méthode Atelier')!;
    expect(card.actions.filter((a) => !a.menu).map((a) => a.kind)).toEqual(['use', 'open']);
    expect(card.actions.filter((a) => a.menu).map((a) => a.kind)[0]).toBe('copy');
    const html = renderToStaticMarkup(createElement(MethodCard, { card, token: 'c1', restoreNoteId: 'r', addNoteId: 'a', onAction: () => {} }));
    const buttons = [...html.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]);
    expect(buttons).toEqual(['Méthode Atelier', 'Utiliser', 'Autres choix ▾']);
    expect(html).toContain('aria-label="Ouvrir la version 1.0.0 de « Méthode Atelier »"');
  });
});
