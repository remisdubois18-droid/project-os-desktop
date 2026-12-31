/** D-1485 : où s'exécute un modèle, d'après la fiche qu'en donne Ollama. */
import { describe, expect, it } from 'vitest';
import { checkEndpoint, destinationLabel, isOllama, modelPlace, ollamaModelRequest, ollamaVersionRequest } from '../../src/core/providers';

const sheet = (extra: object) => JSON.stringify({ details: { family: 'essai' }, ...extra });

describe('fiche d’un modèle', () => {
  it('sur le poste, ou chez l’hôte qu’elle nomme', () => {
    expect(modelPlace(200, sheet({}))).toEqual({ host: null });
    expect(modelPlace(200, sheet({ remote_model: 'm', remote_host: 'https://ollama.com:443' }))).toEqual({ host: 'ollama.com' });
    expect(modelPlace(200, sheet({ remote_host: 'https://API.ollama.com' }))).toEqual({ host: 'ollama.com' });
    expect(modelPlace(200, sheet({ remote_host: 'http://ia.exemple.test:8080' }))).toEqual({ host: 'ia.exemple.test:8080' });
    expect(modelPlace(200, sheet({ remote_host: 'https://ollama.com.exemple.test' }))).toEqual({ host: 'ollama.com.exemple.test' });
    expect(modelPlace(200, sheet({ remote_model: 'm' }))).toEqual({ host: 'ollama.com' });
    expect(modelPlace(200, sheet({ remote_host: 'http://[' }))).toEqual({ host: 'adresse inconnue' });
  });
  it('une réponse qui n’est pas une fiche ne prouve rien', () => {
    for (const [status, text] of [[404, '{}'], [500, sheet({})], [200, 'pas du json'], [200, '[]'], [200, '{"error":"Unexpected endpoint"}']] as const) expect(modelPlace(status, text)).toBeUndefined();
  });
  it('Ollama se reconnaît à sa version', () => {
    expect(isOllama(200, '{"version":"0.40.26"}')).toBe(true);
    for (const [status, text] of [[404, '{"version":"1"}'], [200, '{"error":"Unexpected endpoint"}'], [200, '<html>'], [200, '{"version":3}']] as const) expect(isOllama(status, text)).toBe(false);
  });
  it('demandée à la racine du logiciel, avec son accès s’il en faut un', () => {
    expect(ollamaVersionRequest('http://127.0.0.1:11434/v1').url).toBe('http://127.0.0.1:11434/api/version');
    expect(ollamaVersionRequest('http://localhost:8080/ollama/v1/').url).toBe('http://localhost:8080/ollama/api/version');
    expect(ollamaModelRequest('http://127.0.0.1:11434', 'essai', 'Bearer x')).toMatchObject({ method: 'POST', url: 'http://127.0.0.1:11434/api/show', headers: { authorization: 'Bearer x' }, body: '{"model":"essai"}' });
  });
});

it('le lieu lu l’emporte sur le nom, pour une adresse de ce poste seulement', () => {
  const away = checkEndpoint('http://127.0.0.1:11434/v1', false, 'essai', 'ia.exemple.test');
  expect(away).toMatchObject({ loopback: false, relayed: 'ia.exemple.test' });
  expect(destinationLabel(away)).toBe('hors du poste : ia.exemple.test, par 127.0.0.1:11434');
  expect(checkEndpoint('https://ia.exemple.test/v1', false, 'essai', 'ollama.com').relayed).toBeUndefined();
});
