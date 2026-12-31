/** D-1395 : réponse reçue au fur et à mesure. Lecture du flux, texte montré pendant l'attente, corps demandé à une IA du poste. */
import { describe, expect, it } from 'vitest';
import { AssistantError, buildChatRequest, CONTEXT_TOO_LONG, endpointSettings, findProvider, PartialReply, parseChatResponse, partialAnswer, type EndpointSettings } from '../../src/core/providers';

const bytes = (s: string) => new TextEncoder().encode(s);
const chunk = (delta: object, finish_reason: string | null = null) => `data: ${JSON.stringify({ model: 'qwen', choices: [{ index: 0, delta, finish_reason }] })}\n\n`;
const usage = `data: ${JSON.stringify({ model: 'qwen', choices: [], usage: { prompt_tokens: 7, completion_tokens: 3 } })}\n\n`;
const read = (body: string) => parseChatResponse('openai', 200, body, 'demandé');
const refused = (body: string): AssistantError => {
  try {
    read(body);
  } catch (e) {
    return e as AssistantError;
  }
  throw new Error('aucun refus');
};

describe('réponse entière lue dans le flux', () => {
  it('les morceaux se recollent ; modèle, décompte et fin sont lus, « [DONE] » et les commentaires ignorés', () => {
    const body = `: ping\n\n${chunk({ role: 'assistant', content: '' })}${chunk({ content: 'Trois ' })}${chunk({ content: 'éléments.' })}${chunk({}, 'stop')}${usage}data: [DONE]\n\n`;
    expect(read(body)).toEqual({ text: 'Trois éléments.', model: 'qwen', usage: { inputTokens: 7, outputTokens: 3 } });
  });
  it('lignes finies par un retour chariot, contenu en blocs, réflexion laissée de côté', () => {
    const body = (chunk({ reasoning_content: 'je compte…' }) + chunk({ content: [{ type: 'thinking', thinking: 'non' }, { type: 'text', text: 'Oui.' }] }) + chunk({}, 'stop')).replaceAll('\n', '\r\n');
    expect(read(body).text).toBe('Oui.');
  });
  it('un serveur qui répond d’un bloc est lu comme avant', () => {
    expect(read(JSON.stringify({ choices: [{ message: { content: 'Oui.' }, finish_reason: 'stop' }] }))).toMatchObject({ text: 'Oui.', model: 'demandé' });
  });
  it('coupée par la limite de longueur : dite coupée ; sans texte : la limite est dite', () => {
    expect(read(chunk({ content: 'Trois' }) + chunk({}, 'length')).truncated).toBe(true);
    expect(refused(chunk({ content: '' }, 'length')).kind).toBe('too_large');
  });
  it('aucun texte : la cause est dite, comme pour une réponse d’un bloc', () => {
    expect(refused(chunk({ role: 'assistant', content: '' }) + chunk({}, 'stop')).message).toContain('sans texte');
  });
  it('flux arrêté avant la fin : rien n’est rendu, même si du texte est arrivé', () => {
    const e = refused(chunk({ content: 'Trois éléments.' }));
    expect(e.kind).toBe('invalid_response');
    expect(e.message).toContain('incomplète');
  });
  it('erreur dite au milieu : montrée une fois, jamais gardée ; un texte trop long garde son conseil', () => {
    const e = refused(chunk({ content: 'Trois' }) + `event: error\ndata: ${JSON.stringify({ error: { message: 'mémoire pleine TEXTE-SERVEUR' } })}\n\n`);
    expect(e.message).toContain('TEXTE-SERVEUR');
    expect(e.kept).not.toContain('TEXTE-SERVEUR');
    expect(e.kept).toContain('n’a pas terminé la réponse');
    expect(refused(`data: ${JSON.stringify({ error: { message: 'request exceeds the available context size' } })}\n\n`).message).toContain(CONTEXT_TOO_LONG);
  });
  it('refus du modèle écrit morceau par morceau : dit comme un refus', () => {
    expect(refused(chunk({ refusal: 'Je ne ' }) + chunk({ refusal: 'peux pas.' }) + chunk({}, 'stop')).message).toContain('refusé');
  });
});

describe('texte suivi pendant la réception', () => {
  it('morceaux coupés au milieu d’une ligne et d’une lettre accentuée : le même texte à la fin', () => {
    const flow = chunk({ content: 'Échéance dépassée' }) + chunk({ content: ' : août 😀' }) + chunk({}, 'stop');
    for (const [whole, size] of [flow, flow.replaceAll('\n', '\r\n')].flatMap((f) => [1, 2, 3, 7, 64, 9999].map((n) => [bytes(f), n] as const))) {
      const reply = new PartialReply();
      for (let i = 0; i < whole.length; i += size) reply.push(whole.slice(i, i + size));
      expect(reply.text).toBe('Échéance dépassée : août 😀');
    }
  });
  it('compte ChatGPT : les morceaux de texte de l’API Responses', () => {
    const reply = new PartialReply();
    reply.push(bytes(`event: response.output_text.delta\ndata: ${JSON.stringify({ type: 'response.output_text.delta', delta: 'Bon' })}\n\ndata: ${JSON.stringify({ type: 'response.output_text.delta', delta: 'jour' })}\n\n`));
    expect(reply.text).toBe('Bonjour');
  });
  it('un refus d’accès ou une réponse d’un bloc ne montre rien', () => {
    const reply = new PartialReply();
    reply.push(bytes(JSON.stringify({ error: { message: 'non' } }, null, 1)));
    expect(reply.text).toBe('');
  });
});

describe('ce qui se lit déjà d’une réponse en cours', () => {
  const full = JSON.stringify({ answer: 'Trois « actions » :\n- [A-1] "Relancer" \\ fin 😀', sources: ['A-1'] });
  it('à chaque longueur reçue : jamais de signe de mise en forme, et toujours un début de la réponse', () => {
    const expected = 'Trois « actions » :\n- [A-1] "Relancer" \\ fin 😀';
    for (let n = 0; n <= full.length; n++) expect(expected.startsWith(partialAnswer(full.slice(0, n)))).toBe(true);
    expect(partialAnswer(full)).toBe(expected);
  });
  it('lettres écrites par leur code, coupées en route', () => {
    const coded = '{"answer": "\\u00c9t\\u00e9 \\ud83d\\ude00 fin"}';
    for (let n = 0; n <= coded.length; n++) expect('Été 😀 fin'.startsWith(partialAnswer(coded.slice(0, n)))).toBe(true);
    expect(partialAnswer(coded)).toBe('Été 😀 fin');
  });
  it.each([
    ['bloc de code', '```json\n{"answer": "Oui', 'Oui'],
    ['texte hors du format : lu à la fin seulement', 'Voici ma réponse', ''],
    ['texte, puis le format : rien ne le distingue d’une réflexion (D-1489)', 'Voici : {"answer": "Oui', ''],
    ['guillemets mal écrits', '{"answer": "Le lot "A", et le "B", sont en retard", "sources": ["A-1"]}', 'Le lot "A", et le "B", sont en retard'],
    ['format commencé, rien à lire', '{"sources": ["A-1"], "ans', ''],
    ['réflexion en cours', '<think>je compte les actions', ''],
    ['réflexion dont le début n’est pas balisé', 'Je compte les actions, puis', ''],
    ['réflexion finie, sans balise de début', 'Je compte.</think>{"answer": "Oui', 'Oui'],
    ['réflexion finie, avec un brouillon de réponse', 'Donc {"answer": "Non"} ?</think>{"answer": "Oui', 'Oui'],
    ['réflexion finie', '<think>je compte</think>{"answer": "Oui', 'Oui'],
  ])('%s', (_, raw, shown) => expect(partialAnswer(raw)).toBe(shown));
});

describe('demande au fur et à mesure', () => {
  const bodyFor = (id: string, sendsOutside: boolean) => {
    const d = findProvider(id)!;
    const spec = buildChatRequest(d.protocol!, endpointSettings(d, { url: 'http://127.0.0.1:1/v1', model: 'm', apiVersion: '2025-01-01', sendsOutside }), 'k', { system: 's', messages: [{ role: 'user', content: 'q' }], maxTokens: 5 });
    return { body: JSON.parse(spec.body!) as { stream?: boolean; stream_options?: object }, accept: spec.headers.accept };
  };
  it('une IA de ce poste, à toute adresse, et toute adresse de ce poste', () => {
    for (const [id, outside] of [['ollama', false], ['ollama', true], ['lmstudio', false], ['generic', false]] as const) {
      const { body, accept } = bodyFor(id, outside);
      expect(body, id).toMatchObject({ stream: true, stream_options: { include_usage: true } });
      expect(accept).toBe('text/event-stream, application/json');
    }
  });
  it('un service en ligne : corps inchangé', () => {
    for (const id of ['openai', 'mistral', 'azure', 'anthropic', 'gemini', 'generic']) {
      const { body, accept } = bodyFor(id, true);
      expect(Object.keys(body), id).not.toContain('stream');
      expect(accept).toBe('application/json');
    }
  });
  it('réglage absent : corps inchangé', () => {
    const settings: EndpointSettings = { baseUrl: 'http://x/v1', model: 'm' };
    expect(buildChatRequest('openai', settings, null, { system: 's', messages: [], maxTokens: 5 }).body).not.toContain('stream');
  });
});
