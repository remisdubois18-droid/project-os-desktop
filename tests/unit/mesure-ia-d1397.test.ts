/** D-1397 : aide au choix d'une IA de ce poste. Montre d'une réponse, vitesses, temps attendu, contexte lu, modèle exécuté ailleurs. */
import { describe, expect, it } from 'vitest';
import { ReplyClock } from '../../src/core/providers';
import { checkEndpoint, destinationLabel, runsElsewhere } from '../../src/core/providers/endpoint';
import { preferredModel } from '../../src/core/providers/key-services';
import { aboutDuration, adviceFor, estimateOf, loadedContext, MODEL_ADVICE, probeRequest, requestChars, speedOf, wakeRequest, type AiSpeed } from '../../src/core/providers/measure';

const bytes = (...events: unknown[]) => new TextEncoder().encode(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''));
const chunk = (delta: object) => ({ choices: [{ index: 0, delta }] });

describe('montre d’une réponse', () => {
  it('compte du premier au dernier texte, pas l’ouverture vide ; garde le décompte, jamais le texte', () => {
    const c = new ReplyClock();
    c.push(bytes(chunk({ role: 'assistant', content: '' })), 100);
    expect(c.first).toBeNull();
    c.push(bytes(chunk({ content: 'Bon' })), 900);
    c.push(bytes(chunk({ content: 'jour' }), chunk({ content: ' !' })), 1400);
    c.push(bytes({ choices: [], usage: { prompt_tokens: 50, completion_tokens: 3 } }), 1500);
    expect(c).toMatchObject({ first: 900, last: 1400, steps: 2, chars: 9, thinks: false, inputTokens: 50, outputTokens: 3 });
    expect(JSON.stringify(c)).not.toContain('jour');
  });
  it('un modèle qui réfléchit est reconnu, dans un champ à part ou dans le texte', () => {
    for (const delta of [{ reasoning: 'Voyons' }, { reasoning_content: 'Voyons' }, { content: '<think>Voyons' }]) {
      const c = new ReplyClock();
      c.push(bytes(chunk(delta)), 10);
      expect(c, JSON.stringify(delta)).toMatchObject({ first: 10, thinks: true });
    }
  });
  it('un événement coupé entre deux envois du réseau est lu une fois entier', () => {
    const c = new ReplyClock();
    const all = bytes(chunk({ content: 'Bonjour' }));
    c.push(all.slice(0, 20), 10);
    expect(c.first).toBeNull();
    c.push(all.slice(20), 30);
    expect(c.first).toBe(30);
  });
});

describe('vitesses et temps attendu', () => {
  const speed: AiSpeed = { readPerSecond: 200, writePerSecond: 10, tokensPerChar: 0.35, thinks: false };
  it('vitesses tirées de la demande chronométrée', () => {
    expect(speedOf({ chars: 4000, firstMs: 20_000, writeMs: 10_000, written: 100, inputTokens: 1200, thinks: false })).toEqual({ readPerSecond: 200, writePerSecond: 10, tokensPerChar: 0.3, thinks: false });
    // Décompte absent : la part habituelle ; durée nulle : aucune division par zéro.
    const odd = speedOf({ chars: 4000, firstMs: 0, writeMs: 0, written: 1, inputTokens: null, thinks: false });
    expect(odd.tokensPerChar).toBe(0.35);
    expect(Number.isFinite(odd.readPerSecond) && Number.isFinite(odd.writePerSecond)).toBe(true);
  });
  it('lire la demande, puis écrire la réponse ; un modèle qui réfléchit fait attendre davantage', () => {
    expect(estimateOf(speed, 10_000, null)).toEqual({ chars: 10_000, tokens: 3800, firstSeconds: 50, totalSeconds: 80, fits: null });
    expect(estimateOf({ ...speed, thinks: true }, 10_000, null)).toMatchObject({ tokens: 4800, firstSeconds: 150, totalSeconds: 180 });
  });
  it('dit si la demande tient dans le contexte, réponse comprise', () => {
    expect(estimateOf(speed, 10_000, 3800).fits).toBe(true);
    expect(estimateOf(speed, 10_000, 3799).fits).toBe(false);
  });
  it('durées dites sans fausse précision', () => {
    expect([4, 10, 41, 90, 91, 179, 600].map(aboutDuration)).toEqual(['moins de 10 secondes', 'environ 10 secondes', 'environ 45 secondes', 'environ 90 secondes', 'environ 2 minutes', 'environ 3 minutes', 'environ 10 minutes']);
  });
  it('les demandes d’essai sont inventées, tiennent dans un petit contexte, et changent à chaque fois', () => {
    const p = probeRequest('aa11');
    expect(requestChars(p)).toBeGreaterThan(4000);
    expect(requestChars(p) * 0.45 + p.maxTokens!).toBeLessThan(4096);
    expect(p.system).toContain('aa11');
    expect(wakeRequest('bb22').system).not.toBe(wakeRequest('cc33').system);
  });
});

describe('contexte du modèle chargé', () => {
  it('Ollama : avec ou sans « :latest »', () => {
    const list = { models: [{ name: 'autre:3b', context_length: 8192 }, { name: 'essai:latest', model: 'essai:latest', context_length: 4096 }] };
    expect(loadedContext(list, 'essai')).toBe(4096);
    expect(loadedContext(list, 'autre:3b')).toBe(8192);
    expect(loadedContext(list, 'inconnu')).toBeNull();
  });
  it('LM Studio : l’exemplaire chargé', () => {
    const list = { models: [{ key: 'mistral/essai', loaded_instances: [{ id: 'mistral/essai', config: { context_length: 16_384 } }] }, { key: 'vide', loaded_instances: [] }] };
    expect(loadedContext(list, 'mistral/essai')).toBe(16_384);
    expect(loadedContext(list, 'vide')).toBeNull();
  });
  it.each([null, 'texte', [], { models: 'x' }, { models: [null, 3, { name: 'essai', context_length: 'grand' }] }, { models: [{ name: 'essai', context_length: -1 }] }])('réponse inattendue : inconnu (%j)', (list) => {
    expect(loadedContext(list, 'essai')).toBeNull();
  });
});

describe('modèle conseillé', () => {
  it('selon la mémoire du poste, et toujours un', () => {
    expect([4, 8, 11, 12, 16, 23, 24, 64].map((g) => adviceFor(g).model)).toEqual(['ministral-3:3b', 'ministral-3:3b', 'ministral-3:3b', 'ministral-3:8b', 'ministral-3:8b', 'ministral-3:8b', 'ministral-3:14b', 'ministral-3:14b']);
    for (const a of MODEL_ADVICE) expect(runsElsewhere(a.model)).toBe(false);
  });
});

describe('modèle d’Ollama exécuté sur ses serveurs', () => {
  it('reconnu à son nom, et à rien d’autre', () => {
    expect(['gemma4:cloud', 'gpt-oss:120b-cloud', 'GPT-OSS:20B-CLOUD ', 'x-cloud'].map(runsElsewhere)).toEqual([true, true, true, true]);
    expect(['gemma4', 'cloudy:3b', 'cloud:3b', 'mon-cloud:3b', '', null, undefined].map(runsElsewhere)).toEqual([false, false, false, false, false, false, false]);
  });
  it('son adresse est celle du poste, sa destination non', () => {
    const local = checkEndpoint('http://127.0.0.1:11434/v1', false, 'gemma4');
    expect(local).toMatchObject({ ok: true, loopback: true });
    expect(local.relayed).toBeUndefined();
    expect(destinationLabel(local)).toBe('ce poste (127.0.0.1:11434)');
    const away = checkEndpoint('http://127.0.0.1:11434/v1', false, 'gemma4:cloud');
    expect(away).toMatchObject({ ok: true, loopback: false, relayed: 'ollama.com' });
    expect(destinationLabel(away)).toBe('hors du poste : serveurs d’Ollama, par 127.0.0.1:11434');
    // Un serveur du réseau est déjà hors du poste.
    expect(checkEndpoint('https://ia.exemple.test/v1', false, 'gemma4:cloud')).toMatchObject({ loopback: false });
    expect(checkEndpoint('https://ia.exemple.test/v1', false, 'gemma4:cloud').relayed).toBeUndefined();
  });
  it('le modèle proposé d’office est un modèle présent sur le poste', () => {
    expect(preferredModel('ollama', ['gemma4:cloud', 'ministral-3:3b'])).toBe('ministral-3:3b');
    expect(preferredModel('ollama', ['gemma4:cloud'])).toBe('gemma4:cloud');
  });
});
