/**
 * B3 (UC-25, UC-27, UC-28) — panneau « Reprendre depuis » : rendu statique (`react-dom/server`) ; les clics, le clavier et
 * le focus se prouvent à l'e2e (`b3-reprise.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ReuseLine, ReusePlan } from '../../src/core/contracts/api/documents';
import { unsavedCopySentence } from '../../src/core/documents/reuse';
import { REUSE_REMINDER, REUSE_TITLE, ReusePanel, reuseSummary } from '../../src/renderer/features/documents/ReusePanel';

const SOURCES = import.meta.glob(['../../src/renderer/features/documents/*.{ts,tsx}'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const read = (f: string) => SOURCES[`../../src/renderer/features/documents/${f}`]!;

const line = (over: Partial<ReuseLine>): ReuseLine => ({
  kind: 'field', key: 'k', label: 'Champ', state: 'will', reason: 'Reprise du document d’origine.', value: 'v', shown: 'v', dataValue: null, carriable: true, defaultChecked: true, ...over,
});
const plan: ReusePlan = {
  mode: 'project', fromDocumentId: 'd1', fromRef: 'N-1', fromVersionId: 'v1', fromVersion: 2, notes: ['Une phrase d’ensemble.'],
  fields: [
    line({ key: 'a', label: 'Auteur', state: 'will' }),
    line({ key: 'b', label: 'Niveau', state: 'differs', defaultChecked: false }),
    line({ key: 'c', label: 'Total', state: 'cannot', carriable: false, value: null, shown: null, reason: 'Ce champ est calculé par l’application : il ne se reprend pas.' }),
    line({ key: 'd', label: 'Résumé', state: 'missing', carriable: false, value: null, shown: null, reason: 'Ce champ est vide dans le document d’origine.' }),
  ],
  slots: [line({ kind: 'slot', key: 'obj', label: 'Objectif', state: 'same', carriable: false, shown: null, reason: 'Le document d’origine porte déjà la valeur des données du projet.' })],
};
const render = (over: Partial<Parameters<typeof ReusePanel>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(ReusePanel, {
      modes: ['none', 'project'], mode: 'project', onMode: () => undefined, documents: [], fromDocumentId: 'd1', onSource: () => undefined,
      plan, loading: false, error: null, checked: new Set(['field:a']), onToggle: () => undefined, hiddenCount: 0, ...over,
    }),
  );

describe('panneau « Reprendre depuis »', () => {
  it('titre, choix, rappel et cinq états en toutes lettres', () => {
    const html = render();
    expect(html).toContain(REUSE_TITLE);
    expect(html).toContain('Reprendre depuis');
    expect(html).toContain('Ne rien reprendre');
    expect(html).toContain('Un autre document de ce projet');
    for (const s of ['Sera repris', 'Diffère', 'Ne peut pas être repris', 'Manque dans le document d’origine', 'Déjà identique']) expect(html).toContain(s);
    expect(html.replace(/&#x27;/g, '’')).toContain(REUSE_REMINDER.replace(/'/g, '’'));
    expect(html).toContain('Reporter dans la donnée');
  });
  it('seules les lignes reprenables ont une case ; la case suit l’état coché', () => {
    const html = render();
    const boxes = html.match(/<input[^>]*type="checkbox"[^>]*>/g) ?? [];
    expect(boxes).toHaveLength(2);
    expect(boxes.filter((b) => b.includes('checked'))).toHaveLength(1);
  });
  it('synthèse accordée par `plural`, sans « (s) »', () => {
    expect(reuseSummary(plan.fields)).toBe('1 valeur sera reprise, 1 valeur diffère, 1 valeur manque dans le document d’origine, 1 valeur ne peut pas être reprise.');
    expect(reuseSummary([line({}), line({ key: 'x' })])).toBe('2 valeurs seront reprises.');
    expect(reuseSummary([])).toBe('Aucune valeur à reprendre.');
    expect(render()).not.toMatch(/\(s\)/);
  });
  it('compte les valeurs reprises placées dans la section repliée', () => {
    expect(render({ hiddenCount: 2 })).toContain('2 valeurs reprises sont dans');
    expect(render({ hiddenCount: 1 })).toContain('1 valeur reprise est dans');
    expect(render({ hiddenCount: 0 })).not.toContain('data-reuse-hidden');
  });
  it('aucun mot interne dans ce qui s’affiche, aucun lien', () => {
    const html = render().replace(/<[^>]+>/g, ' ').toLowerCase();
    for (const w of ['empreinte', 'reference_values', 'binding', 'slot', 'divergence', 'carryover']) expect(html, w).not.toContain(w);
    expect(render()).not.toMatch(/<a [^>]*href/);
  });
  it('rien tant qu’on ne reprend rien', () => {
    const html = render({ mode: 'none', plan: null });
    expect(html).not.toContain('data-reuse-line');
    expect(html).not.toContain('data-reuse-summary');
  });
});

describe('textes de B3 lus en entier', () => {
  it.each(['ReusePanel.tsx', 'GenerateDialog.tsx'])('%s : ni « (s) » ni pluriel écrit à la main', (f) => {
    const src = read(f);
    expect(src).not.toMatch(/\(s\)/);
    expect(src).not.toMatch(/\bvaleurs?\(/);
  });
  it('la phrase de la copie non enregistrée est celle du bouton de DocumentView', () => {
    expect(unsavedCopySentence(3)).toContain('Enregistrer comme version 3');
    expect(read('DocumentView.tsx')).toContain('Enregistrer comme version {(d.currentVersion ?? 0) + 1}');
  });
});
