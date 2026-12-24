#!/usr/bin/env node
// D-430 — faux Claude Code pour les essais : `auth status` (JSON, code 0 si connecté) et `-p --output-format json`.
// Comportement réglé par des variables : FAUX_CLAUDE_JOURNAL (fichier où écrire ce qui a été reçu), FAUX_CLAUDE_ETAT
// (`connecte`, `deconnecte`, `limite`, `lent` : ne répond pas avant une minute).
import { appendFileSync, readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const etat = process.env.FAUX_CLAUDE_ETAT ?? 'connecte';
const journal = process.env.FAUX_CLAUDE_JOURNAL;
if (args[0] === 'auth' && args[1] === 'status') {
  if (etat === 'deconnecte') {
    process.stdout.write(JSON.stringify({ loggedIn: false, authMethod: 'none' }));
    process.exit(1);
  }
  process.stdout.write(JSON.stringify({ loggedIn: true, authMethod: 'claude.ai' }));
  process.exit(0);
}
const chunks = [];
process.stdin.on('data', (c) => chunks.push(c));
process.stdin.on('end', () => {
  const prompt = Buffer.concat(chunks).toString('utf8');
  const fileAt = args.indexOf('--system-prompt-file');
  const system = fileAt >= 0 ? readFileSync(args[fileAt + 1], 'utf8') : '';
  const model = args[args.indexOf('--model') + 1];
  if (journal) appendFileSync(journal, JSON.stringify({ args, cwd: process.cwd(), prompt, system, safe: process.env.CLAUDE_CODE_SAFE_MODE ?? null }) + '\n');
  if (etat === 'deconnecte') {
    process.stdout.write(JSON.stringify({ type: 'result', subtype: 'success', is_error: true, result: 'Not logged in · Please run /login' }));
    process.exit(1);
  }
  if (etat === 'lent') return void setTimeout(() => process.exit(0), 60_000);
  if (etat === 'limite') {
    process.stdout.write(JSON.stringify({ type: 'result', subtype: 'success', is_error: true, result: 'Claude usage limit reached. Your limit will reset at 5pm.' }));
    process.exit(1);
  }
  const result = system.startsWith('Test de connexion')
    ? 'OK'
    : JSON.stringify({ actions: [{ title: 'Envoyer le compte rendu aux participants', assignee: 'Alice', due: '2026-10-05', excerpt: prompt.slice(0, 40) }, { title: 'Préparer le budget révisé', assignee: null, due: null, excerpt: null }] });
  process.stdout.write(JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result, usage: { input_tokens: 12, output_tokens: 34 }, modelUsage: { [`claude-${model}-simule`]: { inputTokens: 12 } } }));
});
