/**
 * Mots d'une instruction écrite par HSQLDB. Rien n'est exécuté : le lecteur reconnaît quelques formes fixes (`hsqldb-model.ts`)
 * et refuse toute autre instruction qui changerait les données.
 */
import { fail } from './errors';

export type SqlToken = { kind: 'word' | 'name' | 'text' | 'number' | 'sign' | 'end'; value: string };
const TOKEN = /\s*(?:"([^"]*(?:""[^"]*)*)"|'([^']*(?:''[^']*)*)'|(\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)|([\p{L}_$][\p{L}\p{N}_$]*)|([^\s"']))/uy;

export class SqlReader {
  private at = 0;
  private ahead: SqlToken | null = null;
  constructor(private readonly line: string) {}

  private scan(): SqlToken {
    TOKEN.lastIndex = this.at;
    const m = TOKEN.exec(this.line);
    if (!m) return this.line.slice(this.at).trim() === '' ? { kind: 'end', value: '' } : fail('journal');
    this.at = TOKEN.lastIndex;
    if (m[1] !== undefined) return { kind: 'name', value: m[1].replaceAll('""', '"') };
    if (m[2] !== undefined) return { kind: 'text', value: m[2].replaceAll("''", "'") };
    if (m[3] !== undefined) return { kind: 'number', value: m[3] };
    if (m[4] !== undefined) return { kind: 'word', value: m[4].toUpperCase() };
    return { kind: 'sign', value: m[5]! };
  }
  peek(): SqlToken {
    return (this.ahead ??= this.scan());
  }
  next(): SqlToken {
    const token = this.peek();
    this.ahead = null;
    return token;
  }
  /** Vrai et avancé si le prochain mot est celui-ci, sans guillemets. */
  word(value: string): boolean {
    const token = this.peek();
    if (token.kind !== 'word' || token.value !== value) return false;
    this.ahead = null;
    return true;
  }
  sign(value: string): boolean {
    const token = this.peek();
    if (token.kind !== 'sign' || token.value !== value) return false;
    this.ahead = null;
    return true;
  }
  need(ok: boolean): void {
    if (!ok) fail('journal');
  }
  name(): string {
    const token = this.next();
    return token.kind === 'name' || token.kind === 'word' ? token.value : fail('journal');
  }
  integer(): number {
    const minus = this.sign('-');
    const token = this.next();
    if (token.kind !== 'number' || !/^\d+$/.test(token.value)) return fail('journal');
    return minus ? -Number(token.value) : Number(token.value);
  }
  end(): void {
    this.need(this.peek().kind === 'end');
  }
}

/** Lignes d'un fichier `script` ou `log` : une instruction par ligne, en ASCII, les autres caractères en `\uXXXX`. */
export function* statements(bytes: Uint8Array): Generator<string> {
  const decoder = new TextDecoder('utf-8');
  for (let from = 0; from < bytes.length; ) {
    let to = bytes.indexOf(10, from);
    if (to < 0) to = bytes.length;
    const part = bytes.subarray(from, to);
    from = to + 1;
    if (part.some((b) => b >= 0x80)) fail('corrupt');
    const raw = decoder.decode(part).replace(/\r$/, '');
    if (raw.trim()) yield unescapeUnicode(raw);
  }
}

/** Écriture inverse de HSQLDB : tout `\u` suivi de quatre chiffres ; les tout derniers caractères d'une ligne restent tels quels. */
export function unescapeUnicode(raw: string): string {
  if (!raw.includes('\\u')) return raw;
  return raw.replace(/\\u(.{0,4})/gs, (whole, digits: string) => {
    if (digits.length < 4) return whole;
    return /^[0-9a-f]{4}$/i.test(digits) ? String.fromCharCode(Number.parseInt(digits, 16)) : fail('corrupt');
  });
}
