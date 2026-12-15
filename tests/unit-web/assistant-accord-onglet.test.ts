/**
 * UC-41, tranche ap-T4 : l'onglet de projet « Assistants » (« Réunion — actions ») ne propose que les connexions
 * d'assistant dont l'accord nomme cet assistant ; une connexion accordée à « Projet » seul n'est pas offerte (son envoi
 * serait refusé avant le réseau) et l'écran le dit.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ProviderConfig } from '../../src/core/contracts/api/providers';
import { MeetingActionsConnections, meetingActionsConnections } from '../../src/renderer/features/providers/AssistantsTab';

const cfg = (id: string, over: Partial<ProviderConfig>): ProviderConfig =>
  ({ id, label: id, capability: 'assistant', enabled: true, consent: { by: 'A', at: 'x', destination: 'd', dataSent: [], assistants: ['meeting-actions'], kinds: [] }, ...over }) as unknown as ProviderConfig;

describe('onglet Assistants : connexions accordées à « Réunion — actions » (ap-T4)', () => {
  it('garde celles qui nomment l’assistant, y compris un accord ancien sans liste', () => {
    const legacy = cfg('ancien', { consent: { by: 'A', at: 'x', destination: 'd', dataSent: [] } });
    const projectOnly = cfg('projet', { consent: { by: 'A', at: 'x', destination: 'd', dataSent: [], assistants: ['project'], kinds: [] } });
    const off = cfg('arret', { enabled: false });
    const stt = cfg('stt', { capability: 'transcription', consent: { by: 'A', at: 'x', destination: 'd', dataSent: [] } });
    expect(meetingActionsConnections([cfg('a', {}), legacy, projectOnly, off, stt]).map((c) => c.id)).toEqual(['a', 'ancien']);
  });

  it('dit pourquoi aucune connexion n’est offerte quand seule une connexion « Projet » est activée', () => {
    const html = renderToStaticMarkup(createElement(MeetingActionsConnections, { configs: [cfg('projet', { consent: { by: 'A', at: 'x', destination: 'd', dataSent: [], assistants: ['project'], kinds: [] } })] }));
    expect(html).toContain('Aucune connexion activée n’est accordée à « Réunion — actions »');
    expect(html).toContain('Services d’IA');
  });

  it('ne dit rien de plus quand aucune connexion n’est activée (l’état vide existant suffit)', () => {
    expect(renderToStaticMarkup(createElement(MeetingActionsConnections, { configs: [] }))).toBe('');
  });
});
