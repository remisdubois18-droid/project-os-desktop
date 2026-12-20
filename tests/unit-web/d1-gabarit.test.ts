/**
 * Chantier D1 (audit du 18/12/2026) — gabarit de page :
 * - VIS-02 : cinq tailles de texte (jetons `--fs-*` de styles.css), aucune sous 13 px ; toute déclaration font-size des feuilles du
 *   rendu emploie un jeton (seules exceptions : `inherit`, `0` et la feuille d'impression, en points) ;
 * - VIS-05 : la pastille d'un état « bloqué » prend la teinte d'alerte, plus celle de « En cours » ;
 * - VIS-01 : bouton de création « + Nom », porté dans l'en-tête de la page quand elle fournit l'emplacement, en ligne sinon ;
 * - VIS-10 : « Créer un livrable » n'a qu'un bouton bleu.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { cheminDe } from './chemin-fichier';

const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string; readdirSync(p: string, o: { recursive: true }): string[] };
const racine = cheminDe(new URL('../../', import.meta.url));

const { StateBadge, stateTone } = await import('../../src/renderer/features/projects/StateBadge');
const { CreateButton, CreateTypes, PageActionSlot, createLabel } = await import('../../src/renderer/components/page-action');

describe('VIS-02 : cinq tailles de texte', () => {
  const styles = fs.readFileSync(`${racine}src/renderer/styles.css`, 'utf8');
  it('les cinq jetons, aucun sous 13 px', () => {
    const jetons = Object.fromEntries([...styles.matchAll(/(--fs-[a-z]+):\s*(\d+)px/g)].map((m) => [m[1]!, Number(m[2])]));
    expect(jetons).toEqual({ '--fs-info': 13, '--fs-texte': 14, '--fs-carte': 16, '--fs-titre': 20, '--fs-grand': 28 });
  });
  it('chaque font-size des feuilles du rendu emploie un jeton', () => {
    const fautes: string[] = [];
    const feuilles = fs.readdirSync(`${racine}src/renderer`, { recursive: true }).filter((f) => f.endsWith('.css'));
    expect(feuilles.length).toBeGreaterThan(50);
    for (const f of feuilles) {
      const css = fs.readFileSync(`${racine}src/renderer/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const m of css.matchAll(/font-size:\s*([^;}]+)/g)) {
        const v = m[1]!.replace(/!important/, '').trim();
        if (/^var\(--fs-(info|texte|carte|titre|grand)\)$/.test(v) || v === 'inherit' || v === '0') continue;
        if (f.replace(/\\/g, '/').endsWith('print/print.css') && /pt$/.test(v)) continue; // impression : tailles en points
        fautes.push(`${f} : ${v}`);
      }
    }
    expect(fautes).toEqual([]);
  });
});

describe('VIS-05 : « Bloquée » en teinte d’alerte', () => {
  const workflow = {
    initial: 'a_faire',
    states: [
      { key: 'en_cours', label: 'En cours', category: 'active' },
      { key: 'bloquee', label: 'Bloquée', category: 'active', blocked: true, color: '#b45309' },
    ],
    transitions: [],
  } as never;
  it('teinte : bloqué → warning, sinon celle de la catégorie', () => {
    expect(stateTone({ category: 'active', blocked: true })).toBe('warning');
    expect(stateTone({ category: 'active' })).toBe('info');
    expect(stateTone({ category: 'done' })).toBe('success');
  });
  it('pastille rendue', () => {
    expect(renderToStaticMarkup(createElement(StateBadge, { workflow, state: 'bloquee' }))).toContain('badge-warning');
    expect(renderToStaticMarkup(createElement(StateBadge, { workflow, state: 'en_cours' }))).toContain('badge-info');
  });
});

describe('VIS-01 : bouton de création « + Nom »', () => {
  it('libellé', () => {
    expect(createLabel('Réunion')).toBe('+ Réunion');
    expect(createLabel(' Ligne budgétaire ')).toBe('+ Ligne budgétaire');
  });
  it('sans emplacement : en ligne, bleu', () => {
    const html = renderToStaticMarkup(createElement(CreateButton, { thing: 'Réunion', onClick: () => undefined }));
    expect(html).toContain('page-action-inline');
    expect(html).toContain('btn-primary');
    expect(html).toContain('+ Réunion');
  });
  it('emplacement fourni mais en-tête pas encore monté : rien dans la rubrique', () => {
    const html = renderToStaticMarkup(
      createElement(PageActionSlot.Provider, { value: { present: true, element: null } }, createElement(CreateButton, { thing: 'Réunion', onClick: () => undefined })),
    );
    expect(html).toBe('');
  });
  it('plusieurs types : le premier en bleu, les autres en boutons ordinaires, même libellé', () => {
    const html = renderToStaticMarkup(
      createElement(CreateTypes, {
        types: [
          { typeKey: 'ligne', label: 'Ligne budgétaire' },
          { key: 'engagement', label: 'Engagement' },
        ],
        onCreate: () => undefined,
      }),
    );
    expect(html.match(/btn-primary/g)).toHaveLength(1);
    expect(html).toContain('+ Ligne budgétaire');
    expect(html).toContain('+ Engagement');
    expect(html).not.toContain('Nouvel élément');
  });
});

describe('VIS-10 : « Créer un livrable », un seul bouton bleu', () => {
  it('le code de la fenêtre ne pose qu’un bouton bleu, en pied', () => {
    const src = fs.readFileSync(`${racine}src/renderer/features/documents/CreateDeliverableDialog.tsx`, 'utf8');
    expect(src.match(/variant="primary"/g)).toHaveLength(1);
    expect(src).toContain('type="radio"');
  });
});
