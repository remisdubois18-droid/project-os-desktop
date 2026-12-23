/**
 * TABLEAU-BLANC TB-7 — images dans le SVG et dans le plan textuel du tableau blanc. Une balise `<image>` par image, dessinée
 * **sous** les tracés, les formes et les flèches ; son unique attribut de lien porte `data:image/png;base64,` ou
 * `data:image/jpeg;base64,` suivi de base64 validé, écrit par le code : c'est la seule exception à « aucun `href` ». Un
 * tableau blanc sans image donne le même SVG et le même plan qu'avant, octet pour octet. Le plan ne porte jamais les octets.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { diagramOutline, diagramSvg, outlineEntries } from '../../src/core/diagrams';
import { PALETTE } from '../../src/core/diagrams/svg-parts';
import { hasXml10ForbiddenChar } from '../../src/core/documents/xml';
import { checkWhiteboard, type WhiteboardModel } from '../../src/core/diagrams/whiteboard-model';
import { whiteboardOutline, whiteboardOutlineEntries } from '../../src/core/diagrams/whiteboard-outline';
import { whiteboardBounds, whiteboardSvg } from '../../src/core/diagrams/whiteboard-svg';
import { jpegImage, pngImage } from '../fixtures/tableau-blanc/images';
import { HOSTILE_TEXTS, hostileWhiteboard, sampleWhiteboard } from '../fixtures/tableau-blanc/models';

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const withImages = (images: unknown[], base: WhiteboardModel = sampleWhiteboard()): WhiteboardModel => checkWhiteboard({ ...base, schemaVersion: 3, images });

/** Grammaire stricte de `tableau-blanc-2-ecrivains`, plus la balise `<image>` et ses deux attributs propres. */
const TAG = /^<\/?[a-zA-Z][a-zA-Z0-9]*(\s+[a-zA-Z][a-zA-Z0-9:-]*="[^"<>]*")*\s*\/?>$/;
const TAGS = ['circle', 'desc', 'ellipse', 'g', 'image', 'line', 'polygon', 'polyline', 'rect', 'svg', 'text', 'title', 'tspan'];
const NUM = /^-?\d+(\.\d{1,2})?$/;
const PAIRS = /^-?\d+(\.\d{1,2})?,-?\d+(\.\d{1,2})?( -?\d+(\.\d{1,2})?,-?\d+(\.\d{1,2})?)*$/;
const COLORS = new Set(['#ffffff', '#111111', 'none', ...Object.values(PALETTE).flatMap((c) => [c.fill, c.stroke])]);
/** Préfixe exact, puis base64 seul : aucune autre forme de lien. */
const DATA_LINK = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;
const ATTRIBUTES: Record<string, RegExp | ((v: string) => boolean)> = {
  ...Object.fromEntries(['x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'stroke-width', 'font-size'].map((n) => [n, NUM])),
  points: PAIRS,
  fill: (v) => COLORS.has(v),
  stroke: (v) => COLORS.has(v),
  'stroke-linecap': /^round$/,
  'stroke-linejoin': /^round$/,
  'text-anchor': /^(middle|start)$/,
  'dominant-baseline': /^central$/,
  'font-family': /^Segoe UI, Liberation Sans, Arial, sans-serif$/,
  viewBox: /^0 0 \d+ \d+$/,
  xmlns: /^http:\/\/www\.w3\.org\/2000\/svg$/,
  role: /^img$/,
  preserveAspectRatio: /^none$/,
  href: DATA_LINK,
};
const tagsOf = (svg: string) => svg.match(/<[^>]*>/g) ?? [];
const nameOf = (tag: string) => /^<\/?([a-zA-Z0-9]+)/.exec(tag)![1]!;

function assertStrictSvgWithImages(svg: string): void {
  for (const tag of tagsOf(svg)) {
    expect(tag.length < 200 ? tag : tag.slice(0, 200)).toMatch(tag.length < 200 ? TAG : /^<image /);
    expect(TAG.test(tag)).toBe(true);
    expect(TAGS).toContain(nameOf(tag));
    const names: string[] = [];
    for (const [, name, value] of tag.matchAll(/\s([a-zA-Z][a-zA-Z0-9:-]*)="([^"]*)"/g)) {
      names.push(name!);
      const rule = ATTRIBUTES[name!];
      expect(rule, `attribut inattendu « ${name} »`).toBeDefined();
      expect(typeof rule === 'function' ? rule(value!) : rule!.test(value!), `attribut ${name}="${value!.slice(0, 80)}"`).toBe(true);
      // `<image>` est le seul porteur d'un lien, et `preserveAspectRatio` ne vaut que pour lui.
      if (name === 'href' || name === 'preserveAspectRatio') expect(nameOf(tag)).toBe('image');
    }
    if (nameOf(tag) === 'image') expect(names).toEqual(['x', 'y', 'width', 'height', 'preserveAspectRatio', 'href']);
  }
  expect(svg.replace(/<[^>]*>/g, '')).not.toMatch(/[<>]/);
  expect(svg).not.toMatch(/<script|<foreignObject|<iframe|<use|<style|<a[\s>]|<animate|<set[\s>]/i);
  const markup = tagsOf(svg).join('');
  expect(markup).not.toMatch(/\s(on[a-z]+|xlink:href|src|style)=/i);
  // Aucune adresse : ni distante, ni fichier, ni `blob:`, ni script ; `data:` seulement sous le préfixe exact d'une image.
  expect(markup).not.toMatch(/url\(|javascript:|https?:(?!\/\/www\.w3\.org\/2000\/svg")|file:|blob:|@import/i);
  expect(markup.replace(/href="data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}"/g, '')).not.toMatch(/data:|href/i);
  expect(markup).not.toMatch(/=\s*'/);
  expect(svg).not.toMatch(/NaN|Infinity/);
  expect(hasXml10ForbiddenChar(svg)).toBe(false);
}

describe('TB-7 — SVG d’un tableau blanc sans image : inchangé, octet pour octet', () => {
  // Empreintes relevées sur la tête `49b297d88` (avant TB-7).
  // Le texte d’exemple a changé (D-512) : empreintes relevées de nouveau sur cette même tête, avec le nouveau texte.
  it('SVG et plan du tableau d’exemple et du tableau hostile', () => {
    expect(sha(whiteboardSvg(sampleWhiteboard(), { title: 'Atelier' }).svg)).toBe('b347cc55a86637894b0c044e3c6b9840859d87c7d85902f8a5fc3123ae394d1f');
    expect(sha(whiteboardSvg(hostileWhiteboard()).svg)).toBe('230e43fd18aeee4a80c58cff84dd473d41e831273724194dd2094ee236dbfebd');
    expect(sha(whiteboardOutline(sampleWhiteboard()))).toBe('5e159730c3f613f9a20f579e2a2ac80dd7d7e65e17754ccb3e6ef5811beac958');
    expect(whiteboardSvg(sampleWhiteboard()).svg).not.toMatch(/<image|href|data:/);
  });
});

describe('TB-7 — `<image>` dans le SVG', () => {
  it('une image seule : document écrit à l’octet (valeurs posées à la main)', () => {
    const image = pngImage('i1', 40, 30, { x: 10, y: 20, w: 80, h: 60 });
    const model = checkWhiteboard({ schemaVersion: 3, kind: 'whiteboard', nodes: [], edges: [], strokes: [], images: [image] });
    expect(whiteboardSvg(model)).toEqual({
      svg:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 108" width="128" height="108" role="img"><title>Tableau blanc</title><desc>Tableau blanc : 0 élément, 0 flèche, 0 tracé à main levée, 1 image.</desc>' +
        `<rect x="0" y="0" width="128" height="108" fill="#ffffff"/><image x="24" y="24" width="80" height="60" preserveAspectRatio="none" href="data:image/png;base64,${image.data}"/></svg>`,
      width: 128,
      height: 108,
    });
  });

  it('grammaire stricte : `<image>` seul porteur d’un lien, préfixe `data:` exact, PNG et JPEG', () => {
    const model = withImages([pngImage('i1', 40, 30, { x: -500, y: -300, label: 'Capture' }), jpegImage('i2', 64, 48, { x: 900, y: 700, w: 320, h: 240 })]);
    const { svg } = whiteboardSvg(model, { title: 'Atelier' });
    assertStrictSvgWithImages(svg);
    expect((svg.match(/<image /g) ?? []).length).toBe(2);
    expect(svg).toContain(`href="data:image/png;base64,${model.images![0]!.data}"`);
    expect(svg).toContain(`href="data:image/jpeg;base64,${model.images![1]!.data}"`);
    expect(svg).toContain('2 images.</desc>');
    expect(diagramSvg(model, { title: 'Atelier' }).svg).toBe(svg);
    // Tableau hostile avec image : les libellés restent du texte échappé, la grammaire tient.
    assertStrictSvgWithImages(whiteboardSvg(withImages([pngImage('i1', 40, 30, { label: HOSTILE_TEXTS[2]! })], hostileWhiteboard())).svg);
  });

  it('les images sont dessinées en premier : sous les flèches, les éléments et les tracés', () => {
    const { svg } = whiteboardSvg(withImages([pngImage('i1'), jpegImage('i2')]));
    const lastImage = svg.lastIndexOf('<image ');
    expect(svg.indexOf('<rect x="0" y="0"')).toBeLessThan(svg.indexOf('<image '));
    for (const tag of ['<line ', '<g>', '<polyline ']) expect(svg.indexOf(tag)).toBeGreaterThan(lastImage);
  });

  it('le cadre du dessin compte les images', () => {
    const base = whiteboardBounds(sampleWhiteboard());
    const model = withImages([pngImage('i1', 40, 30, { x: -900, y: -800, w: 100, h: 50 }), pngImage('i2', 40, 30, { x: 5000, y: 4000, w: 200, h: 100 })]);
    expect(whiteboardBounds(model)).toEqual({ x: -900, y: -800, w: 6100, h: 4900 });
    expect(whiteboardBounds(withImages([pngImage('i1', 40, 30, { x: 10, y: 10 })]))).toEqual(base);
  });

  it('modèle non validé : jamais d’autre lien qu’un `data:` d’image au base64 contrôlé (image écartée sinon)', () => {
    const hostile = [
      { mime: 'image/svg+xml', data: 'AAAA' },
      { mime: 'image/png', data: '" onload="alert(1)' },
      { mime: 'image/png', data: 'AAAA" href="https://exemple.invalid/x.png' },
      { mime: 'text/html', data: 'PHNjcmlwdD4=' },
      { mime: 'image/png', data: 'javascript:alert(1)' },
      { mime: 'image/png', data: 'file:///c:/secret.png' },
      { mime: 'image/png', data: 'blob:x' },
    ].map((bad, k) => ({ id: `i${k}`, width: 4, height: 4, x: 0, y: 0, w: 40, h: 40, ...bad }));
    const { svg } = whiteboardSvg({ ...sampleWhiteboard(), schemaVersion: 3, images: hostile } as never);
    expect(svg).not.toMatch(/<image|href|onload|exemple\.invalid|javascript:|file:|blob:/);
    assertStrictSvgWithImages(svg);
  });
});

describe('TB-7 — plan textuel', () => {
  it('« Image : <description> » ou « Image sans description », après les éléments, avant les flèches ; jamais les octets', () => {
    const model = withImages([pngImage('i1', 40, 30, { y: 500 }), jpegImage('i2', 40, 30, { y: 100, label: '  Capture de Bernard ' })]);
    const entries = whiteboardOutlineEntries(model);
    const texts = entries.map((e) => e.text);
    const lastElement = texts.lastIndexOf('Rectangle : Accueil') >= 0 ? Math.max(...entries.map((e, k) => (e.nodeId?.startsWith('e') ? k : -1))) : -1;
    // Ordre de lecture des images : de haut en bas.
    expect(texts.slice(lastElement + 1, lastElement + 3)).toEqual(['Image : Capture de Bernard', 'Image sans description']);
    expect(entries.slice(lastElement + 1, lastElement + 3).map((e) => [e.depth, e.nodeId])).toEqual([[0, 'i2'], [0, 'i1']]);
    expect(texts.indexOf('Flèches :')).toBe(lastElement + 3);
    const plan = whiteboardOutline(model);
    expect(plan).toBe(diagramOutline(model));
    expect(outlineEntries(model)).toEqual(entries);
    for (const image of model.images!) expect(plan).not.toContain(image.data.slice(0, 24));
    expect(plan).not.toMatch(/base64|data:|image\/png|image\/jpeg/);
  });

  it('tableau blanc fait d’une seule image : le plan n’est pas « vide »', () => {
    const model = checkWhiteboard({ schemaVersion: 3, kind: 'whiteboard', nodes: [], edges: [], strokes: [], images: [pngImage('i1')] });
    expect(whiteboardOutline(model)).toBe('Image sans description');
  });
});
