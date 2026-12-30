/**
 * D-580 et D-581 — fonctions pures : réglages d'envoi par service, modèles proposés, lecture des réponses (longueur, refus).
 */
import { describe, expect, it } from 'vitest';
import { findProvider } from '../../src/core/providers/catalog';
import { defaultLimits, endpointSettings, testMaxTokens, testTimeoutSeconds } from '../../src/core/providers/endpoint-settings';
import { assistantModels, isServiceAddress, KEY_SERVICES, preferredModel } from '../../src/core/providers/key-services';
import { ANTHROPIC_MAX_TOKENS, buildChatRequest, CONTEXT_TOO_LONG, httpError, parseChatResponse, parseModelsResponse } from '../../src/core/providers/protocols';

const bodyOf = (id: string, apiVersion: string | null = null) => {
  const d = findProvider(id)!;
  const s = endpointSettings(d, { url: 'https://service.example.test/v1', model: 'm', apiVersion, sendsOutside: true });
  return JSON.parse(buildChatRequest(d.protocol!, s, 'cle', { system: '', messages: [{ role: 'user', content: 'Bonjour' }], maxTokens: 500 }).body!) as Record<string, unknown>;
};

describe('limite de longueur', () => {
  it('OpenAI et Azure récent : `max_completion_tokens` ; autres services compatibles : `max_tokens`', () => {
    expect(bodyOf('openai')).toMatchObject({ max_completion_tokens: 500 });
    expect(bodyOf('openai')).not.toHaveProperty('max_tokens');
    expect(bodyOf('mistral')).toMatchObject({ max_tokens: 500 });
    expect(bodyOf('mistral')).not.toHaveProperty('max_completion_tokens');
    expect(bodyOf('azure', '2024-06-01')).toHaveProperty('max_tokens');
    expect(bodyOf('azure', '2025-01-01-preview')).toHaveProperty('max_completion_tokens');
    expect(bodyOf('azure', 'preview')).toHaveProperty('max_completion_tokens');
  });
  it('un service en ligne laisse la place à la réflexion, une IA du poste reste modeste', () => {
    expect(defaultLimits(findProvider('openai')!).maxTokens).toBeGreaterThan(defaultLimits(findProvider('mistral')!).maxTokens);
    expect(defaultLimits(findProvider('ollama')!)).toEqual({ maxTokens: 2048, timeoutSeconds: 300 });
  });
  it('D-1266 : le test laisse réfléchir une IA de ce poste, et attend qu’elle charge son modèle', () => {
    expect(testMaxTokens(undefined)).toBe(1024);
    expect(testMaxTokens(64)).toBe(1024);
    expect(testMaxTokens(8000)).toBe(8000);
    const ollama = findProvider('ollama')!;
    expect(testTimeoutSeconds(ollama, true, undefined)).toBe(300);
    expect(testTimeoutSeconds(ollama, true, 45)).toBe(45);
    expect(testTimeoutSeconds(findProvider('generic')!, false, 600)).toBe(30);
    expect(testTimeoutSeconds(findProvider('mistral')!, false, undefined)).toBe(30);
    expect(testTimeoutSeconds(findProvider('claude-code')!, false, undefined)).toBe(120);
  });
  it('D-1266 : un texte trop long pour le modèle est dit en français, avec ce qu’il faut faire', () => {
    for (const error of [
      { message: 'request (8045 tokens) exceeds the available context size (4096 tokens), try increasing it' },
      { message: 'request (8045 tokens) exceeds it', type: 'exceed_context_size_error' },
      { message: 'This model’s maximum context length is 4096 tokens.', code: 'context_length_exceeded' },
    ]) {
      const e = httpError(400, JSON.stringify({ error }));
      expect(e.kind).toBe('too_large');
      expect(e.kept.startsWith(CONTEXT_TOO_LONG)).toBe(true);
      expect(e.kept).not.toContain('tokens');
    }
    expect(httpError(400, JSON.stringify({ error: { message: 'champ inconnu' } })).kind).toBe('bad_request');
  });
});

describe('modèles proposés', () => {
  it('chaque service par clé existe au catalogue', () => {
    for (const s of KEY_SERVICES) expect(findProvider(s.id)?.capability).toBe('assistant');
  });
  it('écarte le son et l’image, garde tout si rien n’est reconnu', () => {
    expect(assistantModels('openai', ['gpt-6', 'gpt-image-2', 'whisper-1', 'text-embedding-3', 'gpt-6-audio'])).toEqual(['gpt-6']);
    expect(assistantModels('openai', ['modele-a'])).toEqual(['modele-a']);
    expect(assistantModels('openai', ['gpt-3.5-turbo', 'gpt-4', 'gpt-4-turbo', 'gpt-4.1'])).toEqual(['gpt-4.1']);
  });
  it('IA du poste : « instruct » est gardé, un modèle qui ne répond pas n’est jamais proposé', () => {
    expect(assistantModels('ollama', ['gemma-3-4b', 'qwen2.5-7b-instruct', 'text-embedding-nomic'])).toEqual(['gemma-3-4b', 'qwen2.5-7b-instruct']);
    expect(preferredModel('ollama', ['all-minilm-embed'])).toBeNull();
  });
  it('adresse du service reconnue par son origine seulement', () => {
    expect(isServiceAddress('openai', 'https://api.openai.com/v1/')).toBe(true);
    expect(isServiceAddress('openai', 'https://api.openai.com.exemple.test/v1')).toBe(false);
    expect(isServiceAddress('openai', null)).toBe(false);
  });
  it('propose le plus récent de la famille équilibrée', () => {
    expect(preferredModel('openai', ['gpt-6-luna', 'gpt-6.2-sol', 'gpt-6.3-astra', 'gpt-5.9-sol'])).toBe('gpt-6.2-sol');
    expect(preferredModel('gemini', ['gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-4-argon'])).toBe('gemini-3.8-flash');
    expect(preferredModel('mistral', ['mistral-small-latest', 'mistral-large-latest', 'voxtral-mini'])).toBe('mistral-large-latest');
    expect(preferredModel('anthropic', ['claude-opus-5-20260101', 'claude-opus-5-6'])).toBe('claude-opus-5-6');
  });
});

describe('réponses', () => {
  const read = (p: Parameters<typeof parseChatResponse>[0], b: unknown) => parseChatResponse(p, 200, JSON.stringify(b), 'm');
  it('Mistral : le texte est lu, la réflexion est ignorée', () => {
    expect(read('openai', { choices: [{ message: { content: [{ type: 'thinking', thinking: [{ type: 'text', text: 'hmm' }] }, { type: 'text', text: 'Bonjour' }] } }] }).text).toBe('Bonjour');
  });
  it('Gemini : la réflexion est ignorée, la limite est dite', () => {
    expect(read('gemini', { candidates: [{ content: { parts: [{ text: 'hmm', thought: true }, { text: 'Bonjour' }] } }] }).text).toBe('Bonjour');
    expect(() => read('gemini', { candidates: [{ content: { parts: [] }, finishReason: 'MAX_TOKENS' }] })).toThrow(ANTHROPIC_MAX_TOKENS);
  });
  it('OpenAI : limite atteinte avant tout texte', () => {
    expect(() => read('openai', { choices: [{ message: { content: '' }, finish_reason: 'length' }] })).toThrow(ANTHROPIC_MAX_TOKENS);
  });
  it('liste d’un compte ChatGPT : `models[].slug`, modèles masqués écartés', () => {
    const list = parseModelsResponse('openai-responses', 200, JSON.stringify({ models: [{ slug: 'a', display_name: 'A', visibility: 'list' }, { slug: 'b', visibility: 'hide' }] }));
    expect(list.map((m) => m.id)).toEqual(['a']);
  });
});
