/** D-588 — adresse, texte et taille d'un message de canal (fonctions pures). */
import { describe, expect, it } from 'vitest';
import type { ChannelMessage } from '../../src/core/connectors/channels/content';
import { minutesMessage } from '../../src/core/connectors/channels/content';
import { renderChannelMessage } from '../../src/core/connectors/channels/render';
import { defuse } from '../../src/core/connectors/channels/text';
import { CHANNEL_LIMITS, CHANNEL_TOOLS, checkChannelAddress } from '../../src/core/connectors/channels/tools';

describe('adresse d’un webhook', () => {
  it.each([
    ['slack', 'https://hooks.slack.com/services/T/B/x'],
    ['discord', 'https://discord.com/api/webhooks/1/x'],
    ['googlechat', 'https://chat.googleapis.com/v1/spaces/A/messages?key=k&token=t'],
    ['mattermost', 'https://discussion.exemple.test/hooks/x'],
    ['rocketchat', 'https://discussion.exemple.test/hooks/a/b'],
    ['teams', 'https://flux.exemple.test/workflows/x/triggers/manual/paths/invoke?sig=y'],
  ] as const)('%s : adresse de sa forme acceptée', (tool, url) => {
    expect(checkChannelAddress(tool, url).ok).toBe(true);
  });
  it.each([
    ['slack', 'https://hooks.slack.com.piege.test/services/T/B/x'],
    ['slack', 'http://hooks.slack.com/services/T/B/x'],
    ['discord', 'https://discord.com/channels/1/2'],
    ['googlechat', 'https://chat.googleapis.com/v1/spaces/A/messages'],
    ['mattermost', 'https://discussion.exemple.test/'],
    ['mattermost', 'https://moi:passe@discussion.exemple.test/hooks/x'],
    ['teams', 'https://exemple.webhook.office.com/webhookb2/x'],
    ['teams', 'https://hooks.slack.com/services/T/B/x'],
    ['teams', 'pas une adresse'],
  ] as const)('%s : %s refusée', (tool, url) => {
    expect(checkChannelAddress(tool, url).ok).toBe(false);
  });
});

it('defuse : mentions et liens déguisés coupés, adresse électronique gardée', () => {
  expect(defuse('@all (@here) nom@exemple.test')).toBe('@\u200ball (@\u200bhere) nom@exemple.test');
  expect(defuse('<!channel> [a](b) {{x}}')).toBe('<\u200b!channel> [a]\u200b(b) {\u200b{x}}');
  expect(defuse('a\u202eb')).toBe('ab');
});

it('message très long : raccourci sous la borne de chaque outil, et le dit', () => {
  const m: ChannelMessage = { title: 'Titre', subtitle: 'Sous-titre', whole: false, sections: Array.from({ length: 12 }, (_, i) => ({ title: `Rubrique ${i}`, bullets: true, lines: Array.from({ length: 80 }, (_x, k) => `Ligne ${k} ${'é*'.repeat(200)}`) })) };
  for (const tool of CHANNEL_TOOLS) {
    const r = renderChannelMessage(tool, m);
    expect(r, tool).not.toBeNull();
    expect(r!.omitted).toBeGreaterThan(0);
    expect(r!.readable).toContain('dans Project OS');
    const max = CHANNEL_LIMITS[tool];
    if (max.bytes) expect(Buffer.byteLength(r!.body), tool).toBeLessThanOrEqual(max.bytes);
    if (tool === 'slack') for (const b of (JSON.parse(r!.body) as { blocks: { text: { text: string } }[] }).blocks) expect(b.text.text.length).toBeLessThanOrEqual(3000);
  }
  // Le texte d'une personne n'est jamais coupé : refusé.
  expect(renderChannelMessage('discord', { title: 'T', subtitle: null, whole: true, sections: [{ title: null, bullets: false, lines: ['x'.repeat(2100)] }] })).toBeNull();
});

it('compte rendu : résumé d’abord, puis décisions ; présences, notes et propositions restent dans Project OS', () => {
  const section = (kind: string, title: string, body: string) => ({ key: title, title, kind, body }) as never;
  const m = minutesMessage({
    projectName: 'P',
    meetingTitle: 'Comité',
    meetingDate: '2026-12-20',
    version: { version: 2, sections: [section('attendance', 'Présents', 'Camille'), section('notes', 'Notes', 'confidentiel'), section('validated', 'Décisions', '- Option B'), section('proposals', 'Propositions', 'non validée'), section('free', 'Résumé', 'Tout va bien')] },
  });
  expect(m.sections.map((s) => [s.title, s.lines])).toEqual([['Résumé', ['Tout va bien']], ['Décisions', ['Option B']]]);
});
