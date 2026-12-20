/**
 * UI-SOMBRE — en thème clair, chaque valeur calculée reste celle de la base `990da057` (avant le chantier), feuille par feuille.
 * Les `var(--x, repli)` sont résolues comme le navigateur : jeton défini → sa valeur, sinon le repli. Le bloc sombre est exclu.
 * Seules exceptions admises, écrites ci-dessous : des jetons nouveaux dans `:root`, et `.documents-preview { color }` (égale à `--text` en clair).
 */
import { describe, expect, it } from 'vitest';
import { cheminDe } from './chemin-fichier';

const nodeCp = 'node:child_process';
const nodeFs = 'node:fs';
const cp = (await import(nodeCp)) as { execFileSync(c: string, a: string[], o: { encoding: 'utf8'; cwd: string; maxBuffer: number }): string };
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string; readdirSync(p: string, o: { recursive: true }): string[] };
const repo = cheminDe(new URL('../../', import.meta.url));
const BASE = '990da057';

type Decl = { key: string; value: string };

/** Découpe une feuille en déclarations (contexte = prélude des blocs imbriqués). */
export function declarations(css: string): Decl[] {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out: Decl[] = [];
  const seen = new Map<string, number>();
  const stack: string[] = [];
  let buf = '';
  let paren = 0;
  let quote = '';
  const flushDecl = () => {
    const t = buf.trim();
    buf = '';
    const i = t.indexOf(':');
    if (!t || i < 0) return;
    const ctx = stack.join(' ⟶ ');
    const k0 = `${ctx} | ${t.slice(0, i).trim()}`;
    const n = (seen.get(k0) ?? 0) + 1;
    seen.set(k0, n);
    out.push({ key: `${k0} #${n}`, value: t.slice(i + 1).trim() });
  };
  for (const ch of src) {
    if (quote) { buf += ch; if (ch === quote) quote = ''; continue; }
    if (ch === '"' || ch === "'") { quote = ch; buf += ch; continue; }
    if (ch === '(') paren++;
    if (ch === ')') paren--;
    if (paren === 0 && ch === '{') { stack.push(buf.trim().replace(/\s+/g, ' ')); buf = ''; continue; }
    if (paren === 0 && ch === '}') { flushDecl(); stack.pop(); continue; }
    if (paren === 0 && ch === ';') { flushDecl(); continue; }
    buf += ch;
  }
  return out;
}

const norm = (v: string) =>
  v
    .toLowerCase()
    .replace(/#([0-9a-f])([0-9a-f])([0-9a-f])\b/g, '#$1$1$2$2$3$3')
    .replace(/\bwhite\b/g, '#ffffff')
    .replace(/\btransparent\b/g, 'rgba(0,0,0,0)')
    .replace(/\s+/g, '');

/** Résout les `var()` dont le jeton est défini à la racine claire, ou dont un repli existe (jeton absent). */
function resolve(value: string, tokens: Record<string, string>, depth = 0): string {
  let out = '';
  for (let i = 0; i < value.length; ) {
    if (value.startsWith('var(', i)) {
      let d = 0, j = i + 3;
      for (; j < value.length; j++) { if (value[j] === '(') d++; if (value[j] === ')' && --d === 0) break; }
      const inner = value.slice(i + 4, j);
      const c = inner.indexOf(',');
      const name = (c < 0 ? inner : inner.slice(0, c)).trim();
      const fb = c < 0 ? undefined : inner.slice(c + 1).trim();
      if (name in tokens && depth < 8) out += resolve(tokens[name]!, tokens, depth + 1);
      else if (fb !== undefined && depth < 8) out += resolve(fb, tokens, depth + 1);
      else out += value.slice(i, j + 1);
      i = j + 1;
    } else out += value[i++];
  }
  return out;
}

/** Valeurs calculées du thème clair d'une feuille : clé → valeur résolue normalisée. */
export function lightComputed(css: string, rootCss: string): { values: Map<string, string>; tokens: Record<string, string> } {
  const decls = declarations(css).filter((d) => !d.key.includes('data-theme'));
  const tokens: Record<string, string> = {};
  for (const d of declarations(rootCss)) if (!d.key.includes('data-theme') && d.key.startsWith(':root | --')) tokens[d.key.split(' | ')[1]!.replace(/ #\d+$/, '')] = d.value;
  const values = new Map<string, string>();
  for (const d of decls) values.set(d.key, norm(resolve(d.value, tokens)));
  return { values, tokens };
}

const git = (...a: string[]) => cp.execFileSync('git', a, { encoding: 'utf8', cwd: repo, maxBuffer: 1 << 26 });
const baseOf = (p: string): string | null => { try { return git('show', `${BASE}:${p}`); } catch { return null; } };

const files = fs
  .readdirSync(repo + 'src/renderer', { recursive: true })
  .filter((f) => f.endsWith('.css'))
  .map((f) => `src/renderer/${f}`)
  .filter((f) => !f.includes('/features/backup/'));

/** Déclarations ajoutées admises (clé sans contexte → raison). */
const ADDED_OK: Record<string, string> = {
  '.documents-preview | color #1': 'le sombre en a besoin (page claire) ; en clair, égale à --text hérité',
};

/**
 * Écarts voulus par rapport à la base (clé = chemin de la feuille :: déclaration → ancienne valeur, seule valeur nouvelle admise). Raison : D-255, contraste AA des barres de
 * frise en clair (`--timeline-todo` / `--timeline-cancelled`, texte blanc ≥ 4,5 : 1). Toute autre valeur reste rouge.
 */
const CHANGED_OK: Record<string, { ancien: string; nouveau: string }> = {
  'src/renderer/styles.css :: .timeline-bar.cat-todo | background #1': { ancien: '#5b7fc7', nouveau: '#4a6fb5' },
  'src/renderer/styles.css :: .timeline-bar.cat-cancelled | background #1': { ancien: '#9aa3b0', nouveau: '#6b7686' },
};

/** Les cinq tailles de texte du gabarit (jetons `--fs-*` de styles.css, chantier D1). */
const TAILLES_D1 = new Set(['13px', '14px', '16px', '20px', '28px']);

describe('thème clair : valeurs calculées identiques à la base', () => {
  it('la base est lisible (historique git présent)', () => {
    expect(baseOf('src/renderer/styles.css')).toContain('--primary: #2b5797');
  });
  it.each(files)('%s', (path) => {
    const old = baseOf(path);
    if (old === null) return; // feuille née après la base : rien à comparer
    const a = lightComputed(old, baseOf('src/renderer/styles.css')!);
    const b = lightComputed(fs.readFileSync(repo + path, 'utf8'), fs.readFileSync(repo + 'src/renderer/styles.css', 'utf8'));
    const diffs: string[] = [];
    for (const [k, v] of a.values) {
      if (k.startsWith(':root | --') && !(k in b.tokens)) { /* jeton de base supprimé */ }
      const nv = b.values.get(k);
      const ok = CHANGED_OK[`${path} :: ${k}`]; // clé = chemin de la feuille + déclaration : aucune autre feuille n'en profite
      if (ok && v === ok.ancien && nv === ok.nouveau) continue; // D-255 : contraste AA des barres de frise en clair
      // D1 (VIS-02, audit du 18/12/2026, D-464) : les tailles de texte passent aux cinq jetons ; une taille changée n'est admise que vers l'un d'eux.
      if (/\| font-size #\d+$/.test(k) && nv !== undefined && TAILLES_D1.has(nv)) continue;
      if (nv !== v) diffs.push(`${k}\n   base : ${v}\n   clair : ${nv ?? '(absent)'}`);
    }
    for (const [k, v] of b.values) {
      if (a.values.has(k)) continue;
      if (/^:root \| --/.test(k)) continue; // jeton nouveau : sans effet tant qu'aucune règle ne l'emploie (vérifié par les comparaisons)
      const bare = k.slice(k.indexOf('|') > 0 ? 0 : 0);
      const okKey = Object.keys(ADDED_OK).find((x) => bare.endsWith(x));
      if (okKey && v === norm(resolve(b.tokens['--text']!, b.tokens))) continue;
      diffs.push(`${k}\n   ajoutée : ${v}`);
    }
    expect(diffs, diffs.join('\n')).toEqual([]);
  });
});
