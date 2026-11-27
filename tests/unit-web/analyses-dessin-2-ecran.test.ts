/**
 * ANALYSES-DESSIN, étape AD-2 — Ishikawa dessinée à l'écran. Rendus réels (`react-dom/server`). La vue « Tableau » reste celle
 * par défaut ; « Dessin » montre une `<img>` dont la source est le SVG du noyau en `data:image/svg+xml`, avec un texte de
 * remplacement et le plan textuel dessous ; aucun `innerHTML` ; un contenu refusé par le schéma n'est pas dessiné ; texte
 * raccourci dit « texte complet dans le tableau ».
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IshikawaData } from '../../src/core/analyses/model';
import { ishikawaDrawing } from '../../src/core/analyses/ishikawa-drawing';

vi.mock('../../src/renderer/api/client', async () =>
  (await import('../helpers/client-pin-mock')).withPinned({ call: (m: string) => Promise.reject(new Error(`appel inattendu : ${m}`)), toApiError: (e: unknown) => e }),
);

const { IshikawaContent } = await import('../../src/renderer/features/analyses/IshikawaContent');
const { IshikawaDrawing, DRAWING_SHORTENED_NOTE, svgImageSource, validatedIshikawaDrawing } = await import('../../src/renderer/features/analyses/IshikawaDrawing');
const { rememberChoice, resetAnalysisViewSession } = await import('../../src/renderer/features/analyses/AnalysisViewToggle');
const sources = [
  (await import('../../src/renderer/features/analyses/IshikawaDrawing.tsx?raw')).default,
  (await import('../../src/renderer/features/analyses/AnalysisViewToggle.tsx?raw')).default,
  (await import('../../src/renderer/features/analyses/IshikawaContent.tsx?raw')).default,
];

const DATA: IshikawaData = { effect: 'Retards', families: [{ label: 'Méthodes', causes: ['Pas de revue'] }, { label: 'Matériel', causes: [] }] };
const content = (data: IshikawaData, editable: boolean) => renderToStaticMarkup(createElement(IshikawaContent, { data, editable, onChange: () => undefined }));
const decode = (html: string) => {
  const m = /<img src="data:image\/svg\+xml;charset=utf-8,([^"]+)"/.exec(html);
  return m ? decodeURIComponent(m[1]!.replace(/&amp;/g, '&')) : null;
};

beforeEach(() => resetAnalysisViewSession());

describe('AD-2 : Ishikawa à l’écran', () => {
  it('par défaut : le tableau ; aucune image ; la bascule attend la lecture de la préférence', () => {
    const html = content(DATA, false);
    expect(html).toContain('data-ishikawa="tableau"');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('data-vue=');
  });

  it('« Dessin » (lecture) : image du SVG du noyau, texte de remplacement, plan textuel dessous', () => {
    rememberChoice(null, { ishikawa: 'drawing' });
    const html = content(DATA, false);
    expect(html).not.toContain('data-ishikawa="tableau"');
    expect(decode(html)).toBe(ishikawaDrawing(DATA, 'Ishikawa').svg);
    expect(html).toContain('alt="Dessin de l’Ishikawa : effet « Retards », 2 familles, 1 cause. Plan textuel sous l’image."');
    expect(html.indexOf('<img')).toBeLessThan(html.indexOf('data-ishikawa="plan"'));
    expect(html).toContain('- Retards\n  - Méthodes\n    - Pas de revue\n  - Matériel');
    expect(html).not.toContain('data-ishikawa="raccourci"');
  });

  it('« Dessin » (saisie) : le formulaire reste, le dessin vient dessous, depuis la saisie nettoyée comme à l’enregistrement', () => {
    rememberChoice(null, { ishikawa: 'drawing' });
    const html = content({ effect: ' E ', families: [{ label: 'Méthodes', causes: ['', 'A'] }] }, true);
    expect(html).toContain('<input');
    expect(html.indexOf('Ajouter une famille')).toBeLessThan(html.indexOf('<img'));
    expect(decode(html)).toBe(ishikawaDrawing({ effect: 'E', families: [{ label: 'Méthodes', causes: ['A'] }] }, 'Ishikawa').svg);
  });

  it('contenu refusé par le schéma strict : aucun dessin, phrase dite', () => {
    const bad: IshikawaData = { effect: 'E', families: [{ label: 'A', causes: [] }, { label: 'A', causes: [] }] };
    expect(validatedIshikawaDrawing(bad)).toBeNull();
    const html = renderToStaticMarkup(createElement(IshikawaDrawing, { data: bad }));
    expect(html).toContain('data-ishikawa="dessin-refuse"');
    expect(html).not.toContain('<img');
  });

  it('texte raccourci : « … » dans le dessin et « texte complet dans le tableau » dit', () => {
    const html = renderToStaticMarkup(createElement(IshikawaDrawing, { data: { effect: 'y'.repeat(400), families: [] } }));
    expect(html).toContain(DRAWING_SHORTENED_NOTE);
    expect(DRAWING_SHORTENED_NOTE).toContain('texte complet dans le tableau');
    expect(decode(html)).toContain('…');
  });

  it('`<script>` reste du texte : dans la source de l’image (encodée) et dans le plan (échappé par React)', () => {
    const html = renderToStaticMarkup(createElement(IshikawaDrawing, { data: { effect: '<script>alert(1)</script>', families: [] } }));
    expect(html).not.toMatch(/<script/);
    expect(decode(html)).not.toContain('<script');
    expect(svgImageSource('<svg/>')).toBe('data:image/svg+xml;charset=utf-8,%3Csvg%2F%3E');
  });

  it('aucun `innerHTML`, aucun React Flow, aucun SVG écrit à la main dans l’écran', () => {
    for (const s of sources) {
      expect(s).not.toMatch(/\.innerHTML|dangerouslySetInnerHTML/);
      expect(s).not.toMatch(/@xyflow|<svg/);
    }
  });
});
