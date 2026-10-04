/**
 * Chantier M, MC27-M-1 (demande K-18) : le serveur simulé des fournisseurs ne ferme jamais une connexion que le client
 * réutilise. Sous la charge de `npm run verify`, la boucle d'événements peut être retardée de plus de 5 s (délai de
 * maintien par défaut de `node:http`) entre deux appels : le client reprenait la connexion que le serveur fermait au même
 * moment (« ECONNRESET »). L'essai bloque la boucle 6 s entre deux appels, avec le même client (`fetch`) que les
 * fournisseurs.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

let server: SimulatedAssistantServer;
beforeAll(async () => {
  server = await startSimulatedAssistantServer();
});
afterAll(() => server.close());

const block = (ms: number) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    /* boucle d'événements bloquée, comme sous une forte charge */
  }
};

/** Appel non idempotent (`POST`), comme une requête d'assistant : le client ne le rejoue pas de lui-même. */
const chat = () =>
  fetch(`${server.base.openai}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'modele-simule-a', messages: [{ role: 'user', content: 'Bonjour' }] }),
  });

describe('serveur simulé des fournisseurs : connexions réutilisées (MC27-M-1)', () => {
  it('deux appels séparés par 6 s de boucle bloquée : le second réussit', async () => {
    for (let round = 0; round < 2; round++) {
      const first = await chat();
      expect(first.status).toBe(200);
      await first.text();
      block(6_000);
      const second = await chat();
      expect(second.status, `essai ${round + 1}`).toBe(200);
      await second.text();
    }
  }, 60_000);
});
