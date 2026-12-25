/** D-588 — adresse, texte et taille d'un message de canal (fonctions pures). */
import { describe, expect, it } from 'vitest';
import type { ChannelMessage } from '../../src/core/connectors/channels/content';
import { itemMessage, minutesMessage, progressMessage } from '../../src/core/connectors/channels/content';
import { renderChannelMessage } from '../../src/core/connectors/channels/render';
import { defuse } from '../../src/core/connectors/channels/text';
import { CHANNEL_LIMITS, CHANNEL_TOOLS, checkChannelAddress } from '../../src/core/connectors/channels/tools';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { simpleMethod } from '../../src/core/methods/builtin/simple';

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

describe('élément : la date porte le nom de son champ', () => {
  const lines = (typeKey: string, fields: FieldValues, meeting?: { hours: string | null; placeKey: string | null }) =>
    itemMessage({ projectName: 'P', def: simpleMethod, item: { ref: 'X-1', title: 'T', typeKey, state: null, fields } as unknown as Item, ...(meeting ? { meeting } : {}) }).sections.flatMap((s) => s.lines);
  it.each([
    ['action', { echeance: '2026-12-30', debut: '2026-12-01' }, ['Échéance : 30/12/2026']],
    ['decision', { date_decision: '2026-12-16' }, ['Date de décision : 16/12/2026']],
    ['ligne_budgetaire', { date_commande: '2026-12-04' }, ['Date de commande : 04/12/2026']],
    ['decision', {}, []],
    // Pas encore prise : la date avant laquelle décider.
    ['decision', { date_limite: '2026-12-20', decideur: 'Camille' }, ['À décider avant le : 20/12/2026', 'Décideur : Camille']],
    ['decision', { date_limite: '2026-12-20', date_decision: '2026-12-16' }, ['Date de décision : 16/12/2026']],
  ] as [string, FieldValues, string[]][])('%s %j', (typeKey, fields, expected) => {
    expect(lines(typeKey, fields)).toEqual(expected);
  });
  it('réunion : heures après la date, lieu s’il y en a un ; un lieu très long tient dans chaque outil', () => {
    const at = { hours: '14 h 00 – 15 h 30', placeKey: 'lieu' };
    expect(lines('reunion', { date_reunion: '2026-12-26', lieu: 'Salle B\n2e étage' }, at)).toEqual(['Date : 26/12/2026, 14 h 00 – 15 h 30', 'Lieu : Salle B 2e étage']);
    expect(lines('reunion', { date_reunion: '2026-12-26', lieu: ' ' }, { hours: null, placeKey: 'lieu' })).toEqual(['Date : 26/12/2026']);
    // Sans date, des heures seules ne diraient rien.
    expect(lines('reunion', {}, at)).toEqual([]);
    const long = itemMessage({ projectName: 'P', def: simpleMethod, item: { ref: 'R-1', title: 'T'.repeat(500), typeKey: 'reunion', state: null, fields: { date_reunion: '2026-12-26', lieu: '*é'.repeat(250) } } as unknown as Item, meeting: at });
    for (const tool of CHANNEL_TOOLS) {
      const r = renderChannelMessage(tool, long);
      expect(r, tool).toMatchObject({ omitted: 0 });
      expect(r!.readable).toContain('14 h 00 – 15 h 30');
    }
  });
});

it('point d’avancement : la fin prévue d’une étape est un jalon, comme au tableau de bord', () => {
  const step = (label: string, plannedEnd: string | null, passed = false, milestoneLabel = `Validation : ${label}`) => ({ label, milestoneLabel, plannedEnd, passed });
  const item = { ref: 'J-1', title: 'Ouverture', typeKey: 'jalon', state: null, fields: { date: '2027-01-05' }, deletedAt: null, projectId: 'p', id: 'j' } as unknown as Item;
  const lines = (steps: Parameters<typeof progressMessage>[0]['steps'], items: Item[] = []) => progressMessage({ projectName: 'P', def: phasesMethod, items, today: '2026-12-24', steps }).sections.at(-1)!.lines;
  expect(lines([step('Passée', '2026-12-30', true), step('Cadrage', '2027-01-08'), step('Étude', '2026-12-20', false, 'Choix'), step('Recette', null)])).toEqual([
    'Choix, fin de l’étape « Étude » (le 20/12/2026, date dépassée)',
    'Validation : Cadrage (le 08/01/2027)',
  ]);
  expect(lines([])).toEqual(['Aucun jalon à venir.']);
  const type = phasesMethod.objectTypes.find((t) => t.traits.includes('milestone'));
  if (type) expect(lines([step('Cadrage', '2027-01-08')], [{ ...item, typeKey: type.key, fields: { [type.roles!.date ?? type.roles!.due!]: '2027-01-05' } }])[0]).toContain('J-1 — Ouverture');
});
