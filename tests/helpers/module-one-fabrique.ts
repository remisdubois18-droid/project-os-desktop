/** Modules WebAssembly fabriqués à la main (aucun outil externe) : mêmes exports que le lecteur OneNote, comportement choisi. */
const leb = (value: number): number[] => { const out: number[] = []; let n = value; do { let b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; out.push(b); } while (n); return out; };
const section = (id: number, body: number[]) => [id, ...leb(body.length), ...body];
const text = (value: string) => [...leb(value.length), ...Buffer.from(value)];
export const UNREACHABLE = [0x00, 0x0b];
export const LOOP_FOREVER = [0x03, 0x40, 0x0c, 0x00, 0x0b, 0x41, 0x00, 0x0b];
/** Fait croître la mémoire par 16 Mio jusqu'au refus, puis piège comme un échec d'allocation du module réel. */
export const GROW_THEN_TRAP = [0x03, 0x40, 0x41, 0x80, 0x02, 0x40, 0x00, 0x41, 0x7f, 0x46, 0x04, 0x40, 0x00, 0x0b, 0x0c, 0x00, 0x0b, 0x41, 0x00, 0x0b];
export interface FakeOptions { imports?: number; maxPages?: number | null; read?: number[]; caps?: number[]; exports?: readonly string[] }
export function fakeModule({ imports = 0, maxPages = 8192, read = UNREACHABLE, caps = UNREACHABLE, exports }: FakeOptions = {}): Buffer {
  const bodies = [[0x41, 0x01, 0x0b], read, caps, [0x41, 0x00, 0x0b]].map((body) => [...leb(body.length + 1), 0x00, ...body]);
  const names = exports ?? ['po_alloc', 'po_read_section', 'po_capabilities', 'po_out_ptr'];
  return Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    ...section(1, [0x02, 0x60, 0x00, 0x01, 0x7f, 0x60, 0x01, 0x7f, 0x01, 0x7f]),
    ...(imports ? section(2, [...leb(imports), ...Array.from({ length: imports }).flatMap(() => [...text('env'), ...text('host'), 0x00, 0x00])]) : []),
    ...section(3, [0x04, 0x01, 0x00, 0x00, 0x00]),
    ...section(5, [0x01, ...(maxPages === null ? [0x00, 0x01] : [0x01, 0x01, ...leb(maxPages)])]),
    ...section(7, [...leb(names.length + 1), ...text('memory'), 0x02, 0x00, ...names.flatMap((name, index) => [...text(name), 0x00, ...leb(imports + index)])]),
    ...section(10, [0x04, ...bodies.flat()])]);
}
