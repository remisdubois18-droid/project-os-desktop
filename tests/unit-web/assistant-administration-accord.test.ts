/**
 * UC-41, tranche ap-T7 : la case « Administration » du dialogue d'accord (D6). Non cochée d'avance, après « Projet »,
 * avec sa description et les genres de données qu'elle envoie ; l'accord renouvelé garde « Administration » sans la
 * retirer en silence, et la retirer demande une confirmation. Rendu statique, sans importer le serveur.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ProviderConfig, ProvidersCatalog } from '../../src/core/contracts/api/providers';
import { ASK_ASSISTANTS } from '../../src/core/providers/ask';
import { ASSISTANTS } from '../../src/core/providers/assistants';
import { AssistantConsentChoices, consentChoices, enableArguments, removedAssistants } from '../../src/renderer/features/providers/AssistantConsentChoices';

const catalog = { assistants: [...ASSISTANTS], askAssistants: ASK_ASSISTANTS.map((a) => ({ ...a, tasks: a.tasks.map((t) => ({ ...t, kinds: [...t.kinds] })) })) } as unknown as ProvidersCatalog;
const cfg = (assistants: string[]) => ({ id: 'c', rev: 1, consent: { by: 'A', at: 'x', destination: 'ce poste', dataSent: [], assistants, kinds: [] } }) as unknown as ProviderConfig;

describe('accord : la case « Administration » (ap-T7)', () => {
  it('cinq cases dans l’ordre Réunion — actions, Projet, Administration, Réunion — résumé, Tous les projets', () => {
    const choices = consentChoices(catalog);
    expect(choices.map((c) => c.kind)).toEqual(['meeting-actions', 'project', 'administration', 'meeting-summary', 'portfolio']);
    expect(choices[2]!.label).toBe('Administration — configuration');
    expect(choices[2]!.dataSent.length).toBeGreaterThan(0);
  });

  it('aucune case cochée d’avance ; la case Administration a sa description reliée', () => {
    const html = renderToStaticMarkup(createElement(AssistantConsentChoices, { choices: consentChoices(catalog), checked: new Set<string>(), onToggle: () => undefined, idPrefix: 'acc' }));
    expect(html).not.toMatch(/checked/);
    expect(html.match(/<input/g)).toHaveLength(5);
    expect(html).toContain('acc-administration');
    expect(html).toContain('acc-administration-desc');
  });

  it('les assistants cochés partent dans l’ordre des cases ; retirer Administration d’un accord demande confirmation', () => {
    expect(enableArguments({ id: 'c', rev: 1 }, new Set(['administration', 'project'])).assistants).toEqual(['project', 'administration']);
    expect(removedAssistants(cfg(['project', 'administration']), new Set(['project']))).toEqual(['administration']);
    expect(removedAssistants(cfg(['project', 'administration']), new Set(['project', 'administration']))).toEqual([]);
  });
});
