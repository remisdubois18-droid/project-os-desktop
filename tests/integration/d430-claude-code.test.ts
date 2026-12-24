/**
 * D-430 — compte Claude par Claude Code installé sur le poste, par l'API réelle du backend, contre un **faux Claude Code**
 * (`tests/fixtures/d430/faux-claude.mjs`, désigné par `POS_CLAUDE_CODE_PROGRAM`, honoré hors application installée
 * seulement). Aucun compte réel, aucun réseau ; la compatibilité avec le vrai Claude Code n'est PAS vérifiée ici.
 *
 * Vérifie : contrôle de connexion (`auth status`) ; modèles proposés (alias) ; demande lancée sans aucun outil, ni MCP,
 * ni commande « / », sans session gardée, dans un dossier temporaire vide hors de l'espace, texte par l'entrée standard
 * et consigne par fichier, exactement ce que montre l'aperçu ; propositions créées ; Claude Code déconnecté, limite de
 * l'abonnement et programme absent dits en mots fixes ; programme jamais cherché ailleurs que dans le profil.
 */
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { claudeCodeCandidate, runClaudeCode } from '../../src/backend/modules/providers/claude-code-runner';
import { testEnv, type TestEnv } from '../helpers/backend';

const FAKE = resolve(__dirname, '../fixtures/d430/faux-claude.mjs');
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let wsDir: string;
let journal: string;

/** Lanceur du faux programme (script shell, ou `.cmd` sous Windows) dans un dossier temporaire. */
function launcher(): string {
  const dir = mkdtempSync(join(tmpdir(), 'pos-faux-claude-'));
  if (process.platform === 'win32') {
    const p = join(dir, 'claude.cmd');
    writeFileSync(p, `@"${process.execPath}" "${FAKE}" %*\r\n`);
    return p;
  }
  const p = join(dir, 'claude');
  writeFileSync(p, `#!/bin/sh\nexec "${process.execPath}" "${FAKE}" "$@"\n`);
  chmodSync(p, 0o755);
  return p;
}

const saved = { program: process.env.POS_CLAUDE_CODE_PROGRAM, journal: process.env.FAUX_CLAUDE_JOURNAL, etat: process.env.FAUX_CLAUDE_ETAT };
beforeEach(async () => {
  env = testEnv();
  journal = join(env.root, 'journal.jsonl');
  process.env.POS_CLAUDE_CODE_PROGRAM = launcher();
  process.env.FAUX_CLAUDE_JOURNAL = journal;
  process.env.FAUX_CLAUDE_ETAT = 'connecte';
  app = env.makeApp({ secrets: new MemorySecretStore() });
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => {
  for (const [k, v] of [['POS_CLAUDE_CODE_PROGRAM', saved.program], ['FAUX_CLAUDE_JOURNAL', saved.journal], ['FAUX_CLAUDE_ETAT', saved.etat]] as const) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  env.cleanup();
});

const received = () =>
  existsSync(journal)
    ? readFileSync(journal, 'utf8')
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l) as { args: string[]; cwd: string; prompt: string; system: string; safe: string | null })
    : [];

describe('compte Claude par Claude Code du poste (D-430)', () => {
  it('vérification, accord, demande sans outil, propositions', async () => {
    const r = await app.call('providers.connectClaudeCode', {});
    expect(r.test.ok, r.test.error ?? '').toBe(true);
    expect(r.test.steps.map((s) => s.label)).toEqual(['Claude Code', 'Adresse', 'Requête de test']);
    expect(r.test.steps[0]!.detail).toContain('connecté avec votre compte Claude (abonnement)');
    expect(r.models).toEqual(['sonnet', 'opus', 'haiku']);
    let c = r.config;
    expect(c.model).toBe('sonnet');
    expect(c.hasKey).toBe(false);
    expect(c.sendsOutside).toBe(true);
    expect(c.activationBlockers).toEqual([]);
    c = await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });

    const input = { configId: c.id, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: 'Réunion du lundi : Alice envoie le compte rendu.' };
    const preview = await app.call('providers.preview', input);
    expect(preview.config.destination).toContain('api.anthropic.com');
    const shown = JSON.parse(preview.request.body) as { model: string; system: string; messages: { content: string }[] };
    const out = await app.call('providers.run', { ...input, fingerprint: preview.fingerprint });
    expect(out.run.outcome, out.run.error ?? '').toBe('proposed');
    expect(out.proposals).toHaveLength(2);

    const last = received().at(-1)!;
    // Aucun outil, aucun MCP, aucune commande, aucune session gardée, un seul tour.
    const a = last.args;
    expect(a.slice(0, 3)).toEqual(['-p', '--output-format', 'json']);
    expect(a[a.indexOf('--tools') + 1]).toBe('');
    expect(a[a.indexOf('--disallowedTools') + 1]).toBe('mcp__*');
    for (const f of ['--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence']) expect(a).toContain(f);
    expect(a[a.indexOf('--max-turns') + 1]).toBe('1');
    expect(a[a.indexOf('--model') + 1]).toBe('sonnet');
    // Ce qui est parti est exactement ce que montrait l'aperçu ; dossier temporaire hors de l'espace, effacé ensuite.
    expect(last.system).toBe(shown.system);
    expect(last.prompt).toBe(shown.messages[0]!.content);
    expect(last.cwd.startsWith(wsDir)).toBe(false);
    // Réglages, extensions et consignes personnels de Claude Code écartés (D-583).
    expect(last.safe).toBe('1');
    expect(existsSync(last.cwd)).toBe(false);
  });

  it('adresse fixée et envoi toujours compté hors du poste ; nom de modèle borné avant le lancement', async () => {
    // Une adresse sur ce poste ne ferait plus croire à un envoi local (masquage des noms sauté) : refusée.
    await expect(app.call('providers.create', { providerId: 'claude-code', label: 'Ici', baseUrl: 'http://127.0.0.1:1' })).rejects.toThrow('est fixée');
    const r = await app.call('providers.connectClaudeCode', {});
    const c = r.config;
    await expect(app.call('providers.update', { id: c.id, rev: c.rev, baseUrl: 'http://127.0.0.1:1' })).rejects.toThrow('est fixée');
    expect(c.sendsOutside).toBe(true);
    // Modèle hors des noms simples (réglage modifié ou espace venu d'ailleurs) : refusé avant que le programme ne soit lancé.
    const runs = received().length;
    const body = JSON.stringify({ model: 'sonnet --dangerously-skip-permissions', system: '', messages: [{ role: 'user', content: 'Bonjour' }] });
    await expect(runClaudeCode(body, 10_000)).rejects.toThrow('Nom de modèle refusé');
    expect(received().length).toBe(runs);
  });

  it('demande arrêtée par la personne : le programme est arrêté tout de suite (D-582)', async () => {
    process.env.FAUX_CLAUDE_ETAT = 'lent';
    const stop = new AbortController();
    const body = JSON.stringify({ model: 'sonnet', system: '', messages: [{ role: 'user', content: 'Bonjour' }] });
    const started = Date.now();
    const pending = runClaudeCode(body, 30_000, stop.signal);
    const refused = expect(pending).rejects.toMatchObject({ kind: 'cancelled' });
    while (received().length === 0) await new Promise((r) => setTimeout(r, 20));
    stop.abort();
    await refused;
    expect(Date.now() - started).toBeLessThan(15_000);
    expect(existsSync(received()[0]!.cwd)).toBe(false);
  });

  it('Claude Code déconnecté, limite atteinte, programme absent : mots fixes, rien de créé', async () => {
    process.env.FAUX_CLAUDE_ETAT = 'deconnecte';
    let r = await app.call('providers.connectClaudeCode', { model: 'opus' });
    expect(r.test.ok).toBe(false);
    expect(r.test.error).toContain('Connectez Claude Code à votre compte Claude');

    process.env.FAUX_CLAUDE_ETAT = 'connecte';
    r = await app.call('providers.connectClaudeCode', {});
    expect(r.config.model).toBe('opus');
    expect(r.test.ok).toBe(true);
    let c = await app.call('providers.enable', { id: r.config.id, rev: r.config.rev, consent: true });
    process.env.FAUX_CLAUDE_ETAT = 'limite';
    const input = { configId: c.id, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: 'Réunion : Bob prépare le budget.' };
    const p = await app.call('providers.preview', input);
    const out = await app.call('providers.run', { ...input, fingerprint: p.fingerprint });
    expect(out.run.outcome).toBe('failed');
    expect(out.run.errorKind).toBe('rate_limit');
    // Montré sur le moment avec le texte de Claude Code ; gardé : le message fixe seul.
    expect(out.run.error).toContain('Limite d’usage de votre abonnement Claude');
    const kept = (await app.call('providers.runs', { configId: c.id })).find((x) => x.id === out.run.id)!;
    expect(kept.error).toContain('Limite d’usage de votre abonnement Claude');
    expect(kept.error).not.toContain('5pm');

    process.env.POS_CLAUDE_CODE_PROGRAM = join(env.root, 'absent', 'claude');
    c = await app.call('providers.get', { id: c.id });
    const t = await app.call('providers.test', { id: c.id });
    expect(t.ok).toBe(false);
    expect(t.error).toContain('Claude Code n’est pas installé sur ce poste');
  });

  it('programme cherché seulement dans le profil ; variable d’essai ignorée par l’application installée', () => {
    expect(claudeCodeCandidate('win32', { USERPROFILE: 'C:\\Users\\camille', PATH: 'C:\\autre' }, true)).toBe('C:\\Users\\camille\\.local\\bin\\claude.exe');
    expect(claudeCodeCandidate('linux', { HOME: '/home/camille', PATH: '/autre' }, true)).toBe('/home/camille/.local/bin/claude');
    expect(claudeCodeCandidate('linux', { HOME: '/home/camille', POS_CLAUDE_CODE_PROGRAM: '/tmp/x' }, true)).toBe('/home/camille/.local/bin/claude');
    expect(claudeCodeCandidate('linux', { HOME: '/home/camille', POS_CLAUDE_CODE_PROGRAM: '/tmp/x' }, false)).toBe('/tmp/x');
    expect(claudeCodeCandidate('linux', {}, true)).toBeNull();
  });
});
