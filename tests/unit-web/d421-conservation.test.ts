/**
 * D-421 (SEC-N15), D-1251 : fonctions pures de la conservation proposée (6 mois après le compte rendu), de l'échéance d'un son ou d'une transcription,
 * des phrases après un effacement définitif ; rendu de l'écran de mise en route (6 mois présélectionnés).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { erasedCopiesFallback, erasedCopiesSentences } from '../../src/core/backup/erased-copies';
import { RETENTION_DEFAULT_DAYS, RETENTION_DEFAULT_JUSTIFICATION, dayFr, retentionChoicePending, retentionDueAt, retentionDueSentence, retentionLength, retentionStartOf } from '../../src/core/recordings/retention';
import { stillClosed } from '../../src/renderer/features/recordings/RetentionNoticeBanner';
import { RetentionFirstChoiceView, setupDoneSentence } from '../../src/renderer/features/recordings/RetentionFirstChoice';

const never = { setAt: null };
const chosen = { setAt: '2026-12-01T10:00:00Z' };

describe('bandeau « Effacement annoncé » (D-1441)', () => {
  const notice = { sounds: 1, transcripts: 0, meetings: 1, eraseOn: '2027-01-21', lastOn: '2027-01-21', noted: true };
  it('fermé, il ne revient pas pour la même annonce ; une annonce nouvelle, si', () => {
    expect(stillClosed(null, notice)).toBe(false);
    expect(stillClosed(notice, notice)).toBe(true);
    // Un gel depuis : moins d'éléments, toujours la même annonce.
    expect(stillClosed(notice, { ...notice, transcripts: 1 })).toBe(true);
    expect(stillClosed(notice, { ...notice, sounds: 2, noted: false })).toBe(false);
    // Mot pour mot la même, pour un autre son : montrée.
    expect(stillClosed(notice, { ...notice, noted: false })).toBe(false);
    // Pas pu être notée : fermée, elle ne revient pas en boucle.
    const failed = { ...notice, noted: false };
    expect(stillClosed(failed, failed)).toBe(true);
    expect(stillClosed(failed, { ...failed, sounds: 2 })).toBe(false);
  });
});

describe('durée proposée : 6 mois après le compte rendu, jamais imposée', () => {
  it('180 jours ; mise en route proposée seulement tant que rien n’est choisi', () => {
    expect(RETENTION_DEFAULT_DAYS).toBe(180);
    expect([180, 365, 730, 1, 90].map(retentionLength)).toEqual(['6 mois', '12 mois', '2 ans', '1 jour', '90 jours']);
    expect(retentionChoicePending({ audio: never, transcript: never })).toBe(true);
    expect(retentionChoicePending({ audio: chosen, transcript: never })).toBe(false);
    expect(retentionChoicePending({ audio: never, transcript: chosen })).toBe(false);
  });

  it('écran de mise en route : 6 mois cochés, autre durée et sans limite offertes, effacement automatique proposé mais décoché, rien avant « Valider »', () => {
    const html = renderToStaticMarkup(createElement(RetentionFirstChoiceView, { onSaved: () => {} }));
    expect(html).toMatch(/<input type="radio"[^>]*checked=""[^>]*\/> 6 mois après le compte rendu \(proposé\)/);
    expect(html).toContain('Sans compte rendu publié, ou si l’enregistrement arrive après lui, la durée part du jour où l’enregistrement est ajouté dans Project OS.');
    expect(html).toContain('Une autre durée');
    expect(html).toContain('Sans limite : rien n’est effacé');
    expect(html).toContain(`value="${RETENTION_DEFAULT_JUSTIFICATION}"`);
    expect(html).toMatch(/<input type="checkbox"\/> Effacer automatiquement ce qui dépasse cette durée/);
    expect(html).toContain('Rien n’est réglé ni effacé tant que vous n’avez pas validé.');
    expect(html).toContain('Valider cette durée');
  });

  it('phrase après la validation : durée, effacement automatique, éléments déjà dépassés', () => {
    expect(setupDoneSentence({ autoEnabled: ['audio', 'transcript'], overdue: [] }, 180)).toMatch(/^Choix enregistré : 6 mois après le compte rendu, pour le son et pour les transcriptions\. Ce qui dépasse cette durée sera effacé à l’ouverture/);
    expect(setupDoneSentence({ autoEnabled: [], overdue: [] }, 30)).toMatch(/^Choix enregistré : 30 jours après le compte rendu, .*quand vous appliquerez la règle/);
    expect(setupDoneSentence({ autoEnabled: [], overdue: [{ kind: 'audio', count: 2 }] }, 180)).toMatch(/Audio des enregistrements : 2 éléments dépassent déjà cette durée — rien n’a été effacé/);
    expect(setupDoneSentence({ autoEnabled: [], overdue: [] }, null)).toMatch(/sans limite de durée, rien n’est effacé/);
  });
});

describe('date d’effacement prévue', () => {
  const created = '2026-12-17T12:00:00.000Z';
  it('départ + durée ; aucune sans durée', () => {
    expect(retentionDueAt(created, 365)).toBe('2027-12-17T12:00:00.000Z');
    expect(retentionDueAt(created, null)).toBeNull();
    expect(retentionDueAt('pas une date', 30)).toBeNull();
  });
  it('départ de la durée : le compte rendu publié ; sinon l’ajout de l’enregistrement, jamais « sans fin » (D-1251)', () => {
    const item = { createdAt: '2027-02-01T12:00:00.000Z', recordedAt: created, minutesAt: null as string | null };
    expect(retentionStartOf({ from: 'created', days: 180 }, { ...item, minutesAt: '2027-03-01T12:00:00.000Z' })).toEqual({ at: item.createdAt, since: 'created' });
    expect(retentionStartOf({ from: 'minutes', days: 180 }, item)).toEqual({ at: created, since: 'no_minutes' });
    // Plus ancien que sa réunion : la date de l'ordinateur retardait (D-1441), la durée part de la réunion. Jamais l'inverse.
    const meeting = '2027-06-01T12:00:00.000Z';
    for (const from of ['minutes', 'created'] as const) expect(retentionStartOf({ from, days: 180 }, { ...item, knownAt: meeting }).at).toBe(meeting);
    expect(retentionStartOf({ from: 'minutes', days: 180 }, { ...item, knownAt: '2020-01-01T12:00:00.000Z' }).at).toBe(created);
    expect(retentionStartOf({ from: 'minutes', days: 180 }, { ...item, minutesAt: '2027-01-10T12:00:00.000Z' })).toEqual({ at: '2027-01-10T12:00:00.000Z', since: 'minutes' });
    // Un texte transcrit une fois la durée passée ne naît pas échu ; transcrit avant, il part avec le son.
    expect(retentionStartOf({ from: 'minutes', days: 30 }, { ...item, firstTextAt: item.createdAt })).toEqual({ at: item.createdAt, since: 'created' });
    expect(retentionStartOf({ from: 'minutes', days: 180 }, { ...item, firstTextAt: item.createdAt })).toEqual({ at: created, since: 'no_minutes' });
    expect(retentionStartOf({ from: 'minutes', days: null }, { ...item, firstTextAt: item.createdAt })).toEqual({ at: created, since: 'no_minutes' });
    // Enregistrement ajouté après la publication : sa durée ne commence pas avant lui.
    expect(retentionStartOf({ from: 'minutes', days: 180 }, { ...item, minutesAt: '2026-10-01T12:00:00.000Z' })).toEqual({ at: created, since: 'created' });
  });
  it('phrases : automatique ou à appliquer, à venir ou dépassée', () => {
    const due = { dueAt: '2027-12-17T12:00:00.000Z', days: 365, since: 'created' as const, automatic: true };
    const before = new Date('2027-01-01T00:00:00Z');
    const after = new Date('2028-01-01T00:00:00Z');
    const d = dayFr(due.dueAt);
    expect(retentionDueSentence(due, before)).toBe(`effacement prévu à partir du ${d} (conservation de 365 jours), annoncé à l’écran au moins 7 jours avant.`);
    expect(retentionDueSentence(due, after)).toBe(`durée de conservation dépassée depuis le ${d} : effacement annoncé à l’écran, puis fait 7 jours plus tard au moins.`);
    expect(retentionDueSentence({ ...due, automatic: false }, before)).toMatch(/^durée de conservation atteinte le .* \(365 jours\) : effacement quand la règle sera appliquée/);
    expect(retentionDueSentence({ ...due, automatic: false }, after)).toMatch(/^durée de conservation dépassée depuis le .* : effacement quand la règle sera appliquée .*n’est pas activé/);
    // Départ au compte rendu : la phrase dit d'où part la durée, et qu'un compte rendu manque (D-1251).
    expect(retentionDueSentence({ ...due, days: 180, since: 'minutes' }, before)).toContain(`effacement prévu à partir du ${d} (6 mois après le compte rendu), annoncé`);
    expect(retentionDueSentence({ ...due, days: 180, since: 'no_minutes' }, before)).toContain(`effacement prévu à partir du ${d} (6 mois après l’ajout de l’enregistrement, car aucun compte rendu n’est publié), annoncé`);
    expect(retentionDueSentence({ ...due, days: 180, since: 'no_minutes' }, after)).toMatch(/^durée de conservation dépassée depuis le .* \(6 mois après l’ajout de l’enregistrement, car aucun compte rendu n’est publié\) : effacement annoncé/);
    // Projet gelé (D-1440) : aucune date, quelle que soit la règle.
    for (const automatic of [true, false]) expect(retentionDueSentence({ ...due, automatic, held: true }, after)).toBe('pas d’effacement tant que le projet est gelé (rubrique « Durées de conservation »).');
    expect(retentionDueSentence({ ...due, days: 90, since: 'minutes', automatic: false }, before)).toMatch(/\(90 jours après le compte rendu\) : effacement quand/);
  });
});

describe('après un effacement définitif : les sauvegardes', () => {
  const at = '2026-12-17T14:32:00.000Z';
  const none = { count: 0, oldest: null, newest: null };
  it('phrase honnête minimale si l’état des sauvegardes est illisible', () => {
    const [line] = erasedCopiesFallback(at);
    expect(line).toMatch(/^Les sauvegardes faites avant le 17\/12\/2026 à \d\d:\d\d contiennent encore ce qui a été effacé : Project OS ne les modifie pas\./);
    expect(line).toMatch(/les copies faites à la main restent telles quelles\.$/);
  });
  it('aucune programmation, aucune sauvegarde programmée d’avant', () => {
    expect(erasedCopiesSentences({ at, scheduled: null, beforeUpdate: none, lastManual: null })).toEqual([
      expect.stringMatching(/^Les sauvegardes faites avant le/),
      'Aucune sauvegarde programmée n’est réglée pour cet Espace de travail sur ce poste.',
      'Les copies faites à la main restent telles quelles.',
    ]);
    const s = { keep: 3, rhythm: 'daily' as const, running: true, before: 0, oldest: null, newest: null, replacedBy: null, outside: 0, unreachable: 0, listFull: false };
    expect(erasedCopiesSentences({ at, scheduled: s, beforeUpdate: none, lastManual: null })[1]).toBe('Aucune sauvegarde programmée faite avant cette date n’est encore dans le dossier des sauvegardes.');
  });
  it('hors rotation : à effacer à la main', () => {
    const s = { keep: 1, rhythm: 'weekly' as const, running: true, before: 1, oldest: at, newest: at, replacedBy: null, outside: 1, unreachable: 0, listFull: false };
    expect(erasedCopiesSentences({ at, scheduled: s, beforeUpdate: none, lastManual: null })[1]).toMatch(/^1 sauvegarde programmée en garde une copie \(du 17\/12\/2026\) : la rotation ne les effacera pas/);
  });
  it('dossier injoignable et lecture seule : dits à part, sans date', () => {
    const s = { keep: 3, rhythm: 'daily' as const, running: true, before: 4, oldest: at, newest: at, replacedBy: '2026-12-19T11:00:00.000Z', outside: 1, unreachable: 2, listFull: false };
    expect(erasedCopiesSentences({ at, scheduled: s, beforeUpdate: none, lastManual: null })[1]).toBe(
      '4 sauvegardes programmées en gardent une copie (du 17/12/2026) : les sauvegardes automatiques seront remplacées d’ici le 19/12/2026 (garder les 3 dernières), si chaque sauvegarde programmée réussit d’ici là ; une d’elles ne sera pas effacée par la rotation (ancien dossier, mise à l’écart ou lecture seule) : effacez-la à la main si besoin ; 2 d’entre elles sont dans un dossier injoignable maintenant (clé débranchée ou dossier absent) : elles y sont peut-être encore, sans date de remplacement.',
    );
  });
});
