/**
 * Essai de garde (16b-src) de la tranche T1c (`sync-documents` §2.8, majeur 1 de la relecture de la v11) : les écrans
 * renvoient à chaque enregistrement des valeurs que la personne n'a pas saisies (`ItemEditor.tsx` : `title` = titre en
 * place ; `ProjectSheet.tsx` : `name`, `code`, `description` en place). L'essai (16b) de
 * `tests/integration/sync-dossier-recuperation.test.ts` rejoue ces paramètres **exacts** et vérifie que le dossier de
 * récupération ne garde que les champs réellement écrits.
 *
 * Cet essai relit la source des deux écrans : rouge si un écran passe à `items.update` ou à `projects.update` une clé que
 * (16b) ne rejoue pas — tant que (16b) ne la couvre pas (clé ajoutée à `REPLAYED` et à l'appel rejoué).
 *
 * Forme `whole` (« valeur entière », minor 4 de la seconde relecture de T1c) : la règle ne verse rien quand un appel porte
 * plusieurs paramètres écrits (`writes`). Chaque appel des écrans (`src/renderer/**`) à une méthode `whole` doit donc
 * porter **exactement un** paramètre de `writes` : rouge si un écran en envoie plusieurs ensemble (la saisie serait
 * perdue sans bruit) ou aucun.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPLAY_ONLY_METHODS } from '../../src/core/contracts/capture';
import { RECOVERY_FIELDS } from '../../src/backend/modules/sync/recovery-fields';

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

/** Fichiers `.tsx`/`.ts` des écrans. */
function rendererFiles(dir = join(ROOT, 'src', 'renderer')): string[] {
  const out: string[] = [];
  for (const n of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, n.name);
    if (n.isDirectory()) out.push(...rendererFiles(p));
    else if (/\.tsx?$/.test(n.name)) out.push(p);
  }
  return out;
}

/** Appels d'écran d'une méthode `whole` qui ne portent pas exactement un paramètre écrit. */
export function wholeDefects(method: string, writes: readonly string[], calls: { file: string; keys: string[] }[]): string[] {
  return calls.filter((c) => c.keys.filter((k) => writes.includes(k)).length !== 1).map((c) => `${c.file} : ${method} {${c.keys.join(', ')}}`);
}

describe('T1c (16b-src, forme `whole`) — appels des écrans des réunions : un seul paramètre écrit par appel', () => {
  const whole = Object.entries(RECOVERY_FIELDS).filter(([, e]) => e.kind === 'whole') as [string, { kind: 'whole'; writes: readonly string[] }][];
  const files = rendererFiles().map((f) => ({ file: relative(ROOT, f), src: readFileSync(f, 'utf8') }));

  it('méthodes `whole` connues : texte d’une ligne de liste à cocher et pack rejoué (les notes et les points de réunion sont passés à `update` par S2)', () => {
    expect(whole.map(([m]) => m).sort()).toEqual(['checklist.rename', 'checklist.renameList', 'comment.edit', 'packs.record']);
  });

  // Une méthode « rejeu seul » (DOC-3 : `packs.record`) n'est jamais appelée par un écran : rien à relire dans les écrans.
  for (const [method, entry] of whole.filter(([m]) => !REPLAY_ONLY_METHODS.includes(m as never))) {
    it(`${method} : chaque appel des écrans porte exactement un paramètre de « ${entry.writes.join(', ')} »`, () => {
      const calls = files.flatMap(({ file, src }) => screenCalls(src, method).map((keys) => ({ file, keys })));
      expect(calls.length, `aucun appel ${method} dans les écrans`).toBeGreaterThan(0);
      expect(wholeDefects(method, entry.writes, calls)).toEqual([]);
    });
  }

  it('rouge si un écran envoie deux paramètres écrits ensemble (ou aucun)', () => {
    const writes = ['title', 'notes', 'uncertain'];
    expect(wholeDefects('meetings.updateAgendaPoint', writes, [{ file: 'X.tsx', keys: literalKeys(' id: point.id, title: value, notes ') }])).toEqual(['X.tsx : meetings.updateAgendaPoint {id, title, notes}']);
    expect(wholeDefects('meetings.updateAgendaPoint', writes, [{ file: 'X.tsx', keys: ['id'] }])).toHaveLength(1);
    expect(wholeDefects('meetings.updateAgendaPoint', writes, [{ file: 'X.tsx', keys: ['id', 'notes'] }])).toEqual([]);
  });
});
