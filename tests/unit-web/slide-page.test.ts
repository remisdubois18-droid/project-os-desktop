import { afterEach, describe, expect, it, vi } from 'vitest';

class FakeWorker {}
const destroy = vi.fn(async () => undefined);
const destroyWorker = vi.fn();
let port: unknown = new FakeWorker();
const cleanup = vi.fn();
const render = vi.fn(() => ({ promise: Promise.resolve() }));
const getViewport = vi.fn(({ scale }: { scale: number }) => ({ width: 960 * scale, height: 540 * scale }));

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {},
  PDFWorker: class {
    get port() {
      return port;
    }
    destroy = destroyWorker;
  },
  getDocument: () => ({ promise: Promise.resolve({ getPage: async () => ({ getViewport, render, cleanup }) }), destroy }),
}));

import { renderSlide } from '../../src/renderer/features/meetings/SlidePage';

function stubDom() {
  const canvas = { width: 0, height: 0, toDataURL: vi.fn((type: string) => `data:${type};base64,AAAA`) };
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('document', { createElement: () => canvas });
  return canvas;
}

describe('essai pdf.js : rendu d’une page en image fixe', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    port = new FakeWorker();
    vi.clearAllMocks();
  });

  it('rend à 1 280 px de large, en JPEG data:, et libère la page et le document', async () => {
    const canvas = stubDom();
    const r = await renderSlide(new Uint8Array([1, 2, 3]), 1, 1280);
    expect(r.dataUrl).toMatch(/^data:image\/jpeg;base64,/);
    expect([canvas.width, canvas.height]).toEqual([1280, 720]);
    expect(r.mode).toBe('worker');
    expect(render).toHaveBeenCalledWith(expect.objectContaining({ background: '#ffffff' }));
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(destroyWorker).toHaveBeenCalledTimes(1);
  });

  it('sans fil de travail démarré, le rendu se fait sur le fil principal et le dit', async () => {
    stubDom();
    port = {};
    expect((await renderSlide(new Uint8Array([1]))).mode).toBe('fil-principal');
  });
});
