/** Mots de l'état du dossier partagé (D-1042). */
import { expect, it } from 'vitest';
import type { TeamHealthDevice, TeamHealthView } from '../../src/core/contracts/api/team';
import { bannedWordsIn, MAX_SENTENCE_WORDS, sentencesOf, wordCount } from '../../src/core/ui/lexique';
import { deviceAdvice, deviceFacts, deviceName, healthSummary, measureText } from '../../src/renderer/features/team/health-texts';

const poste = (plus: Partial<TeamHealthDevice> = {}): TeamHealthDevice => ({ id: 'a', label: 'Portable', memberName: 'Yann', here: false, removed: false, lastSeenAt: new Date().toISOString(), bytes: 2048, state: 'ok', otherVersionAt: null, ...plus });
const etat = (plus: Partial<TeamHealthView> = {}): TeamHealthView => ({ place: 'folder', measure: { at: new Date().toISOString(), bytes: 4096, files: 1024 }, rereadAt: new Date().toISOString(), devices: [poste()], expected: 0, ...plus });

it('rien à regarder, ou quoi', () => {
  expect(healthSummary(etat())).toMatchObject({ ok: true, text: expect.stringContaining('aucun envoi abîmé') });
  // Ce qui n'a pas été relu ne se dit pas sain (D-1213) ; le petit serveur contrôle lui-même.
  expect(healthSummary(etat({ rereadAt: null }))).toMatchObject({ ok: true, text: expect.stringContaining('n’ont pas tous été relus') });
  expect(healthSummary(etat({ place: 'server', rereadAt: null })).text).toContain('aucun envoi abîmé');
  expect(healthSummary(etat({ devices: [poste({ state: 'damaged' }), poste({ state: 'silent' }), poste({ state: 'never' })], expected: 2 }))).toEqual({
    ok: false,
    text: 'À regarder : 1 ordinateur a un envoi abîmé, 2 ordinateurs ne donnent plus signe, 2 fichiers attendus ici.',
  });
});

it('chaque ordinateur : son nom, son dernier signe, sa place, et quoi faire', () => {
  expect([deviceName(poste()), deviceName(poste({ label: null, memberName: null }))]).toEqual(['Portable (Yann)', 'Dossier d’un ordinateur inconnu']);
  expect(deviceFacts(poste({ here: true }))).toBe('cet ordinateur · 2 Ko');
  expect(deviceFacts(poste({ removed: true, bytes: null }))).toBe('retiré de l’équipe');
  expect(deviceAdvice(poste(), 'folder')).toBeNull();
  expect(deviceAdvice(poste({ state: 'damaged' }), 'folder')).toContain('Yann doit y ouvrir Project OS');
  expect(deviceAdvice(poste({ state: 'damaged' }), 'server')).toContain('la personne qui gère le serveur');
  expect(deviceAdvice(poste({ state: 'damaged', here: true }), 'folder')).toContain('remettre une sauvegarde');
  expect(deviceAdvice(poste({ state: 'damaged', removed: true }), 'folder')).toContain('le remettra tout seul');
  expect(deviceAdvice(poste({ state: 'silent' }), 'folder')).toContain('retirez-le dans « Membres »');
  expect(measureText(etat({ place: 'server', measure: null }))).toBe('La taille se lit sur le serveur de l’équipe.');
  expect(measureText(etat())).toContain('4 Ko, dont 1 Ko de fichiers');
  expect(measureText(etat())).toContain('Envois relus');
  expect(measureText(etat({ rereadAt: null }))).not.toContain('relus');
});

it('des mots simples et des phrases courtes', () => {
  const dits = [healthSummary(etat()).text, measureText(etat()), measureText(etat({ measure: null })), healthSummary(etat({ rereadAt: null })).text, ...[{ here: true }, { removed: true }].map((p) => deviceAdvice(poste({ state: 'damaged', ...p }), 'folder')!), ...(['damaged', 'silent', 'never'] as const).flatMap((state) => (['folder', 'server'] as const).map((p) => deviceAdvice(poste({ state }), p)!))];
  for (const dit of dits) {
    expect(bannedWordsIn(dit), dit).toEqual([]);
    for (const phrase of sentencesOf(dit)) expect(wordCount(phrase), phrase).toBeLessThanOrEqual(MAX_SENTENCE_WORDS);
  }
});

it('dit qu’un ordinateur a envoyé avec une autre version, sans dire qu’il ne va pas (D-1206)', () => {
  const autre = poste({ otherVersionAt: new Date().toISOString() });
  const conseil = deviceAdvice(autre, 'folder')!;
  expect(conseil).toContain('autre version de Project OS');
  for (const phrase of sentencesOf(conseil)) expect(wordCount(phrase)).toBeLessThanOrEqual(MAX_SENTENCE_WORDS);
  expect(bannedWordsIn(conseil)).toEqual([]);
  expect(deviceAdvice(poste(), 'folder')).toBeNull();
  expect(healthSummary(etat({ devices: [autre] })).ok).toBe(true);
});
