/**
 * B4 (UC-25 cas 3) — panneau « Reprendre depuis », troisième choix : rendu statique (`react-dom/server`) ; les clics, le
 * clavier et le focus se prouvent à l'e2e (`b4-reprise-autre.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ReusePlan, ReuseSources } from '../../src/core/contracts/api/documents';
import { NO_OTHER_SOURCE, OTHER_PROJECT_FIRST, REUSE_OPTIONS, ReusePanel } from '../../src/renderer/features/documents/ReusePanel';

const SOURCES = import.meta.glob(['../../src/renderer/features/documents/*.{ts,tsx}'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const read = (f: string) => SOURCES[`../../src/renderer/features/documents/${f}`]!;

const sources: ReuseSources = {
  projects: [{ id: 'p1', name: 'Plan 2025', more: 0, documents: [{ id: 'd1', ref: 'N-1', title: 'Plan de projet', updatedAt: '2026-01-01T00:00:00Z' }] }],
  more: 0,
  partial: false,
};
const plan: ReusePlan = {
  mode: 'other_project', fromDocumentId: 'd1', fromRef: 'N-1', fromVersionId: 'v1', fromVersion: 3, slots: [],
  notes: ['Seuls les champs du document sont repris : ni les données de l’autre projet, ni les valeurs saisies dans son fichier, ni les champs qui désignent un élément.'],
  fields: [{ kind: 'field', key: 'a', label: 'Auteur', state: 'will', reason: 'Reprise du document d’origine.', value: 'Alice', shown: 'Alice', dataValue: null, carriable: true, defaultChecked: true }],
};
const render = (over: Partial<Parameters<typeof ReusePanel>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(ReusePanel, {
      modes: ['none', 'project', 'other_project'], mode: 'other_project', onMode: () => undefined, documents: [], fromDocumentId: null, onSource: () => undefined,
      plan: null, loading: false, error: null, checked: new Set<string>(), onToggle: () => undefined, hiddenCount: 0,
      otherSources: sources, fromProjectId: null, onProject: () => undefined, ...over,
    }),
  );

describe('panneau — reprise depuis un autre projet', () => {
  it('l’option est offerte avec ses mots ; deux listes étiquetées, la seconde désactivée avec sa raison tant qu’aucun projet n’est choisi', () => {
    const html = render();
    expect(html).toContain(REUSE_OPTIONS.other_project);
    expect(html).toContain('Un document d’un autre projet de la même méthode');
    expect(html).toContain('Projet d’origine');
    expect(html).toContain('Document d’origine');
    expect(html).toMatch(/<select[^>]*id="documents-reuse-source"[^>]*disabled/);
    expect(html).toContain(OTHER_PROJECT_FIRST);
    expect(html).toContain('aria-describedby="documents-reuse-source-why"');
  });
  it('projet choisi : le document est activé et ses documents sont listés', () => {
    const html = render({ fromProjectId: 'p1' });
    expect(html).not.toMatch(/<select[^>]*id="documents-reuse-source"[^>]*disabled/);
    expect(html).toContain('N-1 — Plan de projet');
    expect(html).not.toContain(OTHER_PROJECT_FIRST);
  });
  it('liste vide : la même phrase, annoncée, que le compte n’ait aucun autre projet ou qu’il ne lise rien', () => {
    const a = render({ otherSources: { projects: [], more: 0, partial: false } });
    const b = render({ otherSources: { projects: [], more: 0, partial: false } });
    expect(a).toContain(NO_OTHER_SOURCE);
    expect(a).toMatch(/role="status"[^>]*data-reuse-no-source|data-reuse-no-source[^>]*role="status"/);
    expect(a).toBe(b);
    expect(a).not.toContain('Projet d’origine');
  });
  it('liste partielle et « autres » : dits avec `plural`', () => {
    const html = render({ otherSources: { ...sources, more: 2, partial: true, projects: [{ ...sources.projects[0]!, more: 1 }] }, fromProjectId: 'p1' });
    expect(html).toContain('2 autres projets ne sont pas montrés.');
    expect(html).toContain('1 autre document n’est pas montré.');
    expect(html).toContain('La liste est peut-être incomplète.');
  });
  it('synthèse sans référence du document d’origine ; phrase d’ensemble présente', () => {
    const html = render({ plan, fromProjectId: 'p1', fromDocumentId: 'd1', checked: new Set(['field:a']) });
    expect(html).toContain('Depuis un document d’un autre projet (version 3)');
    expect(html).not.toMatch(/Depuis N-1/);
    expect(html).toContain('Seuls les champs du document sont repris');
  });
  it('les modes de B3 restent rendus à l’identique sans les props nouvelles', () => {
    const html = renderToStaticMarkup(
      createElement(ReusePanel, { modes: ['none', 'project'], mode: 'project', onMode: () => undefined, documents: [], fromDocumentId: null, onSource: () => undefined, plan: null, loading: false, error: null, checked: new Set<string>(), onToggle: () => undefined, hiddenCount: 0 }),
    );
    expect(html).not.toContain('Projet d’origine');
    expect(html).toContain('Un autre document de ce projet');
  });
  it('aucun « (s) » ni lien dans le panneau et la fenêtre lus en entier ; l’état de l’ancien choix est remis à zéro', () => {
    for (const f of ['ReusePanel.tsx', 'GenerateDialog.tsx']) {
      expect(read(f), f).not.toMatch(/\(s\)/);
      expect(read(f), f).not.toMatch(/<a\s+href/);
    }
    const dialog = read('GenerateDialog.tsx');
    expect(dialog).toContain("'other_project'");
    expect(dialog).toMatch(/onProject=\{\(id\) => \{\s*setFromProjectId\(id\);\s*setFromDocumentId\(null\);/);
    expect(dialog).toMatch(/setFromProjectId\(null\);\s*applied\.current = null;/);
  });
  it('aucun mot interne dans les textes neufs', () => {
    const html = render({ plan, fromProjectId: 'p1', fromDocumentId: 'd1' });
    expect(html).not.toMatch(/slot|binding|empreinte|divergence|emplacement/i);
  });
});
