/**
 * Chantier M — fournisseurs (UC-40, UC-41), fonctions pures : états et activabilité (« conçu » jamais activable),
 * catalogue (aucun modèle figé, état justifié par un test), points d'accès, adaptateurs par protocole (requêtes,
 * réponses, erreurs, limites), assistant « Réunion — actions » (propositions tirées de la réponse), fusion des modèles.
 */
import { describe, expect, it } from 'vitest';
import {
  ASSISTANT_PROTOCOLS,
  AssistantError,
  PROVIDER_CATALOG,
  buildChatRequest,
  buildModelsRequest,
  checkEndpoint,
  computesOnStation,
  destinationLabel,
  extractJsonObject,
  httpError,
  isActivatable,
  isLoopbackHost,
  isOnlineModel,
  modelOptionLabel,
  meetingActionsRequest,
  notActivatableReason,
  parseChatResponse,
  parseMeetingActions,
  parseModelsResponse,
  redactHeaders,
} from '../../src/core/providers';
import { mergeModels } from '../../src/backend/modules/providers/service-support';
import type { ObjectTypeDef } from '../../src/core/contracts/method';

const settings = { baseUrl: 'https://api.exemple/v1/', model: 'modele-x', apiVersion: '2099-01-01' };
const req = { system: 'Consignes', messages: [{ role: 'user' as const, content: 'Bonjour' }], maxTokens: 100 };

describe('états des fournisseurs', () => {
  it('seul un état testé permet l’activation ; « conçu » donne une raison lisible', () => {
    expect(isActivatable('designed')).toBe(false);
    expect(isActivatable('simulated')).toBe(true);
    expect(isActivatable('verified')).toBe(true);
    expect(notActivatableReason('Transcription', 'designed')).toMatch(/conçu.*ne peut pas être activé/);
    expect(notActivatableReason('OpenAI', 'simulated')).toBeNull();
  });

  it('catalogue : liste R-27 présente, aucun modèle figé, tout état testé cite son test, aucun « vérifié » sans recette', () => {
    const ids = PROVIDER_CATALOG.map((p) => p.id);
    for (const id of ['openai', 'anthropic', 'gemini', 'mistral', 'azure', 'xai', 'deepseek', 'ollama', 'lmstudio', 'generic']) expect(ids).toContain(id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of PROVIDER_CATALOG) {
      expect(p).not.toHaveProperty('model');
      expect(p).not.toHaveProperty('defaultModel');
      if (p.status !== 'designed') expect(p.evidence).toMatch(/^tests\/integration\/(providers-simulated|recordings|local-transcription|d430-compte-chatgpt|d430-claude-code)\.test\.ts$/);
      expect(p.status).not.toBe('verified');
      if (p.capability === 'assistant') expect(ASSISTANT_PROTOCOLS).toContain(p.protocol);
      else expect(p.status === 'designed' || p.transcriptionProtocol === 'openai-audio' || p.transcriptionProtocol === 'local-sherpa').toBe(true);
    }
    // Mission 2 (R-34, CH-T) : moteur local sherpa-onnx embarqué, activable après auto-test ; état « testé (tests
    // automatisés du dépôt) » — la qualité en français reste à constater en recette ; moteur externe testé sur serveur simulé.
    const local = PROVIDER_CATALOG.find((p) => p.id === 'transcription-local')!;
    expect(isActivatable(local.status)).toBe(true);
    expect(local.compatibility).toMatch(/Moteur de transcription inclus/);
    expect(local.compatibility).toMatch(/aucune donnée ne quitte le poste/);
    expect(local.compatibility).toMatch(/non faite/);
    expect(local.label).toBe('Transcription sur ce poste (moteur inclus)');
    expect(PROVIDER_CATALOG.find((p) => p.id === 'transcription-external')).toMatchObject({ status: 'simulated', evidence: 'tests/integration/recordings.test.ts' });
  });
});

describe('points d’accès', () => {
  it('https accepté, http local accepté, http distant refusé sans accord explicite', () => {
    expect(checkEndpoint('https://api.exemple/v1/')).toMatchObject({ ok: true, url: 'https://api.exemple/v1', loopback: false, insecure: false });
    expect(checkEndpoint('http://localhost:11434/v1')).toMatchObject({ ok: true, loopback: true, insecure: true });
    expect(checkEndpoint('http://127.0.0.1:1234/v1').loopback).toBe(true);
    const lan = checkEndpoint('http://192.168.1.20:11434/v1');
    expect(lan.ok).toBe(false);
    expect(lan.problems.join(' ')).toMatch(/non chiffrée/);
    expect(checkEndpoint('http://192.168.1.20:11434/v1', true).ok).toBe(true);
  });

  it('« ce poste » seulement pour les littéraux localhost, 127.x.x.x et [::1] ; un nom *.localhost est hors du poste (M2R1-K-2)', () => {
    expect(isLoopbackHost('localhost')).toBe(true);
    expect(isLoopbackHost('127.8.9.10')).toBe(true);
    expect(isLoopbackHost('[::1]')).toBe(true);
    expect(isLoopbackHost('modeles.localhost')).toBe(false);
    expect(isLoopbackHost('localhost.exemple')).toBe(false);
    const named = checkEndpoint('http://modeles.localhost:11434/v1');
    expect(named).toMatchObject({ ok: false, loopback: false, insecure: true });
    expect(named.problems.join(' ')).toMatch(/non chiffrée/);
    expect(destinationLabel(checkEndpoint('https://modeles.localhost/v1'))).toBe('hors du poste : modeles.localhost');
  });

  it('RES-02 : un modèle en ligne (nom contenant « cloud ») derrière une adresse de ce poste est hors du poste', () => {
    for (const m of ['gpt-oss:120b-cloud', 'gemma4:cloud', 'Qwen3-Coder:480B-CLOUD', 'deepseek-v3.1:671b-cloud', 'cloud/modele']) expect(isOnlineModel(m), m).toBe(true);
    for (const m of ['llama3.2', 'gpt-oss:20b', 'mistral:7b', '', null, undefined]) expect(isOnlineModel(m), String(m)).toBe(false);
    const local = checkEndpoint('http://localhost:11434/v1');
    expect(computesOnStation(local, 'llama3.2')).toBe(true);
    expect(computesOnStation(local, 'gpt-oss:120b-cloud')).toBe(false);
    expect(computesOnStation(local, 'gemma4:cloud')).toBe(false);
    expect(computesOnStation(checkEndpoint('https://api.exemple/v1'), 'llama3.2')).toBe(false);
    expect(destinationLabel(local, 'llama3.2')).toBe('ce poste (localhost:11434)');
    expect(destinationLabel(local)).toBe('ce poste (localhost:11434)');
    expect(destinationLabel(local, 'gemma4:cloud')).toBe('hors du poste : modèle en ligne, transmis par le programme de ce poste (localhost:11434)');
    expect(destinationLabel(checkEndpoint('https://api.exemple/v1'), 'x-cloud')).toBe('hors du poste : api.exemple');
    expect(modelOptionLabel('gemma4:cloud', 'gemma4:cloud')).toBe('gemma4:cloud — en ligne, les données quittent le poste');
    expect(modelOptionLabel('Llama 3.2', 'llama3.2')).toBe('Llama 3.2');
  });

  it('RES-02 : le catalogue ne promet plus « rien ne sort » pour une simple adresse locale', () => {
    const texts = PROVIDER_CATALOG.map((p) => p.compatibility).join('\n');
    expect(texts).not.toContain('tant que l’adresse reste locale');
    expect(PROVIDER_CATALOG.find((p) => p.id === 'ollama')!.compatibility).toContain('si le modèle tourne sur ce poste ; certains modèles d’Ollama passent par Internet');
    expect(PROVIDER_CATALOG.find((p) => p.id === 'generic')!.compatibility).toContain('fait lui-même le calcul');
  });

  it('adresse illisible, autre protocole, identifiant ou paramètre dans l’adresse : refusés', () => {
    expect(checkEndpoint('pas une adresse').ok).toBe(false);
    expect(checkEndpoint('ftp://serveur/').ok).toBe(false);
    expect(checkEndpoint('https://moi:secret@api.exemple/').problems.join(' ')).toMatch(/identifiant/);
    expect(checkEndpoint('https://api.exemple/?key=1').ok).toBe(false);
  });
});

describe('adaptateurs par protocole', () => {
  it('compatible OpenAI : chemin, jeton porteur, modèle et consignes dans le corps', () => {
    const r = buildChatRequest('openai', settings, 'sk-test', req);
    expect(r.url).toBe('https://api.exemple/v1/chat/completions');
    expect(r.headers.authorization).toBe('Bearer sk-test');
    expect(JSON.parse(r.body!)).toEqual({ model: 'modele-x', messages: [{ role: 'system', content: 'Consignes' }, { role: 'user', content: 'Bonjour' }], max_tokens: 100 });
    expect(buildModelsRequest('openai', settings, null)).toMatchObject({ method: 'GET', url: 'https://api.exemple/v1/models' });
    expect(buildChatRequest('openai', settings, null, req).headers.authorization).toBeUndefined();
  });

  it('Anthropic : /v1/messages, x-api-key, version du protocole, max_tokens obligatoire', () => {
    const r = buildChatRequest('anthropic', { ...settings, baseUrl: 'https://api.anthropic.exemple' }, 'k', req);
    expect(r.url).toBe('https://api.anthropic.exemple/v1/messages');
    expect(r.headers['x-api-key']).toBe('k');
    expect(r.headers['anthropic-version']).toBeTruthy();
    expect(JSON.parse(r.body!)).toEqual({ model: 'modele-x', max_tokens: 100, system: 'Consignes', messages: [{ role: 'user', content: 'Bonjour' }] });
  });

  it('Gemini : modèle dans le chemin, x-goog-api-key, consignes système', () => {
    const r = buildChatRequest('gemini', { ...settings, baseUrl: 'https://g.exemple' }, 'k', req);
    expect(r.url).toBe('https://g.exemple/v1beta/models/modele-x:generateContent');
    expect(r.headers['x-goog-api-key']).toBe('k');
    expect(JSON.parse(r.body!)).toMatchObject({ systemInstruction: { parts: [{ text: 'Consignes' }] }, contents: [{ role: 'user', parts: [{ text: 'Bonjour' }] }] });
  });

  it('Azure : déploiement et version d’API saisis ; sans version, refus lisible ; pas de liste de modèles', () => {
    const r = buildChatRequest('azure-openai', { ...settings, baseUrl: 'https://res.exemple' }, 'k', req);
    expect(r.url).toBe('https://res.exemple/openai/deployments/modele-x/chat/completions?api-version=2099-01-01');
    expect(r.headers['api-key']).toBe('k');
    expect(JSON.parse(r.body!)).not.toHaveProperty('model');
    expect(() => buildChatRequest('azure-openai', { ...settings, apiVersion: '' }, 'k', req)).toThrow(/version d’API/);
    expect(buildModelsRequest('azure-openai', settings, 'k')).toBeNull();
  });

  it('modèle vide refusé ; en-têtes affichables sans secret', () => {
    expect(() => buildChatRequest('openai', { ...settings, model: ' ' }, null, req)).toThrow(AssistantError);
    const r = buildChatRequest('openai', settings, 'sk-secret', req);
    expect(JSON.stringify(redactHeaders(r.headers))).not.toContain('sk-secret');
  });

  it('réponses : texte et consommation lus pour chaque protocole', () => {
    expect(parseChatResponse('openai', 200, JSON.stringify({ model: 'm', choices: [{ message: { content: 'salut' } }], usage: { prompt_tokens: 3, completion_tokens: 4 } }), 'x')).toEqual({ text: 'salut', model: 'm', usage: { inputTokens: 3, outputTokens: 4 } });
    expect(parseChatResponse('anthropic', 200, JSON.stringify({ content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }], usage: { input_tokens: 1, output_tokens: 2 } }), 'x')).toMatchObject({ text: 'ab', model: 'x' });
    expect(parseChatResponse('gemini', 200, JSON.stringify({ candidates: [{ content: { parts: [{ text: 'g' }] } }] }), 'x').text).toBe('g');
  });

  it('erreurs classées et lisibles : accès, introuvable, limite, panne, redirection, JSON invalide, sans texte', () => {
    const kind = (f: () => unknown) => {
      try {
        f();
      } catch (e) {
        return (e as AssistantError).kind;
      }
      return null;
    };
    expect(kind(() => parseChatResponse('openai', 401, '{"error":{"message":"bad key"}}', 'x'))).toBe('auth');
    expect(httpError(401, '{"error":{"message":"bad key"}}').message).toMatch(/clé.*bad key/);
    expect(kind(() => parseChatResponse('openai', 404, '', 'x'))).toBe('not_found');
    expect(kind(() => parseChatResponse('openai', 429, '', 'x'))).toBe('rate_limit');
    expect(kind(() => parseChatResponse('openai', 503, '', 'x'))).toBe('server');
    expect(kind(() => parseChatResponse('openai', 302, '', 'x'))).toBe('redirect');
    expect(kind(() => parseChatResponse('openai', 200, '{ pas json', 'x'))).toBe('invalid_response');
    expect(kind(() => parseChatResponse('openai', 200, '{"choices":[]}', 'x'))).toBe('invalid_response');
    expect(kind(() => parseChatResponse('gemini', 200, '{"candidates":[]}', 'x'))).toBe('invalid_response');
  });

  it('liste des modèles : identifiants lus, capacités déclarées par le fournisseur quand il les donne', () => {
    expect(parseModelsResponse('openai', 200, JSON.stringify({ data: [{ id: 'b' }, { id: 'a' }] })).map((m) => m.id)).toEqual(['a', 'b']);
    const g = parseModelsResponse('gemini', 200, JSON.stringify({ models: [{ name: 'models/g1', inputTokenLimit: 1000, supportedGenerationMethods: ['generateContent'] }] }));
    expect(g).toEqual([{ id: 'g1', label: null, capabilities: { text: { value: true, source: 'declared-by-provider' }, context: { value: 1000, source: 'declared-by-provider' } } }]);
    expect(() => parseModelsResponse('openai', 200, '{"autre":1}')).toThrow(/illisible/);
  });
});

const actionType: ObjectTypeDef = {
  key: 'action',
  label: 'Action',
  traits: ['action'],
  roles: { due: 'echeance', assignee: 'responsable' },
  fields: [
    { key: 'echeance', label: 'Échéance', type: 'date' },
    { key: 'responsable', label: 'Responsable', type: 'person' },
  ],
} as unknown as ObjectTypeDef;

describe('assistant « Réunion — actions »', () => {
  it('requête : consignes fixes et texte fourni seulement', () => {
    const r = meetingActionsRequest('Compte rendu court', 500);
    expect(r.messages).toEqual([{ role: 'user', content: 'Compte rendu :\n\nCompte rendu court' }]);
    expect(r.system).toMatch(/JSON/);
  });

  it('réponse JSON (bloc ``` toléré) → propositions ; échéance et responsable repris seulement s’ils sont valides', () => {
    const text = 'Voici :\n```json\n{"actions":[{"title":"Relancer le fournisseur","assignee":"Bob","due":"2026-10-01","excerpt":"relance"},{"title":"Sans date","due":"demain"},{"title":""},{"assignee":"X"}]}\n```';
    const parsed = parseMeetingActions(text, actionType)!;
    expect(parsed.actions).toEqual([
      { title: 'Relancer le fournisseur', fields: { echeance: '2026-10-01', responsable: 'Bob' }, excerpt: 'relance' },
      { title: 'Sans date', fields: {}, excerpt: null },
    ]);
    expect(parsed.warnings.join(' ')).toMatch(/« demain » non reprise/);
    expect(parsed.warnings.filter((w) => /aucun titre/.test(w))).toHaveLength(2);
  });

  it('type sans rôle d’échéance : valeur signalée, jamais inventée ; réponse inexploitable → null', () => {
    const bare = { ...actionType, roles: {}, fields: [] } as unknown as ObjectTypeDef;
    const parsed = parseMeetingActions('{"actions":[{"title":"A","due":"2026-10-01"}]}', bare)!;
    expect(parsed.actions[0]!.fields).toEqual({});
    expect(parsed.warnings[0]).toMatch(/ne déclare pas de champ d’échéance/);
    expect(parseMeetingActions('Je ne sais pas.', actionType)).toBeNull();
    expect(parseMeetingActions('{"autre":[]}', actionType)).toBeNull();
    expect(extractJsonObject('texte {"a":1} fin')).toEqual({ a: 1 });
  });

  it('au plus 50 propositions par envoi', () => {
    const many = JSON.stringify({ actions: Array.from({ length: 60 }, (_, i) => ({ title: `A${i}` })) });
    const parsed = parseMeetingActions(many, actionType)!;
    expect(parsed.actions).toHaveLength(50);
    expect(parsed.warnings).toHaveLength(10);
  });
});

describe('matrice des capacités des modèles', () => {
  it('modèles lus fusionnés ; saisie et déclaration de l’utilisateur conservées ; texte mesuré par le test', () => {
    const merged = mergeModels(
      [{ id: 'manuel', source: 'manual', capabilities: { images: { value: true, source: 'declared-by-user' } } }],
      [
        { id: 'manuel', label: null, capabilities: { images: { value: false, source: 'declared-by-provider' } } },
        { id: 'lu', label: 'Lu', capabilities: {} },
      ],
      'lu',
    );
    expect(merged).toEqual([
      { id: 'lu', label: 'Lu', source: 'listed', capabilities: { text: { value: true, source: 'measured' } } },
      { id: 'manuel', label: null, source: 'manual', capabilities: { images: { value: true, source: 'declared-by-user' } } },
    ]);
  });
});

describe('transport borné unique (CH-36) et masquage des secrets (C3)', () => {
  const stream = (chunks: Uint8Array[], delays: number[] = []) => {
    let i = 0;
    return {
      getReader: () => ({
        read: async () => {
          if (delays[i]) await new Promise((r) => setTimeout(r, delays[i]));
          return i < chunks.length ? { done: false, value: chunks[i++]! } : { done: true };
        },
        cancel: async () => undefined,
      }),
    };
  };
  const ok = (body: ReturnType<typeof stream>) => async () => ({ status: 200, headers: { get: () => null }, body });

  it('corps lu entièrement ; corps trop lent → délai ; corps trop gros → refus ; panne → réseau', async () => {
    const { boundedFetch, TransportError } = await import('../../src/core/providers');
    const req = { method: 'GET', url: 'http://x/', headers: {} };
    const r = await boundedFetch(ok(stream([new Uint8Array([1, 2]), new Uint8Array([3])])), req, { timeoutMs: 1000, maxBytes: 10 });
    expect([...r.body]).toEqual([1, 2, 3]);
    const slow = (_u: string, init: { signal: AbortSignal }) =>
      Promise.resolve({
        status: 200,
        headers: { get: () => null },
        body: {
          getReader: () => ({
            read: () => new Promise<{ done: boolean; value?: Uint8Array }>((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('abort')))),
            cancel: async () => undefined,
          }),
        },
      });
    await expect(boundedFetch(slow as never, req, { timeoutMs: 50, maxBytes: 10 })).rejects.toMatchObject({ kind: 'timeout' });
    await expect(boundedFetch(ok(stream([new Uint8Array(8), new Uint8Array(8)])), req, { timeoutMs: 1000, maxBytes: 10 })).rejects.toMatchObject({ kind: 'too_large' });
    await expect(boundedFetch(async () => Promise.reject(Object.assign(new Error('x'), { cause: { code: 'ECONNREFUSED' } })), req, { timeoutMs: 1000, maxBytes: 10 })).rejects.toBeInstanceOf(TransportError);
  });

  it('secret entier, fragments et clés tronquées retirés ; texte ordinaire conservé', async () => {
    const { scrubSecrets } = await import('../../src/core/providers');
    const key = 'sk-mauvaise-cle-TRONQUEE-9876';
    const out = scrubSecrets(`Incorrect API key provided: sk-mau****9876. Clé ${key} ; fragment TRONQUEE-9876.`, [key], { keyLike: true });
    for (const f of [key, 'sk-mau', '9876', 'TRONQUEE']) expect(out).not.toContain(f);
    expect(out).toContain('Incorrect API key provided');
    expect(scrubSecrets('Le fichier « suivi-partage-equipe-projet-2026.csv » est verrouillé.', ['motdepasse'])).toBe('Le fichier « suivi-partage-equipe-projet-2026.csv » est verrouillé.');
  });
});

describe('relance 2', () => {
  it('R1-M-3 : clé tronquée par « ... » (points ASCII) masquée', async () => {
    const { scrubSecrets } = await import('../../src/core/providers');
    const key = 'sk-proj-AbCdEfGhIjKlWxYz';
    for (const text of ['Incorrect API key provided: sk-...WxYz.', 'clé sk-proj-Ab...WxYz refusée', 'clé sk-p****WxYz refusée']) {
      const out = scrubSecrets(text, [key], { keyLike: true });
      expect(out, text).not.toMatch(/WxYz|sk-p/);
    }
    expect(scrubSecrets('Réessayez... plus tard.', [key], { keyLike: true })).toBe('Réessayez... plus tard.');
  });

  it('secret lié à l’adresse : autre origine ou autre identifiant → jamais rendu', async () => {
    const { bindSecret, readBoundSecret, rawSecret } = await import('../../src/core/providers');
    const v = bindSecret('s3cret', 'https://a.exemple', 'alice');
    expect(readBoundSecret(v, 'https://a.exemple', 'alice')).toEqual({ state: 'ok', secret: 's3cret' });
    expect(readBoundSecret(v, 'https://b.exemple', 'alice').state).toBe('other-address');
    expect(readBoundSecret(v, 'https://a.exemple', 'bob').state).toBe('other-address');
    expect(readBoundSecret('valeur ancienne', 'https://a.exemple').state).toBe('other-address');
    expect(readBoundSecret(null, 'https://a.exemple').state).toBe('absent');
    expect(rawSecret(v)).toBe('s3cret');
  });

  it('R1-M-6 : rappel du serveur — première synchronisation, serveur changé, hors du poste', async () => {
    const { serverNotice } = await import('../../src/core/connectors');
    const base = { host: 'dav.exemple', loopback: false, insecure: false, origin: 'https://dav.exemple', lastOrigin: null };
    expect(serverNotice({ ...base, first: true })).toBe('Première synchronisation : premier envoi de données hors du poste vers le serveur dav.exemple ; la confirmation y écrira le fichier.');
    expect(serverNotice({ ...base, first: false, lastOrigin: 'https://ancien.exemple' })).toBe('Serveur changé depuis la dernière synchronisation : premier envoi de données vers ce nouveau serveur, hors du poste : dav.exemple ; la confirmation y écrira le fichier.');
    expect(serverNotice({ ...base, first: false, lastOrigin: 'https://dav.exemple' })).toBeNull();
    expect(serverNotice({ ...base, first: true, insecure: true })).toMatch(/liaison non chiffrée/);
    expect(serverNotice({ ...base, first: true, loopback: true, host: '127.0.0.1:8080' })).toBe('Première synchronisation avec le serveur 127.0.0.1:8080 (sur ce poste).');
  });
});
