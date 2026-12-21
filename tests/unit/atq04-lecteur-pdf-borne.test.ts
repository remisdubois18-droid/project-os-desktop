/**
 * ATQ-04 (audit du 21/12/2026) — lecteur des PDF reçus.
 * (1) `isEvalSupported` : l'option n'existe plus dans pdf.js 6.5.438, qui n'évalue plus aucun texte comme du code (ni `eval`,
 *     ni `new Function`, hormis le repli d'une bibliothèque de compatibilité pour trouver l'objet global, jamais atteint) :
 *     essai témoin sur les fichiers livrés, pour qu'une autre version de pdf.js qui le réintroduirait soit vue.
 * (2) `--max-old-space-size` est ignoré par un processus utilitaire d'Electron : l'hôte relève la mémoire du processus et
 *     l'arrête au-delà du plafond (`maxMemoryBytes`) ; le lecteur PDF le demande.
 */
import { readFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { watchProcessMemory, type NodeForkOptions } from '../../src/backend/util/node-process';

const E = vi.hoisted(() => ({ metrics: [] as { pid: number; memory: { workingSetSize: number; privateBytes?: number } }[], children: [] as unknown[] }));
vi.mock('electron', () => ({
  app: { getAppMetrics: () => E.metrics },
  utilityProcess: {
    fork: () => {
      const child = Object.assign(new EventEmitter(), { pid: 4242, stdout: new PassThrough(), stderr: new PassThrough(), kill: vi.fn() });
      E.children.push(child);
      return child;
    },
  },
}));

afterEach(() => {
  vi.useRealTimers();
  E.metrics = [];
  E.children = [];
});

describe('ATQ-04 (1) — pdf.js livré : aucune évaluation de texte comme du code', () => {
  it('version 6.5.438 ; ni « isEvalSupported », ni eval, ni new Function hors du repli de l’objet global', () => {
    expect((JSON.parse(readFileSync('node_modules/pdfjs-dist/package.json', 'utf8')) as { version: string }).version).toBe('6.5.438');
    for (const f of ['node_modules/pdfjs-dist/legacy/build/pdf.mjs', 'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toContain('isEvalSupported');
      expect(src.match(/[^A-Za-z.]eval\(/g) ?? [], f).toEqual([]);
      expect(src.match(/[^A-Za-z]Function\(/g) ?? [], f).toEqual([' Function(']);
      expect(src, f).toContain("Function('return this')()");
    }
  });
});

describe('ATQ-04 (2) — relevé de la mémoire', () => {
  it('au-delà du plafond : une seule alerte, puis le relevé s’arrête', () => {
    vi.useFakeTimers();
    let bytes: number | null = 100;
    const onExceeded = vi.fn();
    watchProcessMemory({ maxBytes: 1000, read: () => bytes, onExceeded, intervalMs: 10 });
    vi.advanceTimersByTime(50);
    expect(onExceeded).not.toHaveBeenCalled();
    bytes = 2000;
    vi.advanceTimersByTime(10);
    expect(onExceeded).toHaveBeenCalledWith(2000);
    vi.advanceTimersByTime(100);
    expect(onExceeded).toHaveBeenCalledTimes(1);
  });
  it('mémoire inconnue ou relevé qui échoue : rien ; arrêté : plus rien', () => {
    vi.useFakeTimers();
    const onExceeded = vi.fn();
    const stop = watchProcessMemory({ maxBytes: 1000, read: () => null, onExceeded, intervalMs: 10 });
    vi.advanceTimersByTime(100);
    const stop2 = watchProcessMemory({ maxBytes: 1000, read: () => { throw new Error('x'); }, onExceeded, intervalMs: 10 });
    vi.advanceTimersByTime(100);
    stop();
    stop2();
    const stop3 = watchProcessMemory({ maxBytes: 1000, read: () => 5000, onExceeded, intervalMs: 10 });
    stop3();
    vi.advanceTimersByTime(100);
    expect(onExceeded).not.toHaveBeenCalled();
  });
});

describe('ATQ-04 (2) — hôte d’Electron : arrêt du processus au-delà du plafond', () => {
  const options = (over: Partial<NodeForkOptions> = {}): NodeForkOptions => ({ env: {}, serviceName: 'Lecture des PDF', ...over });

  it('mémoire relevée en Kio (et octets privés sous Windows) ; processus inconnu : null', async () => {
    const { processMemoryBytes } = await import('../../src/main/node-process-host');
    expect(processMemoryBytes(7, [{ pid: 7, memory: { workingSetSize: 2048 } }] as never)).toBe(2048 * 1024);
    expect(processMemoryBytes(7, [{ pid: 7, memory: { workingSetSize: 1024, privateBytes: 4096 } }] as never)).toBe(4096 * 1024);
    expect(processMemoryBytes(8, [{ pid: 7, memory: { workingSetSize: 1 } }] as never)).toBeNull();
  });

  it('plafond demandé : le processus qui le dépasse est arrêté ; sous le plafond, il vit', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { electronNodeProcessHost } = await import('../../src/main/node-process-host');
    electronNodeProcessHost.fork('/x/pdf-text-worker.cjs', ['/tmp/in.pdf'], options({ maxMemoryBytes: 768 * 1024 * 1024 }));
    const child = E.children[0] as { kill: ReturnType<typeof vi.fn> };
    E.metrics = [{ pid: 4242, memory: { workingSetSize: 300 * 1024 } }];
    vi.advanceTimersByTime(1000);
    expect(child.kill).not.toHaveBeenCalled();
    E.metrics = [{ pid: 4242, memory: { workingSetSize: 3600 * 1024 } }]; // 3,6 Gio, le pic relevé par l'audit
    vi.advanceTimersByTime(300);
    expect(child.kill).toHaveBeenCalledTimes(1);
  });

  it('sans plafond demandé (autres processus) : aucun relevé, aucun arrêt', async () => {
    vi.useFakeTimers();
    const { electronNodeProcessHost } = await import('../../src/main/node-process-host');
    electronNodeProcessHost.fork('/x/autre.cjs', [], options());
    const child = E.children[0] as { kill: ReturnType<typeof vi.fn> };
    E.metrics = [{ pid: 4242, memory: { workingSetSize: 9_000_000 } }];
    vi.advanceTimersByTime(5000);
    expect(child.kill).not.toHaveBeenCalled();
  });

  it('le lecteur PDF demande ce plafond', () => {
    const src = readFileSync('src/backend/util/pdf-text.ts', 'utf8');
    expect(src).toContain('maxMemoryBytes: PDF_TEXT_MAX_MEMORY_BYTES');
  });
});
