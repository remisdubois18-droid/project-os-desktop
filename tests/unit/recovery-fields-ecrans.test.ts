/**
 * Essai de garde (16b-src) de la tranche T1c (`sync-documents` §2.8, majeur 1 de la relecture de la v11) : les écrans
 * renvoient à chaque enregistrement des valeurs que la personne n'a pas saisies (`ItemEditor.tsx` : `title` = titre en
 * place ; `ProjectSheet.tsx` : `name`, `code`, `description` en place). L'essai (16b) de
 * `tests/integration/sync-dossier-recuperation.test.ts` rejoue ces paramètres **exacts** et vérifie que le dossier de
 * récupération ne garde que les champs réellement écrits.
 *
 * Cet essai relit la source des deux écrans : rouge si un écran passe à `items.update` ou à `projects.update` une clé que
 * (16b) ne rejoue pas — tant que (16b) ne la couvre pas (clé ajoutée à `REPLAYED` et à l'appel rejoué).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

/** Clés rejouées par (16b), par méthode (et l'écran d'où elles viennent). */
const REPLAYED: Record<'items.update' | 'projects.update', { screen: string; keys: string[] }> = {
  'items.update': { screen: 'src/renderer/features/projects/ItemEditor.tsx', keys: ['id', 'rev', 'title', 'fields', 'phase'] },
  'projects.update': { screen: 'src/renderer/features/projects/ProjectSheet.tsx', keys: ['id', 'rev', 'name', 'code', 'description', 'fields'] },
};

/** Texte de l'objet littéral (accolades équilibrées) qui suit `start` dans `src`. */
function objectAfter(src: string, start: number): string {
  const open = src.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(open + 1, i);
    }
  }
  throw new Error('objet non fermé');
}

/** Clés de premier niveau d'un objet littéral, décomposition conditionnelle (`...(c ? { phase } : {})`) comprise. */
export function literalKeys(body: string): string[] {
  const segments: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of body) {
    if ('({['.includes(ch)) depth += 1;
    if (')}]'.includes(ch)) depth -= 1;
    if (ch === ',' && depth === 0) {
      segments.push(current);
      current = '';
    } else current += ch;
  }
  if (current.trim()) segments.push(current);
  const keys: string[] = [];
  for (const raw of segments) {
    const seg = raw.trim();
    if (!seg) continue;
    if (seg.startsWith('...')) {
      // Clés des objets littéraux de la décomposition (`{ phase }`, `{ phase: x }`).
      for (const m of seg.matchAll(/\{([^{}]*)\}/g)) for (const k of literalKeys(m[1]!)) keys.push(k);
      continue;
    }
    const m = /^([A-Za-z_$][\w$]*)\s*(?::|$)/.exec(seg);
    if (m) keys.push(m[1]!);
    else keys.push(`?${seg}`);
  }
  return keys;
}

/** Clés passées par un écran à chaque appel `call('<méthode>', {...})`. */
function screenCalls(src: string, method: string): string[][] {
  const out: string[][] = [];
  const needle = `call('${method}',`;
  for (let at = src.indexOf(needle); at >= 0; at = src.indexOf(needle, at + 1)) out.push(literalKeys(objectAfter(src, at + needle.length)));
  return out;
}

/** Bloc de l'essai (16b) dans l'essai d'intégration. */
function block16b(): string {
  const src = read('tests/integration/sync-dossier-recuperation.test.ts');
  const start = src.indexOf("it('(16b)");
  const end = src.indexOf("\n  it('", start + 1);
  expect(start).toBeGreaterThan(0);
  return src.slice(start, end > 0 ? end : undefined);
}

describe('T1c (16b-src) — paramètres des écrans rejoués par (16b)', () => {
  for (const [method, { screen, keys }] of Object.entries(REPLAYED)) {
    it(`${method} : les clés passées par ${screen.split('/').at(-1)} sont celles que (16b) rejoue`, () => {
      const calls = screenCalls(read(screen), method);
      expect(calls.length, `appel ${method} introuvable dans ${screen}`).toBeGreaterThan(0);
      for (const c of calls) expect([...new Set(c)].sort(), `${screen} : clés de ${method}`).toEqual([...keys].sort());
      // (16b) rejoue chacune de ces clés dans un appel à la méthode.
      const replayed = screenCalls(block16b(), method).flat();
      for (const k of keys) expect(replayed, `(16b) ne rejoue pas la clé « ${k} » de ${method}`).toContain(k);
    });
  }

  it('lecture des clés : objet simple, clé abrégée, décomposition conditionnelle', () => {
    expect(literalKeys(' id: item.id, rev: item.rev, title: currentTitle, fields: patch, ...(phase !== undefined ? { phase } : {}) ')).toEqual(['id', 'rev', 'title', 'fields', 'phase']);
    expect(literalKeys(' id, code: code.trim() || null, description ')).toEqual(['id', 'code', 'description']);
    // Rouge si un écran ajoute une clé : la comparaison stricte la voit.
    expect(literalKeys(' id: 1, rev: 2, title: t, fields: f, priority: p ')).toContain('priority');
  });
});
