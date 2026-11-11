#!/usr/bin/env node
// SM-27 — inventaire par script des textes affichés qui contiennent « étape » ou « phase ».
// Lecture seule. Usage : node scripts/sm27-inventaire.mjs [--detail] [--racine src|tests]
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const detail = process.argv.includes('--detail');
const racine = process.argv.includes('--racine') ? process.argv[process.argv.indexOf('--racine') + 1] : 'src';
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? (n === 'node_modules' ? [] : walk(p)) : /\.(ts|tsx|md)$/.test(n) ? [p] : []; });
const RE = /[ée]tapes?|phases?/i;
const SQL = /\b(SELECT|INSERT|UPDATE|ALTER|CREATE|DELETE|PRAGMA|FROM|WHERE)\b.*\b(FROM|INTO|SET|TABLE|WHERE|VALUES)\b/;
const ignore = (f, t) => /migrations?\.ts$/.test(f) || SQL.test(t);
function textes(src) {
  const s = src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  const out = [];
  s.split('\n').forEach((l, i) => {
    for (const m of l.matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g)) if (/\s/.test(m[2]) || /^[A-ZÀ-Ý]/.test(m[2])) out.push([i + 1, m[2]]);
    for (const m of l.matchAll(/>([^<>{}=;]*[A-Za-zÀ-ÿ][^<>{}=;]*)</g)) out.push([i + 1, m[1]]);
  });
  return out;
}
function classe(t) {
  if (/\bphases?\b/i.test(t) && !/[ée]tapes?/i.test(t)) return 'PHASE';
  if (/[ée]tapes?\s*[‹<{$]|[ée]tape\s+\d|[ée]tape\s+‹|\$\{[^}]*\}\s*sur/i.test(t)) return 'ETAPE-numero';
  if (/\b(statut|état|états|colonne|carte|kanban|workflow|tableau)/i.test(t) && /[ée]tapes?/i.test(t)) return 'ETAPE-etats-carte?';
  return 'ETAPE-grande-etape?';
}
const comptes = {}; const fichiers = {}; const lignes = [];
for (const f of walk(racine)) {
  const s = readFileSync(f, 'utf8');
  for (const [n, t] of textes(s)) if (RE.test(t) && !ignore(f, t)) { const c = classe(t); comptes[c] = (comptes[c] ?? 0) + 1; (fichiers[c] ??= new Set()).add(f); lignes.push(`${c}\t${f}:${n}\t${t.trim().slice(0, 140)}`); }
}
console.log(`# racine ${racine}`);
for (const c of Object.keys(comptes).sort()) console.log(`${c}: ${comptes[c]} textes dans ${fichiers[c].size} fichiers`);
if (detail) console.log(lignes.sort().join('\n'));
