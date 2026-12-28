/** Lecture bornée d'octets reçus : toute lecture hors des bornes arrête l'import, jamais une valeur inventée. */
import { fail } from './errors';

export class ByteReader {
  private readonly view: DataView;
  readonly end: number;

  constructor(
    readonly bytes: Uint8Array,
    public at = 0,
    end = bytes.byteLength,
  ) {
    if (at < 0 || end > bytes.byteLength || at > end) fail('corrupt');
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.end = end;
  }

  /** Avance de `size` octets et rend la position de départ. */
  private step(size: number): number {
    const from = this.at;
    if (!Number.isInteger(size) || size < 0 || size > this.end - from) return fail('corrupt');
    this.at = from + size;
    return from;
  }
  u8 = (): number => this.view.getUint8(this.step(1));
  i8 = (): number => this.view.getInt8(this.step(1));
  u16le = (): number => this.view.getUint16(this.step(2), true);
  i16 = (): number => this.view.getInt16(this.step(2));
  i32 = (): number => this.view.getInt32(this.step(4));
  i32le = (): number => this.view.getInt32(this.step(4), true);
  i64 = (): bigint => this.view.getBigInt64(this.step(8));
  f32 = (): number => this.view.getFloat32(this.step(4));
  f64 = (): number => this.view.getFloat64(this.step(8));
  take(size: number): Uint8Array {
    const from = this.step(size);
    return this.bytes.subarray(from, from + size);
  }
}

export const toHex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** Entier signé en complément à deux, octet de poids fort en premier (nombres décimaux de Java). */
export function signedInteger(bytes: Uint8Array): bigint {
  if (!bytes.length || bytes.length > 256) return fail('corrupt');
  const value = BigInt(`0x${toHex(bytes)}`);
  return bytes[0]! & 0x80 ? value - (1n << BigInt(bytes.length * 8)) : value;
}

/** Texte « UTF modifié » de Java : le zéro sur deux octets, chaque moitié de caractère étendu sur trois. */
export function modifiedUtf8(bytes: Uint8Array): string {
  const units: string[] = [];
  let part: number[] = [];
  const flush = () => {
    units.push(String.fromCharCode(...part));
    part = [];
  };
  const tail = (i: number): number => {
    const b = bytes[i];
    return b === undefined || (b & 0xc0) !== 0x80 ? fail('corrupt') : b & 0x3f;
  };
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i]!;
    if (b < 0x80) { part.push(b); i += 1; }
    else if ((b & 0xe0) === 0xc0) { part.push(((b & 0x1f) << 6) | tail(i + 1)); i += 2; }
    else if ((b & 0xf0) === 0xe0) { part.push(((b & 0x0f) << 12) | (tail(i + 1) << 6) | tail(i + 2)); i += 3; }
    else return fail('corrupt');
    if (part.length >= 4096) flush();
  }
  flush();
  return units.join('');
}
