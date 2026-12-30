/** Mots de l'état du dossier partagé (D-1042). */
import { expect, it } from 'vitest';
import type { TeamHealthDevice, TeamHealthView } from '../../src/core/contracts/api/team';
import { bannedWordsIn, MAX_SENTENCE_WORDS, sentencesOf, wordCount } from '../../src/core/ui/lexique';
import { differenceAdvice, differenceLine, differenceTitle, isToAnnounce } from '../../src/renderer/features/team/difference-texts';
import { deviceAdvice, deviceFacts, deviceName, healthSummary, measureText, updateAdvice } from '../../src/renderer/features/team/health-texts';

const poste = (plus: Partial<TeamHealthDevice> = {}): TeamHealthDevice => ({ id: 'a', label: 'Portable', memberName: 'Yann', here: false, removed: false, lastSeenAt: new Date().toISOString(), bytes: 2048, state: 'ok', otherVersionAt: null, version: null, update: null, mine: false, comparedAt: null, differs: false, ...plus });
const etat = (plus: Partial<TeamHealthView> = {}): TeamHealthView => ({ version: '0.10.12', place: 'folder', measure: { at: new Date().toISOString(), bytes: 4096, files: 1024 }, rereadAt: new Date().toISOString(), devices: [poste()], expected: 0, ...plus });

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

it('la version de chacun, et qui doit mettre à jour (D-1361)', () => {
  const vieux = poste({ version: '0.10.11', update: 'there' });
  expect(deviceFacts(poste({ version: '0.10.12', bytes: null }))).toMatch(/^vu .+ · version 0\.10\.12$/);
  const dits = [
    updateAdvice(vieux, '0.10.12')!,
    updateAdvice(poste({ update: 'there', otherVersionAt: new Date().toISOString() }), '0.10.12')!,
    updateAdvice(poste({ version: '0.10.11', update: 'there', mine: true }), '0.10.12')!,
    updateAdvice(poste({ version: '0.10.13', update: 'here' }), '0.10.12')!,
    healthSummary(etat({ devices: [vieux, vieux] })).text,
    healthSummary(etat({ devices: [poste({ update: 'here' })] })).text,
  ];
  expect(dits[0]).toBe('Yann doit mettre à jour Project OS : il y a la version 0.10.11, vous avez la 0.10.12.');
  expect(dits[1]).toBe('Yann doit mettre à jour Project OS : sa version est plus ancienne que la vôtre.');
  expect(dits[2]).toContain('sur cet autre ordinateur');
  expect(dits[3]).toContain('où vous lisez ceci');
  expect(dits[4]).toContain('2 ordinateurs sont à mettre à jour.');
  expect(dits[5]).toContain('Project OS est à mettre à jour ici.');
  expect([updateAdvice(poste(), '0.10.12'), deviceAdvice(poste({ update: 'there', otherVersionAt: new Date().toISOString() }), 'folder')]).toEqual([null, null]);
  for (const dit of dits) {
    expect(bannedWordsIn(dit), dit).toEqual([]);
    for (const phrase of sentencesOf(dit)) expect(wordCount(phrase), phrase).toBeLessThanOrEqual(MAX_SENTENCE_WORDS);
  }
});

it('un écart entre deux ordinateurs (D-1360)', () => {
  expect(healthSummary(etat({ devices: [poste({ differs: true })] }))).toEqual({ ok: false, text: 'À regarder : 1 ordinateur ne montre pas la même chose qu’ici.' });
  const ecart = { deviceId: 'a', label: 'Portable', memberName: 'Yann', projectName: 'Site public', what: ['Tâche ou fiche', 'Case à cocher', 'Commentaire', 'Lien', 'Journal', 'Document'], since: '', step: 'found' as const };
  expect(differenceTitle([ecart, { ...ecart, projectName: null }])).toBe('Cet ordinateur et «\u00a0Portable\u00a0» (Yann) ne montrent pas la même chose');
  expect(differenceTitle([ecart, { ...ecart, deviceId: 'b' }])).toContain('plusieurs autres');
  expect(differenceLine(ecart, true)).toBe('projet «\u00a0Site public\u00a0» : Tâche ou fiche, Case à cocher, Commentaire, Lien et 2 autres.');
  expect(differenceLine({ ...ecart, projectName: null, what: ['Méthode'] }, false)).toBe('«\u00a0Portable\u00a0» (Yann), réglages de l’équipe : Méthode.');
  // Relu ici : la page dit la suite, et l'annonce en tête de tout écran s'arrête.
  const relu = { ...ecart, step: 'reread' as const };
  expect([isToAnnounce([ecart, relu]), isToAnnounce([relu]), isToAnnounce([{ ...ecart, step: 'still' }]), isToAnnounce(undefined)]).toEqual([true, false, false, false]);
  expect(differenceAdvice([ecart, relu])).toContain('peut tout relire');
  expect(differenceAdvice([relu])).toContain('quand l’autre ordinateur aura échangé');
  expect(differenceAdvice([relu, { ...ecart, step: 'still' }])).toContain('toujours là');
});
