/**
 * TABLEAU-BLANC TB-7 — entrée d'une image à l'écran : prédicat du transfert (`isWhiteboardImageTransfer`), préparation
 * (`prepareWhiteboardImageFile` : contrôle à l'entrée, décodage, ré-encodage, contrôle au rangement) et éditeur du tableau
 * blanc (collage, dépôt, lecture seule, gestes sur l'image). La suite n'a pas de navigateur (TB-D13) : le décodeur et le
 * `canvas` sont **injectés** ; le moteur réel de la fenêtre est éprouvé par l'e2e `tableau-blanc-7-images`.
 */
import { describe, expect, it, vi } from 'vitest';
import { checkWhiteboard, inspectWhiteboardImage, whiteboardImageBytes, whiteboardOutline, type WhiteboardModel } from '../../src/core/diagrams';
import { find, flush, has, keyEvent, renderWith, type FakeHooks, type ReactNode } from '../fixtures/tableau-blanc/crochets';
import { base64, concat, exif, EXIF_AUTHOR, EXIF_GPS, jpeg, jpegSegment, latin1, png, pngChunk, pngHeaderOnly, pngImage } from '../fixtures/tableau-blanc/images';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';

const { fake } = await vi.hoisted(async () => ({ fake: (await import('../fixtures/tableau-blanc/crochets')).makeFakeHooks() as FakeHooks }));

vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = <K extends 'useState' | 'useRef' | 'useMemo' | 'useEffect'>(name: K, fallback: K | 'useLayoutEffect' = name) =>
    ((...args: unknown[]) => (fake.on ? (fake[name] as (...a: unknown[]) => unknown)(...args) : (real[fallback] as (...a: unknown[]) => unknown)(...args))) as never;
  return { ...real, useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useEffect: either('useEffect'), useLayoutEffect: either('useEffect', 'useLayoutEffect') };
});
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async (method: string) => Promise.reject(new Error(`Appel inattendu : ${method}`)) }));
vi.mock('../../src/renderer/components/toast', async (orig) => ({ ...(await orig<object>()), useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));
vi.mock('../../src/renderer/components/leave-guard', async (orig) => ({ ...(await orig<object>()), useDirtyGuard: () => undefined }));

const { default: WhiteboardEditor } = await import('../../src/renderer/features/diagrams/WhiteboardEditor');
const { isAddressTransfer, isWhiteboardImageTransfer, prepareWhiteboardImageFile, WHITEBOARD_JPEG_QUALITY } = await import('../../src/renderer/features/diagrams/whiteboard-image-input');
type Engine = import('../../src/renderer/features/diagrams/whiteboard-image-input').WhiteboardImageEngine;

const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
const fileOf = (bytes: Uint8Array, name = 'capture.png', type = 'image/png') => ({ name, type, size: bytes.byteLength, arrayBuffer: async () => bytes.slice().buffer as ArrayBuffer });
const item = { kind: 'file' };
const text = { kind: 'string' };

/** Moteur injecté : note ses appels ; ré-encode en un PNG ou un JPEG propre aux dimensions décodées. */
function engineOf(over: Partial<Engine> & { size?: { width: number; height: number } } = {}) {
  const seen: string[] = [];
  let closed = 0;
  const engine: Engine = {
    decode: async (bytes, mime) => {
      seen.push(`decode ${mime}`);
      const head = inspectWhiteboardImage(bytes, 'input');
      const size = over.size ?? (head.ok ? { width: head.width, height: head.height } : { width: 1, height: 1 });
      return { ...size, close: () => void (closed += 1) };
    },
    encode: async (image, mime) => {
      seen.push(`encode ${mime}`);
      // PNG de la forme que la fenêtre écrit (type de couleur 6, relevé de la relance 2), d'une autre teinte que les sources.
      return mime === 'image/png' ? png(image.width, image.height, { fill: 0x40 }) : jpeg(image.width, image.height);
    },
    ...over,
  };
  return { engine, seen, closed: () => closed };
}

describe('TB-7 — prédicat du transfert : un seul fichier, et rien d’autre', () => {
  it('un fichier : oui ; deux fichiers, HTML, adresse, texte : non', () => {
    expect(isWhiteboardImageTransfer({ types: ['Files'], items: [item], files: [fileOf(png(2, 2))] })).toBe(true);
    // Au survol, les fichiers ne sont pas lisibles : `items` et `types` jugent.
    expect(isWhiteboardImageTransfer({ types: ['Files'], items: [item], files: [] })).toBe(true);
    expect(isWhiteboardImageTransfer({ types: ['Files'], files: [fileOf(png(2, 2))] })).toBe(true);
    expect(isWhiteboardImageTransfer({ types: ['Files'], items: [item, item], files: [fileOf(png(2, 2)), fileOf(png(2, 2))] })).toBe(false);
    expect(isWhiteboardImageTransfer({ types: ['Files'], files: [fileOf(png(2, 2)), fileOf(png(2, 2))] })).toBe(false);
    expect(isWhiteboardImageTransfer({ types: ['text/html', 'Files'], items: [text, item], files: [fileOf(png(2, 2))] })).toBe(false);
    expect(isWhiteboardImageTransfer({ types: ['Files', 'text/uri-list'], items: [item], files: [fileOf(png(2, 2))] })).toBe(false);
    expect(isWhiteboardImageTransfer({ types: ['Files'], items: [item, text], files: [fileOf(png(2, 2))] })).toBe(false);
    expect(isWhiteboardImageTransfer({ types: ['text/plain'], items: [text], files: [] })).toBe(false);
    expect(isWhiteboardImageTransfer({ types: ['text/uri-list'], items: [text], files: [] })).toBe(false);
    expect(isWhiteboardImageTransfer({ types: ['text/html'], items: [text], files: [] })).toBe(false);
    expect(isWhiteboardImageTransfer({ types: [], files: [] })).toBe(false);
    expect(isWhiteboardImageTransfer({ types: ['Files'], files: [] })).toBe(false);
    expect(isWhiteboardImageTransfer(null)).toBe(false);
  });

  it('adresse : `text/uri-list`, ou texte simple qui commence comme une adresse ; jamais un transfert de fichier', () => {
    const plain = (value: string) => ({ types: ['text/plain'], getData: () => value });
    expect(isAddressTransfer({ types: ['text/uri-list', 'text/plain'], getData: () => 'https://exemple.invalid/x.png' })).toBe(true);
    for (const value of ['https://exemple.invalid/x.png', ' http://exemple.invalid/x.png', 'file:///c:/x.png', 'data:image/png;base64,AAAA', 'blob:x', 'FTP://x']) expect(isAddressTransfer(plain(value)), value).toBe(true);
    for (const value of ['Appeler la banque', 'voir https://exemple.invalid', '', 'httpd']) expect(isAddressTransfer(plain(value)), value).toBe(false);
    expect(isAddressTransfer({ types: ['Files', 'text/uri-list'], getData: () => 'https://exemple.invalid/x.png' })).toBe(false);
  });
});

describe('TB-7 — préparation : ce qui est rangé est le ré-encodage, jamais les octets reçus', () => {
  it('image collée portant Exif (auteur, GPS) : le résultat rangé est celui du ré-encodage, métadonnées absentes', async () => {
    const received = jpeg(40, 30, { extra: [exif(), jpegSegment(0xfe, ascii(EXIF_AUTHOR))] });
    expect(latin1(received)).toContain(EXIF_AUTHOR);
    const { engine, seen, closed } = engineOf();
    const result = await prepareWhiteboardImageFile(fileOf(received, 'photo.jpg', 'image/jpeg'), engine);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const stored = whiteboardImageBytes(result.image.data);
    expect(stored.ok).toBe(true);
    if (!stored.ok) return;
    // Les octets rangés sont ceux que le moteur a rendus, pas ceux reçus.
    expect(stored.bytes).toEqual(jpeg(40, 30));
    expect(stored.bytes).not.toEqual(received);
    const flat = latin1(stored.bytes);
    expect(flat).not.toContain(EXIF_AUTHOR);
    expect(flat).not.toContain(EXIF_GPS);
    expect(flat).not.toContain('Exif');
    expect(result.image).toMatchObject({ mime: 'image/jpeg', width: 40, height: 30 });
    expect(inspectWhiteboardImage(stored.bytes, 'stored')).toEqual({ ok: true, mime: 'image/jpeg', width: 40, height: 30 });
    expect(seen).toEqual(['decode image/jpeg', 'encode image/jpeg']);
    expect(closed()).toBe(1);
    expect(WHITEBOARD_JPEG_QUALITY).toBe(0.9);
  });

  it('PNG propre reçu : il est quand même décodé et ré-encodé (aucun chemin court)', async () => {
    const received = png(40, 30);
    const { engine, seen } = engineOf();
    const result = await prepareWhiteboardImageFile(fileOf(received), engine);
    expect(seen).toEqual(['decode image/png', 'encode image/png']);
    expect(result.ok && result.image.data).toBe(base64(png(40, 30, { fill: 0x40 })));
    expect(result.ok && result.image.data).not.toBe(base64(received));
  });

  it('Marc colle un PNG renommé « .jpg », annoncé JPEG : jugé PNG par ses octets ; un JPEG annoncé PNG : jugé JPEG', async () => {
    const { engine, seen } = engineOf();
    expect(await prepareWhiteboardImageFile(fileOf(png(40, 30), 'capture.jpg', 'image/jpeg'), engine)).toMatchObject({ ok: true, image: { mime: 'image/png' } });
    expect(await prepareWhiteboardImageFile(fileOf(jpeg(40, 30), 'photo.png', 'image/png'), engine)).toMatchObject({ ok: true, image: { mime: 'image/jpeg' } });
    expect(seen).toEqual(['decode image/png', 'encode image/png', 'decode image/jpeg', 'encode image/jpeg']);
    // Un SVG annoncé PNG n'atteint jamais le décodeur.
    const svg = await prepareWhiteboardImageFile(fileOf(ascii('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'), 'x.png', 'image/png'), engine);
    expect(svg).toEqual({ ok: false, problem: 'seules les images PNG et JPEG sont reçues (type jugé par les octets du fichier).' });
    expect(seen).toHaveLength(4);
  });

  it('Nadia : en-tête 100 000 × 100 000, PNG ou JPEG hors bornes : refusés sans décodage (sonde : aucun appel au décodeur)', async () => {
    const { engine, seen } = engineOf();
    const head = concat([0xff, 0xd8], jpegSegment(0xc0, [8, 0xff, 0xff, 0xff, 0xff, 1, 1, 0x11, 0]), ascii('suite illisible'));
    for (const bytes of [pngHeaderOnly(100_000, 100_000), pngHeaderOnly(4097, 4), head, jpeg(5000, 10)]) {
      const result = await prepareWhiteboardImageFile(fileOf(bytes), engine);
      expect(result).toMatchObject({ ok: false, problem: expect.stringMatching(/dimensions hors des bornes/) });
    }
    expect(seen).toEqual([]);
  });

  it('fichier de plus de 1 Mio : refusé à sa taille, sans lire ses octets', async () => {
    let read = 0;
    const { engine, seen } = engineOf();
    const heavy = { name: 'x.png', type: 'image/png', size: 1024 * 1024 + 1, arrayBuffer: async () => (read++, new ArrayBuffer(0)) };
    expect(await prepareWhiteboardImageFile(heavy, engine)).toEqual({ ok: false, problem: 'l’image dépasse 1 Mio.' });
    expect(read).toBe(0);
    expect(seen).toEqual([]);
  });

  it('JPEG ré-encodé avec un profil de couleur (`APP2` « ICC_PROFILE », écrit par Chromium) : le profil est retiré, lui seul ; tout autre `APP2` est refusé', async () => {
    const icc = jpegSegment(0xe2, concat(ascii('ICC_PROFILE\u0000'), [1, 1], ascii('profil sRGB')));
    const withProfile = engineOf({ encode: async (image) => jpeg(image.width, image.height, { extra: [icc] }) });
    const result = await prepareWhiteboardImageFile(fileOf(jpeg(40, 30), 'photo.jpg', 'image/jpeg'), withProfile.engine);
    expect(result).toMatchObject({ ok: true, image: { mime: 'image/jpeg', width: 40, height: 30 } });
    if (result.ok) {
      const stored = whiteboardImageBytes(result.image.data);
      expect(stored.ok && latin1(stored.bytes)).not.toContain('ICC_PROFILE');
      expect(stored.ok && stored.bytes).toEqual(jpeg(40, 30));
    }
    const other = engineOf({ encode: async (image) => jpeg(image.width, image.height, { extra: [jpegSegment(0xe2, ascii('MPF\u0000'))] }) });
    expect(await prepareWhiteboardImageFile(fileOf(jpeg(40, 30)), other.engine)).toEqual({ ok: false, problem: 'après ré-encodage, métadonnées (segment APP2) non admises au rangement.' });
  });

  it('le résultat du ré-encodage est contrôlé : métadonnées, autre type, autres dimensions, bornes rejouées, décodage en échec', async () => {
    const good = fileOf(png(40, 30));
    const dirty = engineOf({ encode: async () => png(40, 30, { extra: [pngChunk('tEXt', ascii('Auteur'))] }) });
    expect(await prepareWhiteboardImageFile(good, dirty.engine)).toEqual({ ok: false, problem: 'après ré-encodage, morceau « tEXt » non admis au rangement.' });
    expect(dirty.closed()).toBe(1);
    const otherType = engineOf({ encode: async () => jpeg(40, 30) });
    expect((await prepareWhiteboardImageFile(good, otherType.engine)).ok).toBe(false);
    const otherSize = engineOf({ encode: async () => png(41, 30) });
    expect((await prepareWhiteboardImageFile(good, otherSize.engine)).ok).toBe(false);
    // Orientation appliquée par le décodeur : l'image rangée a les dimensions décodées (30 × 40), pas celles de l'en-tête reçu.
    const turned = engineOf({ size: { width: 30, height: 40 } });
    expect(await prepareWhiteboardImageFile(fileOf(jpeg(40, 30)), turned.engine)).toMatchObject({ ok: true, image: { width: 30, height: 40 } });
    // Bornes rejouées sur l'image décodée : jamais de `canvas` hors bornes.
    const huge = engineOf({ size: { width: 5000, height: 10 } });
    expect(await prepareWhiteboardImageFile(good, huge.engine)).toMatchObject({ ok: false, problem: expect.stringMatching(/dimensions hors des bornes/) });
    expect(huge.seen).toEqual(['decode image/png']);
    expect(huge.closed()).toBe(1);
    const broken = engineOf({ decode: async () => Promise.reject(new Error('InvalidStateError')) });
    expect(await prepareWhiteboardImageFile(good, broken.engine)).toEqual({ ok: false, problem: 'l’image n’a pas pu être lue par ce poste (fichier abîmé ou format non reconnu).' });
    const failing = engineOf({ encode: async () => Promise.reject(new Error('toBlob')) });
    expect((await prepareWhiteboardImageFile(good, failing.engine)).ok).toBe(false);
    expect(failing.closed()).toBe(1);
  });
});

/* ------------------------------------------------------------------ Éditeur du tableau blanc */

const ctx = (status = 'active') => ({ project: { id: 'p1', name: 'Projet', status }, items: [], method: { definition: { objectTypes: [], views: [] } } }) as never;
const reading = (content: WhiteboardModel) => ({ documentId: 'doc-1', versionId: 'v3', version: 3, latestVersion: 3, latestVersionId: 'v3', title: 'Tableau de l’atelier', content, outline: whiteboardOutline(content) });

function mount(opts: { model?: WhiteboardModel; mayWrite?: boolean; engine?: Engine } = {}) {
  fake.reset();
  let message = '';
  const used = opts.engine ? null : engineOf();
  const props = () => ({
    ctx: ctx(),
    documentId: 'doc-1',
    opened: { read: reading(opts.model ?? sampleWhiteboard()), skipped: [], newerFormat: null, mayWrite: opts.mayWrite ?? true },
    onClose: () => undefined,
    message,
    announce: (m: string) => void (message = m),
    imageEngine: opts.engine ?? used!.engine,
  });
  const render = () => renderWith(fake, WhiteboardEditor as unknown as (p: unknown) => ReactNode, props());
  let tree = render();
  flush(fake);
  tree = render();
  const ed = {
    seen: used?.seen ?? [],
    get tree() {
      return tree;
    },
    get message() {
      return message;
    },
    step() {
      tree = render();
      flush(fake);
      tree = render();
      return tree;
    },
    /** Laisse finir la lecture du fichier et la préparation de l'image, puis rend de nouveau. */
    async settle() {
      for (let k = 0; k < 5; k++) await new Promise<void>((resolve) => setTimeout(resolve, 0));
      return ed.step();
    },
  };
  return ed;
}

const root = (tree: ReactNode) => find(tree, 'data-testid', 'whiteboard-editor');
const shown = (tree: ReactNode): WhiteboardModel => find(tree, 'data-testid', 'whiteboard-canvas-slot').props.model as WhiteboardModel;
const canvas = (tree: ReactNode) => find(tree, 'data-testid', 'whiteboard-canvas-slot').props as Record<string, (...a: unknown[]) => void> & { notice: string | null; selectedId: string | null };
const transfer = (files: ReturnType<typeof fileOf>[], types = ['Files'], plain = '') => ({ types, files, items: files.map(() => item), getData: (type: string) => (type === 'text/plain' ? plain : ''), dropEffect: '' });
function event(data: unknown, key: 'clipboardData' | 'dataTransfer', tag = 'DIV', prevented = false) {
  const ev = { [key]: data, target: { tagName: tag, isContentEditable: false }, clientX: 10, clientY: 10, defaultPrevented: prevented, preventDefault: () => void (ev.defaultPrevented = true) } as Record<string, unknown> & { defaultPrevented: boolean };
  return ev;
}
const paste = async (ed: ReturnType<typeof mount>, data: unknown, tag = 'DIV', prevented = false) => {
  const ev = event(data, 'clipboardData', tag, prevented);
  (root(ed.tree).props.onPaste as (e: unknown) => void)(ev);
  await ed.settle();
  return ev;
};
const press = (ed: ReturnType<typeof mount>, key: string, mods: Parameters<typeof keyEvent>[1] = {}) => {
  (root(ed.tree).props.onKeyDown as (e: unknown) => void)(keyEvent(key, mods));
  ed.step();
};

describe('TB-7 — éditeur du tableau blanc : coller et déposer une image', () => {
  it('collage d’un fichier image : ré-encodé, posé au centre de la vue, version 3, choisi, annoncé ; le plan le dit', async () => {
    const ed = mount();
    const received = jpeg(640, 480, { extra: [exif()] });
    const ev = await paste(ed, transfer([fileOf(received, 'photo.jpg', 'image/jpeg')]));
    expect(ev.defaultPrevented).toBe(true);
    const model = shown(ed.tree);
    expect(model.schemaVersion).toBe(3);
    expect(model.images).toHaveLength(1);
    const image = model.images![0]!;
    // Sans vue (canevas non monté ici) : centre en (0, 0), image à sa taille.
    expect(image).toMatchObject({ id: 'i1', mime: 'image/jpeg', width: 640, height: 480, x: -320, y: -240, w: 640, h: 480 });
    expect(image.data).toBe(base64(jpeg(640, 480)));
    expect(image.data).not.toBe(base64(received));
    expect(() => checkWhiteboard(model)).not.toThrow();
    expect(canvas(ed.tree).selectedId).toBe('i1');
    expect(ed.message).toBe('Image ajoutée, sans description. F2 pour la décrire.');
    expect(root(ed.tree).props['data-dirty']).toBe('true');
    expect(root(ed.tree).props['data-images']).toBe(1);
    expect(has(ed.tree, 'data-testid', 'whiteboard-image-panel')).toBe(true);
    expect(whiteboardOutline(model)).toContain('Image sans description');
    expect(ed.seen).toEqual(['decode image/jpeg', 'encode image/jpeg']);
  });

  it('dépôt d’un fichier image : posé au point de dépôt ; au survol, le dépôt est admis', async () => {
    const ed = mount();
    const over = event(transfer([]), 'dataTransfer');
    (over.dataTransfer as { items: unknown[] }).items = [item];
    (root(ed.tree).props.onDragOver as (e: unknown) => void)(over);
    expect(over.defaultPrevented).toBe(true);
    expect((over.dataTransfer as { dropEffect: string }).dropEffect).toBe('copy');
    // La vue du canevas donne le point du dessin sous le pointeur.
    (find(ed.tree, 'data-testid', 'whiteboard-canvas-slot').props.view as { current: unknown }).current = { center: () => ({ x: 0, y: 0 }), at: () => ({ x: 500, y: 300 }) };
    const drop = event(transfer([fileOf(png(40, 30))]), 'dataTransfer');
    (root(ed.tree).props.onDrop as (e: unknown) => void)(drop);
    await ed.settle();
    expect(drop.defaultPrevented).toBe(true);
    expect(shown(ed.tree).images![0]).toMatchObject({ mime: 'image/png', x: 480, y: 285, w: 40, h: 30 });
  });

  it('grande image : réduite pour tenir dans les bornes des tailles, proportions gardées', async () => {
    const ed = mount();
    await paste(ed, transfer([fileOf(png(4096, 2048))]));
    expect(shown(ed.tree).images![0]).toMatchObject({ width: 4096, height: 2048, w: 2000, h: 1000 });
  });

  it('lecture seule : collage et dépôt refusés par l’éditeur du tableau blanc, phrase dite, rien n’est décodé', async () => {
    const ed = mount({ mayWrite: false });
    const ev = await paste(ed, transfer([fileOf(png(40, 30))]));
    expect(ev.defaultPrevented).toBe(true);
    expect(ed.message).toBe('Collage refusé : ce tableau blanc est en lecture seule.');
    expect(canvas(ed.tree).notice).toBe('Collage refusé : ce tableau blanc est en lecture seule.');
    const drop = event(transfer([fileOf(png(40, 30))]), 'dataTransfer');
    (root(ed.tree).props.onDrop as (e: unknown) => void)(drop);
    await ed.settle();
    expect(ed.message).toBe('Dépôt refusé : ce tableau blanc est en lecture seule.');
    const over = event(transfer([fileOf(png(40, 30))]), 'dataTransfer');
    (root(ed.tree).props.onDragOver as (e: unknown) => void)(over);
    expect((over.dataTransfer as { dropEffect: string }).dropEffect).toBe('none');
    expect(shown(ed.tree).images).toBeUndefined();
    expect(shown(ed.tree).schemaVersion).toBe(2);
    expect(root(ed.tree).props['data-dirty']).toBe('false');
    expect(ed.seen).toEqual([]);
  });

  it('fichier qui n’est pas une image, image hors bornes, 21e image : refusés avec une phrase, rien ne change', async () => {
    const ed = mount();
    await paste(ed, transfer([fileOf(ascii('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'dessin.svg', 'image/svg+xml')]));
    expect(ed.message).toBe('Collage refusé : seules les images PNG et JPEG sont reçues (type jugé par les octets du fichier).');
    await paste(ed, transfer([fileOf(ascii('%PDF-1.7'), 'note.pdf', 'application/pdf')]));
    expect(ed.message).toMatch(/^Collage refusé : seules les images PNG et JPEG/);
    await paste(ed, transfer([fileOf(pngHeaderOnly(5000, 5000))]));
    expect(ed.message).toMatch(/^Collage refusé : dimensions hors des bornes/);
    const drop = event(transfer([fileOf(Uint8Array.from([137, 80, 78, 71]))]), 'dataTransfer');
    (root(ed.tree).props.onDrop as (e: unknown) => void)(drop);
    await ed.settle();
    expect(ed.message).toMatch(/^Dépôt refusé : /);
    expect(shown(ed.tree).images).toBeUndefined();
    expect(root(ed.tree).props['data-dirty']).toBe('false');
    expect(ed.seen).toEqual([]);
    // 21e image : refus du noyau, dit avec le préfixe du geste.
    const full = mount({ model: checkWhiteboard({ ...sampleWhiteboard(), schemaVersion: 3, images: Array.from({ length: 20 }, (_v, k) => pngImage(`i${k + 1}`, 4, 4)) }) });
    await paste(full, transfer([fileOf(png(4, 4))]));
    expect(full.message).toBe('Collage refusé : Tableau blanc : plus de 20 images.');
    expect(shown(full.tree).images).toHaveLength(20);
  });

  it('adresse collée hors d’un champ : refusée, jamais suivie ; dans un champ de saisie, c’est du texte ; plusieurs fichiers : phrase du tableau blanc', async () => {
    const ed = mount();
    const address = await paste(ed, { types: ['text/plain'], files: [], items: [text], getData: () => 'https://exemple.invalid/photo.png' });
    expect(address.defaultPrevented).toBe(true);
    expect(ed.message).toBe('Collage refusé : une adresse d’image n’est jamais suivie. Collez ou déposez le fichier PNG ou JPEG lui-même.');
    const list = await paste(ed, { types: ['text/uri-list'], files: [], items: [text], getData: () => 'https://exemple.invalid/photo.png' });
    expect(list.defaultPrevented).toBe(true);
    const typed = await paste(ed, { types: ['text/plain'], files: [], items: [text], getData: () => 'https://exemple.invalid/photo.png' }, 'INPUT');
    expect(typed.defaultPrevented).toBe(false);
    // Déjà refusé par l'éditeur des schémas (plusieurs fichiers, ou fichier avec contenu mis en forme) : phrase du tableau blanc.
    await paste(ed, transfer([fileOf(png(4, 4)), fileOf(png(4, 4))]), 'DIV', true);
    expect(ed.message).toMatch(/^Collage refusé : collez un seul fichier image PNG ou JPEG/);
    await paste(ed, { types: ['text/html'], files: [], items: [text], getData: () => '' }, 'DIV', true);
    expect(shown(ed.tree).images).toBeUndefined();
    expect(ed.seen).toEqual([]);
  });
});

describe('TB-7 — éditeur du tableau blanc : gestes sur une image', () => {
  async function withImage() {
    const ed = mount();
    await paste(ed, transfer([fileOf(png(40, 30))]));
    return ed;
  }

  it('choisir dans le plan, décrire (F2 puis saisie), déplacer (Alt + flèches), changer la taille, supprimer (Suppr), annuler (Ctrl + Z)', async () => {
    const ed = await withImage();
    // Le plan porte l'image : elle se choisit comme un élément.
    expect(has(ed.tree, 'data-plan-node', 'i1')).toBe(true);
    canvas(ed.tree).onSelect!(null);
    ed.step();
    (find(ed.tree, 'data-plan-node', 'i1').props.onClick as (e: object) => void)({});
    ed.step();
    expect(canvas(ed.tree).selectedId).toBe('i1');
    // Décrire.
    press(ed, 'F2');
    const label = find(ed.tree, 'id', 'whiteboard-image-label');
    (label.props.onChange as (e: unknown) => void)({ target: { value: '  Capture de Bernard ' } });
    ed.step();
    (find(ed.tree, 'id', 'whiteboard-image-label').props.onKeyDown as (e: unknown) => void)({ key: 'Enter', preventDefault: () => undefined, stopPropagation: () => undefined });
    ed.step();
    expect(shown(ed.tree).images![0]!.label).toBe('Capture de Bernard');
    expect(ed.message).toBe('Description de l’image : « Capture de Bernard ».');
    expect(whiteboardOutline(shown(ed.tree))).toContain('Image : Capture de Bernard');
    // Déplacer.
    const before = shown(ed.tree).images![0]!;
    press(ed, 'ArrowRight', { alt: true });
    press(ed, 'ArrowDown', { alt: true, shift: true });
    const moved = shown(ed.tree).images![0]!;
    expect(moved.x).toBeGreaterThan(before.x);
    expect(moved.y).toBeGreaterThan(before.y);
    expect(ed.message).toBe('Image : Capture de Bernard : déplacée vers le bas.');
    // Déplacer à la souris (fin d'un glisser du canevas).
    canvas(ed.tree).onPlace!('i1', 700, 800);
    ed.step();
    expect(shown(ed.tree).images![0]).toMatchObject({ x: 700, y: 800 });
    // Taille, dans le panneau.
    (find(ed.tree, 'id', 'whiteboard-image-w').props.onChange as (e: unknown) => void)({ target: { value: '120' } });
    ed.step();
    (find(ed.tree, 'id', 'whiteboard-image-h').props.onChange as (e: unknown) => void)({ target: { value: '90' } });
    ed.step();
    (find(ed.tree, 'id', 'whiteboard-image-h').props.onBlur as () => void)();
    ed.step();
    expect(shown(ed.tree).images![0]).toMatchObject({ w: 120, h: 90, width: 40, height: 30 });
    // Taille hors bornes : refus du noyau, rien ne change.
    (find(ed.tree, 'id', 'whiteboard-image-w').props.onChange as (e: unknown) => void)({ target: { value: '5000' } });
    ed.step();
    (find(ed.tree, 'id', 'whiteboard-image-w').props.onBlur as () => void)();
    ed.step();
    expect(ed.message).toMatch(/Image : taille hors des bornes/);
    expect(shown(ed.tree).images![0]).toMatchObject({ w: 120, h: 90 });
    // Supprimer : plus d'image, retour à la version 2 sans le champ.
    press(ed, 'Delete');
    expect(shown(ed.tree).images).toBeUndefined();
    expect(shown(ed.tree).schemaVersion).toBe(2);
    expect(Object.keys(shown(ed.tree))).toEqual(['schemaVersion', 'kind', 'nodes', 'edges', 'strokes']);
    expect(() => checkWhiteboard(shown(ed.tree))).not.toThrow();
    // Annuler : l'image revient, avec sa version 3.
    press(ed, 'z', { ctrl: true });
    expect(shown(ed.tree).images).toHaveLength(1);
    expect(shown(ed.tree).schemaVersion).toBe(3);
  });

  it('annulation : une image non modifiée est partagée entre les états, jamais copiée ; aucune flèche vers une image', async () => {
    const ed = await withImage();
    const first = shown(ed.tree).images![0]!;
    // Un geste sur un autre élément : l'image reste le même objet.
    canvas(ed.tree).onPlace!('e1', 50, 60);
    ed.step();
    expect(shown(ed.tree).images![0]).toBe(first);
    // Un déplacement de l'image fait un objet neuf, dont le contenu reste le même texte (aucune copie des octets).
    canvas(ed.tree).onPlace!('i1', 10, 10);
    ed.step();
    const moved = shown(ed.tree).images![0]!;
    expect(moved).not.toBe(first);
    expect(moved.data).toBe(first.data);
    press(ed, 'z', { ctrl: true });
    expect(shown(ed.tree).images![0]).toBe(first);
    // Flèche vers une image : refusée par l'opération (l'image n'est pas un élément).
    canvas(ed.tree).onLink!('e1', 'i1');
    ed.step();
    expect(shown(ed.tree).edges).toHaveLength(2);
    expect(canvas(ed.tree).notice).toBe('Élément introuvable.');
  });
});
