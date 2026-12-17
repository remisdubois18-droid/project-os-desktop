/**
 * D-430 — fonctions pures des deux nouveaux protocoles (compte ChatGPT par l'API Responses, compte Claude par Claude Code
 * du poste) et contrôle du jeton d'identité.
 */
import { generateKeyPairSync, sign } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyIdToken } from '../../src/backend/modules/providers/id-token';
import { claudeCodeArgs, claudeCodePrompt, parseClaudeCodeStatus } from '../../src/core/providers/claude-code';
import { AssistantError, buildChatRequest, buildModelsRequest, parseChatResponse, parseModelsResponse } from '../../src/core/providers';

const req = { system: 'Consigne', messages: [{ role: 'user' as const, content: 'Question' }], maxTokens: 2048 };
const sse = (events: unknown[]) => events.map((e) => `event: x\ndata: ${JSON.stringify(e)}\n\n`).join('');

describe('API Responses (compte ChatGPT)', () => {
  it('corps : consigne dans `instructions`, `store: false`, `stream: true`, jamais `max_output_tokens`', () => {
    const r = buildChatRequest('openai-responses', { baseUrl: 'https://api.openai.com/v1/', model: 'm' }, 'jeton', req);
    expect(r.url).toBe('https://api.openai.com/v1/responses');
    expect(r.headers.authorization).toBe('Bearer jeton');
    expect(r.headers.accept).toBe('text/event-stream');
    expect(JSON.parse(r.body!)).toEqual({ model: 'm', instructions: 'Consigne', input: [{ role: 'user', content: 'Question' }], store: false, stream: true });
    expect(buildModelsRequest('openai-responses', { baseUrl: 'https://api.openai.com/v1' }, 'jeton')?.url).toBe('https://api.openai.com/v1/models');
  });

  it('flux : seul `response.completed` fait foi ; erreurs et flux coupé refusés', () => {
    const done = { type: 'response.completed', response: { model: 'm-2', output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: 'Bon' }, { type: 'output_text', text: 'jour' }] }], usage: { input_tokens: 3, output_tokens: 4 } } };
    expect(parseChatResponse('openai-responses', 200, sse([{ type: 'response.output_text.delta', delta: 'Bo' }, done]), 'm')).toEqual({ text: 'Bonjour', model: 'm-2', usage: { inputTokens: 3, outputTokens: 4 } });
    expect(() => parseChatResponse('openai-responses', 200, sse([{ type: 'response.created' }]), 'm')).toThrow('flux sans fin');
    const failed = () => parseChatResponse('openai-responses', 200, sse([{ type: 'response.failed', response: { error: { code: 'subscription_sharing_usage_limit_exceeded', message: 'texte du serveur' } } }]), 'm');
    expect(failed).toThrow('limite d’usage de l’abonnement ChatGPT');
    try {
      failed();
    } catch (e) {
      expect((e as AssistantError).kept).not.toContain('texte du serveur');
    }
    const refused = () => parseChatResponse('openai-responses', 429, JSON.stringify({ error: { code: 'subscription_sharing_usage_limit_exceeded', message: 'x' } }), 'm');
    expect(refused).toThrow('limite d’usage de l’abonnement ChatGPT');
  });

  it('liste des modèles : entrées non « list » écartées', () => {
    const body = JSON.stringify({ data: [{ id: 'a', visibility: 'list' }, { id: 'b', visibility: 'hide' }, { id: 'c' }] });
    expect(parseModelsResponse('openai-responses', 200, body).map((m) => m.id)).toEqual(['a', 'c']);
  });
});

describe('Claude Code du poste', () => {
  it('arguments : aucun outil, aucun MCP, aucune commande, un tour, sans session ; texte jamais en argument', () => {
    const a = claudeCodeArgs('sonnet', '/tmp/x/consigne.txt');
    expect(a).toEqual(['-p', '--output-format', 'json', '--model', 'sonnet', '--system-prompt-file', '/tmp/x/consigne.txt', '--tools', '', '--disallowedTools', 'mcp__*', '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence', '--max-turns', '1']);
    const r = buildChatRequest('claude-code', { baseUrl: 'https://api.anthropic.com', model: 'sonnet' }, null, req);
    expect(r.url).toBe('https://api.anthropic.com/v1/messages');
    expect(r.headers).not.toHaveProperty('x-api-key');
    expect(buildModelsRequest('claude-code', { baseUrl: 'https://api.anthropic.com' }, null)).toBeNull();
  });

  it('conversation recopiée en une demande', () => {
    expect(claudeCodePrompt([{ role: 'user', content: 'Q1' }])).toBe('Q1');
    const p = claudeCodePrompt([
      { role: 'user', content: 'Q1' },
      { role: 'assistant', content: 'R1' },
      { role: 'user', content: 'Q2' },
    ]);
    expect(p).toContain('[Utilisateur]\nQ1');
    expect(p).toContain('[Assistant]\nR1');
    expect(p.endsWith('Q2')).toBe(true);
  });

  it('sortie JSON : texte, modèle employé, erreurs en mots fixes', () => {
    const ok = JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: 'Réponse', usage: { input_tokens: 1, output_tokens: 2 }, modelUsage: { 'claude-sonnet-x': {} } });
    expect(parseChatResponse('claude-code', 200, `avertissement\n${ok}`, 'sonnet')).toEqual({ text: 'Réponse', model: 'claude-sonnet-x', usage: { inputTokens: 1, outputTokens: 2 } });
    const login = () => parseChatResponse('claude-code', 200, JSON.stringify({ is_error: true, result: 'Not logged in · Please run /login' }), 'sonnet');
    expect(login).toThrow('n’est pas connecté à votre compte Claude');
    try {
      login();
    } catch (e) {
      expect((e as AssistantError).kind).toBe('auth');
      expect((e as AssistantError).kept).not.toContain('Not logged in');
    }
    expect(() => parseChatResponse('claude-code', 200, 'pas du json', 'sonnet')).toThrow('illisible');
    expect(() => parseChatResponse('claude-code', 200, JSON.stringify({ is_error: false, result: '' }), 'sonnet')).toThrow('sans texte');
  });

  it('état de connexion', () => {
    expect(parseClaudeCodeStatus(0, JSON.stringify({ loggedIn: true, authMethod: 'claude.ai' }))).toMatchObject({ connected: true, subscription: true });
    expect(parseClaudeCodeStatus(0, JSON.stringify({ authMethod: 'api_key' }))).toMatchObject({ connected: true, subscription: false });
    expect(parseClaudeCodeStatus(1, '{}')).toEqual({ connected: false });
    expect(parseClaudeCodeStatus(0, JSON.stringify({ authMethod: 'none' }))).toEqual({ connected: false });
  });
});

describe('jeton d’identité (RS256)', () => {
  const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwks = { keys: [{ ...pair.publicKey.export({ format: 'jwk' }), kid: 'k1', use: 'sig', alg: 'RS256' }] };
  const now = Date.parse('2026-12-17T12:00:00Z');
  const make = (claims: Record<string, unknown>, key = pair.privateKey, header: Record<string, unknown> = { alg: 'RS256', kid: 'k1' }) => {
    const h = Buffer.from(JSON.stringify(header)).toString('base64url');
    const b = Buffer.from(JSON.stringify(claims)).toString('base64url');
    return `${h}.${b}.${sign('sha256', Buffer.from(`${h}.${b}`), key).toString('base64url')}`;
  };
  const good = { iss: 'https://auth.openai.com', aud: 'oaiapp_1', sub: 'u1', email: 'a@b.c', nonce: 'n1', exp: now / 1000 + 600 };
  const x = { jwks, issuer: 'https://auth.openai.com', audience: 'oaiapp_1', nonce: 'n1', nowMs: now };

  it('accepte un jeton valable', () => {
    expect(verifyIdToken(make(good), x)).toEqual({ sub: 'u1', email: 'a@b.c' });
    expect(verifyIdToken(make({ ...good, aud: ['autre', 'oaiapp_1'] }), x).sub).toBe('u1');
  });

  it('refuse signature, algorithme, émetteur, destinataire, échéance, nonce', () => {
    expect(() => verifyIdToken(make(good, other.privateKey), x)).toThrow('Signature');
    expect(() => verifyIdToken(make(good, pair.privateKey, { alg: 'none', kid: 'k1' }), x)).toThrow('méthode non admise');
    expect(() => verifyIdToken(make(good, pair.privateKey, { alg: 'RS256', kid: 'k2' }), x)).toThrow('Clé de signature');
    expect(() => verifyIdToken(make({ ...good, iss: 'https://ailleurs' }), x)).toThrow('autre service');
    expect(() => verifyIdToken(make({ ...good, aud: 'autre' }), x)).toThrow('autre application');
    expect(() => verifyIdToken(make({ ...good, exp: now / 1000 - 600 }), x)).toThrow('échu');
    expect(() => verifyIdToken(make({ ...good, nonce: 'n2' }), x)).toThrow('autre connexion');
    expect(() => verifyIdToken('a.b', x)).toThrow('illisible');
  });
});
