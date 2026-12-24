/** Données de l'assistant, telles que l'écran les dit : l'accord donné à l'activation reprend les mots du réglage. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ProviderConfig } from '../../src/core/contracts/api/providers';
import { AMOUNT_PARTS, DATA_CLASSES } from '../../src/core/providers/data-classes';
import { ConsentBlock } from '../../src/renderer/features/providers/AssistantConnections';

const config = { id: 'c1', rev: 1, providerId: 'openai', label: 'IA', baseUrl: 'https://ia.example.test', destination: 'ia.example.test', sendsOutside: true, enabled: false, consent: null } as unknown as ProviderConfig;
const text = renderToStaticMarkup(createElement(ConsentBlock, { config, busy: false, run: async () => undefined, title: 'Activer l’assistant' }))
  .replace(/<[^>]*>/g, ' ')
  .replace(/&#x27;/g, "'")
  .replace(/\s+/g, ' ');

describe('accord de l’assistant : ce que chaque case joint', () => {
  it('les cases disent tout ce que chaque classe joint, avec les mots du réglage', () => {
    for (const c of DATA_CLASSES) {
      const said = c.sent.replace(/\s+/g, ' ');
      expect(text, c.key).toContain(`${c.label} : ${said}`);
      expect(c.description.startsWith(c.sent), c.key).toBe(true);
    }
    for (const part of Object.values(AMOUNT_PARTS)) for (const words of Object.values(part)) expect(text).toContain(words);
  });

  it('phrases courtes : vingt-cinq mots au plus, hors listes entre « : » et point', () => {
    for (const c of DATA_CLASSES) for (const sentence of c.description.split(/\. |\.$/)) expect(sentence.split(/\s+/).length, sentence).toBeLessThanOrEqual(26);
  });
});
