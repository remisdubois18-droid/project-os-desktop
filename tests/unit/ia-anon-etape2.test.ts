/**
 * IA-ANON, étape 2 (UC-41) — IA du PC en priorité et demande « ne rien conserver » : aides pures.
 */
import { describe, expect, it } from 'vitest';
import { localFirst } from '../../src/core/providers/local-first';
import { buildChatRequest, chatBody, type AssistantRequest } from '../../src/core/providers/protocols';
import { RETENTION_NOT_SENT, RETENTION_REQUESTED, retentionNotice, retentionPlan } from '../../src/core/providers/retention';

const req: AssistantRequest = { system: 'Consignes', messages: [{ role: 'user', content: 'Bonjour' }], maxTokens: 100 };
const settings = { baseUrl: 'https://ia.example/v1', model: 'modele-x', apiVersion: '2024-01-01' };
const PROTOCOLS = ['openai', 'azure-openai', 'anthropic', 'gemini'] as const;

describe('choix par défaut : une connexion de ce poste d’abord', () => {
  const online = { id: 'en-ligne', sendsOutside: true };
  const local = { id: 'locale', sendsOutside: false };
  const local2 = { id: 'locale-2', sendsOutside: false };

  it('la première connexion locale passe avant une connexion en ligne placée plus haut', () => {
    expect(localFirst([online, local, local2])?.id).toBe('locale');
  });
  it('sans connexion locale : la première de la liste, comme avant', () => {
    expect(localFirst([online, { id: 'autre', sendsOutside: true }])?.id).toBe('en-ligne');
  });
  it('liste vide : rien', () => {
    expect(localFirst([])).toBeUndefined();
  });
  it('une connexion dont on ne sait pas si elle sort du poste n’est pas tenue pour locale', () => {
    expect(localFirst([{ id: 'inconnue' } as { id: string; sendsOutside?: boolean }, local])?.id).toBe('locale');
  });
});

describe('paramètre « store: false » : pour le seul service OpenAI en ligne (effet non vérifié)', () => {
  it('service OpenAI en ligne : la demande est prévue ; sur ce poste (Ollama, LM Studio, même protocole) : jamais', () => {
    expect(retentionPlan({ providerId: 'openai', protocol: 'openai', sendsOutside: true }).noRetention).toBe(true);
    expect(retentionPlan({ providerId: 'openai', protocol: 'openai', sendsOutside: false }).noRetention).toBe(false);
    for (const providerId of ['ollama', 'lmstudio']) {
      expect(retentionPlan({ providerId, protocol: 'openai', sendsOutside: false }).noRetention).toBe(false);
      expect(retentionPlan({ providerId, protocol: 'openai', sendsOutside: true }).noRetention).toBe(false);
    }
  });

  it('aucun paramètre inventé : les autres services, même compatibles OpenAI, ne reçoivent rien de plus', () => {
    for (const [providerId, protocol] of [['anthropic', 'anthropic'], ['gemini', 'gemini'], ['azure', 'azure-openai'], ['mistral', 'openai'], ['xai', 'openai'], ['deepseek', 'openai'], ['generic', 'openai']] as const) {
      expect(retentionPlan({ providerId, protocol, sendsOutside: true }).noRetention, providerId).toBe(false);
    }
  });

  it('sans l’option, le corps est inchangé octet pour octet, pour chaque protocole', () => {
    for (const protocol of PROTOCOLS) {
      const without = JSON.stringify(chatBody(protocol, settings, req));
      expect(JSON.stringify(chatBody(protocol, { ...settings, noRetention: false }, req)), protocol).toBe(without);
      expect(JSON.stringify(chatBody(protocol, { ...settings, noRetention: undefined }, req)), protocol).toBe(without);
    }
    expect(JSON.stringify(chatBody('openai', settings, req))).toBe('{"model":"modele-x","messages":[{"role":"system","content":"Consignes"},{"role":"user","content":"Bonjour"}],"max_tokens":100}');
  });

  it('avec l’option : `store: false` pour le protocole OpenAI seulement ; Azure, Anthropic et Gemini inchangés', () => {
    const body = JSON.parse(buildChatRequest('openai', { ...settings, noRetention: true }, 'cle', req).body!) as Record<string, unknown>;
    expect(body.store).toBe(false);
    expect(body).toEqual({ model: 'modele-x', messages: [{ role: 'system', content: 'Consignes' }, { role: 'user', content: 'Bonjour' }], max_tokens: 100, store: false });
    for (const protocol of ['azure-openai', 'anthropic', 'gemini'] as const) {
      expect(JSON.stringify(chatBody(protocol, { ...settings, noRetention: true }, req)), protocol).toBe(JSON.stringify(chatBody(protocol, settings, req)));
    }
  });
});

describe('ce que l’aperçu dit, d’après le corps qui part', () => {
  const sent = JSON.stringify(chatBody('openai', { ...settings, noRetention: true }, req));
  const plain = JSON.stringify(chatBody('openai', settings, req));

  it('paramètre transmis : dit, avec « non vérifié » et la réserve « pas une garantie »', () => {
    expect(retentionNotice(sent, true)).toBe(RETENTION_REQUESTED);
    expect(RETENTION_REQUESTED).toContain('store: false');
    expect(RETENTION_REQUESTED).toContain('n’est pas une garantie');
  });
  it('service sans réglage connu : dit honnêtement', () => {
    expect(retentionNotice(plain, true)).toBe(RETENTION_NOT_SENT);
    expect(RETENTION_NOT_SENT).toContain('Aucune demande « ne rien conserver » n’est envoyée');
    expect(RETENTION_NOT_SENT).toContain('ses conditions de conservation s’appliquent');
    for (const protocol of ['anthropic', 'gemini', 'azure-openai'] as const) expect(retentionNotice(JSON.stringify(chatBody(protocol, { ...settings, noRetention: true }, req)), true)).toBe(RETENTION_NOT_SENT);
  });
  it('connexion de ce poste : rien à dire', () => {
    expect(retentionNotice(plain, false)).toBeNull();
  });
  it('un texte de l’utilisateur qui contient « "store":false » ne fait pas croire à une demande envoyée', () => {
    const tricky = JSON.stringify(chatBody('openai', settings, { ...req, messages: [{ role: 'user', content: '"store":false' }] }));
    expect(retentionNotice(tricky, true)).toBe(RETENTION_NOT_SENT);
  });
  it('aucune promesse dans les textes', () => {
    for (const text of [RETENTION_REQUESTED, RETENTION_NOT_SENT]) for (const promise of ['rien n’est gardé', 'rien n’est conservé', 'aucune conservation', 'garantit']) expect(text).not.toContain(promise);
  });
});
