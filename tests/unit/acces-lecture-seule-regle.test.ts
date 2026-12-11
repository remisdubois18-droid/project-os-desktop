/**
 * Lecture seule d'un compte de portée partielle, règle pure (tranche `uc08-RO-1`, fiche `uc08-visibilite` v16 ; UC-08 M2,
 * UC-36 ; décisions D-UC08-2, Q-PART (a), Q-RO (b), Q-RO-IA (a), Q-DES-W (b)). Cas de la règle, cohérence de l'aperçu sur
 * tout le catalogue (énoncé unique) et classement fermé des écritures des réunions. Le catalogue est construit comme dans
 * les autres essais unitaires d'accès : `buildRules(API_MODULE_PARAMS)`.
 */
import { describe, expect, it } from 'vitest';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { buildRules, type CapabilityRule } from '../../src/core/access/catalog';
import type { CallTarget } from '../../src/core/access/targets';
import {
  ACCEPTANCES,
  ASSISTANT_PREFIXES,
  CALL_MEETING_METHODS,
  DESIGNATED_WRITES,
  EXTRACTION_SEND,
  MEETING_MODULE_METHODS,
  MEETING_NAMESPACE_REFUSED,
  MEETING_WRITES,
  PARTIAL_WRITE_MESSAGES,
  PASS_CLASSES,
  PUBLICATION_SERVICE_WRITE,
  explainPartial,
  partialWritePreview,
  partialWriteRefused,
  partialWriteRule,
  resolvesToMeeting,
  type CallMeeting,
  type PartialWriteCall,
  type PartialWriteOutcome,
  type PassClass,
} from '../../src/core/access/partial-write';

const RULES = buildRules(API_MODULE_PARAMS);
const MEETING_TYPES = new Set(['reunion', 'copil']);
const isMeetingType = (typeKey: string): boolean => MEETING_TYPES.has(typeKey);

/** Écriture de premier niveau, ni réunion ni désignation ni réunion d'appel. */
function call(method: string, extra: Partial<PartialWriteCall> = {}): PartialWriteCall {
  return {
    method,
    nature: 'write',
    always: false,
    topLevelMethod: method,
    nested: false,
    serviceWrite: false,
    targetIsMeeting: false,
    designatedAction: false,
    callMeeting: null,
    ...extra,
  };
}
const passes = (c: PartialWriteCall): PartialWriteOutcome => partialWriteRule(c);
const refusedAs = (c: PartialWriteCall): string | null => partialWriteRefused(c)?.refusalClass ?? null;

describe('uc08-RO-1 — listes fermées (traduction des décisions)', () => {
  it('chaque liste a exactement les méthodes que la fiche nomme', () => {
    expect([...ACCEPTANCES].sort()).toEqual(['meetings.acceptProposal', 'proposals.accept']);
    expect([...DESIGNATED_WRITES].sort()).toEqual(['items.transition', 'items.update']);
    expect([...CALL_MEETING_METHODS]).toEqual(['recordingShares.publishProposals']);
    expect(EXTRACTION_SEND).toEqual({ method: 'providers.run', topLevelMethod: 'recordings.extractActions' });
    expect(PUBLICATION_SERVICE_WRITE).toEqual({ method: 'proposals.create', topLevelMethod: 'recordingShares.publishProposals' });
    expect(MEETING_NAMESPACE_REFUSED.size).toBe(0);
    expect([...ASSISTANT_PREFIXES]).toEqual(['providers.', 'assistantProposals.']);
    expect([...MEETING_WRITES].sort()).toEqual(
      [
        'items.create', 'items.update', 'items.transition', 'items.delete', 'items.restore', 'proposals.create', 'proposals.reject',
        'meetings.schedule', 'meetings.setMeetingType', 'meetings.updateNotes', 'meetings.addAgendaPoint', 'meetings.updateAgendaPoint',
        'meetings.moveAgendaPoint', 'meetings.removeAgendaPoint', 'meetings.addParticipant', 'meetings.updateParticipant',
        'meetings.removeParticipant', 'meetings.addAttachment', 'meetings.removeAttachment', 'meetings.restoreAttachmentFile',
        'meetings.createProposal', 'meetings.rejectProposal', 'meetings.generateMinutes', 'meetings.setMinutesMode', 'meetings.setSpokenMark', 'meetings.saveMinutesDraft', 'meetings.publishMinutes',
        'recordings.startCapture', 'recordings.appendCapture', 'recordings.pauseCapture', 'recordings.resumeCapture', 'recordings.stopCapture',
        'recordings.abortCapture', 'recordings.recoverCapture', 'recordings.recordConsent', 'recordings.importAudio', 'recordings.transcribe',
        'recordings.extractActions', 'recordings.correctTranscript', 'recordings.importTranscript', 'meetings.logSession', 'recordings.testMicrophone',
        'meetings.setAccess', 'meetings.savePrivateNotes',
      ].sort(),
    );
    expect(MEETING_WRITES.size).toBe(44);
    expect([...MEETING_MODULE_METHODS].sort()).toEqual(
      [
        'meetings.updateAgendaPoint', 'meetings.moveAgendaPoint', 'meetings.removeAgendaPoint', 'meetings.updateParticipant',
        'meetings.removeParticipant', 'meetings.removeAttachment', 'meetings.restoreAttachmentFile', 'meetings.rejectProposal',
      ].sort(),
    );
  });
});

describe('uc08-RO-1 — cas de la règle', () => {
  it('lecture et méthode toujours permise : aucun refus', () => {
    expect(passes(call('meetings.get', { nature: 'read' }))).toEqual({ pass: 'not_write' });
    expect(passes(call('links.create', { nature: 'read' }))).toEqual({ pass: 'not_write' });
    expect(passes(call('profile.update', { always: true }))).toEqual({ pass: 'not_write' });
    expect(partialWriteRefused(call('proposals.accept', { always: true }))).toBeNull();
  });

  it('toute acceptation est refusée, réunion comprise (Q-RO (b))', () => {
    for (const extra of [{}, { targetIsMeeting: true }, { designatedAction: true }, { targetIsMeeting: true, designatedAction: true }]) {
      expect(partialWriteRefused(call('meetings.acceptProposal', extra))).toEqual({
        refusalClass: 'acceptance',
        message: PARTIAL_WRITE_MESSAGES.acceptance,
      });
      expect(refusedAs(call('proposals.accept', extra))).toBe('acceptance');
    }
    expect(PARTIAL_WRITE_MESSAGES.acceptance).toMatch(/accepter une proposition demande de lire tout le projet\.$/);
  });

  it('action désignée : modifier et changer l’état seulement (Q-DES-W (b))', () => {
    expect(passes(call('items.update', { designatedAction: true }))).toEqual({ pass: 'designated' });
    expect(passes(call('items.transition', { designatedAction: true }))).toEqual({ pass: 'designated' });
    for (const method of ['items.delete', 'items.restore', 'proposals.create', 'links.create', 'documents.importVersion']) {
      expect(partialWriteRefused(call(method, { designatedAction: true }))).toEqual({
        refusalClass: 'designated',
        message: PARTIAL_WRITE_MESSAGES.designated,
      });
    }
    // Création : sans objet enregistré, aucune désignation (I-k).
    expect(refusedAs(call('items.create'))).toBe('read_only');
    // Sans désignation, une action n'est qu'en lecture.
    expect(refusedAs(call('items.update'))).toBe('read_only');
    expect(refusedAs(call('items.transition'))).toBe('read_only');
  });

  it('écritures de sa réunion gardées, liste fermée (Q-RO (b))', () => {
    for (const method of ['meetings.updateNotes', 'proposals.reject', 'items.delete', 'items.create', 'meetings.schedule', 'recordings.transcribe']) {
      expect(passes(call(method, { targetIsMeeting: true }))).toEqual({ pass: 'meeting' });
      expect(refusedAs(call(method))).toBe('read_only');
    }
    for (const method of ['documents.importVersion', 'links.delete', 'connectors.run']) {
      expect(refusedAs(call(method, { targetIsMeeting: true }))).toBe('read_only');
    }
  });

  it('rejet d’une proposition de réunion : réunion rendue par le module (M9)', () => {
    const untyped: CallTarget = { projectId: 'p1', objectId: 'prop-1' };
    expect(resolvesToMeeting({ method: 'meetings.rejectProposal', target: untyped, moduleObjectTypeKey: 'reunion' }, isMeetingType)).toBe(true);
    expect(passes(call('meetings.rejectProposal', { targetIsMeeting: true }))).toEqual({ pass: 'meeting' });
    // Même réponse du module pour une méthode hors MEETING_MODULE_METHODS : elle ne compte pas.
    expect(resolvesToMeeting({ method: 'links.delete', target: untyped, moduleObjectTypeKey: 'reunion' }, isMeetingType)).toBe(false);
    // Sans réponse du module : pas une réunion, rejet refusé.
    expect(resolvesToMeeting({ method: 'meetings.rejectProposal', target: untyped, moduleObjectTypeKey: null }, isMeetingType)).toBe(false);
    expect(refusedAs(call('meetings.rejectProposal', { targetIsMeeting: false }))).toBe('read_only');
    // Réponse du module d'un type qui n'est pas une réunion.
    expect(resolvesToMeeting({ method: 'meetings.rejectProposal', target: untyped, moduleObjectTypeKey: 'action' }, isMeetingType)).toBe(false);
  });

  it('assistant : seul l’envoi de l’extraction passe (Q-RO-IA (a))', () => {
    expect(passes(call('providers.run', { nested: true, topLevelMethod: 'recordings.extractActions' }))).toEqual({ pass: 'extraction' });
    // Premier niveau, avec ou sans réunion source (aucun paramètre lu) et même sur une réunion.
    expect(partialWriteRefused(call('providers.run'))).toEqual({ refusalClass: 'assistant', message: PARTIAL_WRITE_MESSAGES.assistant });
    expect(refusedAs(call('providers.run', { targetIsMeeting: true }))).toBe('assistant');
    expect(refusedAs(call('providers.run', { topLevelMethod: 'recordings.extractActions', nested: false }))).toBe('assistant');
    expect(refusedAs(call('providers.run', { nested: true, topLevelMethod: 'imports.execute' }))).toBe('assistant');
    // Noms prévus par la T0 des assistants (absents du catalogue à la tête de RO-1).
    expect(refusedAs(call('providers.ask'))).toBe('assistant');
    expect(refusedAs(call('assistantProposals.publish'))).toBe('assistant');
    expect(refusedAs(call('providers.ask', { nested: true, topLevelMethod: 'recordings.extractActions' }))).toBe('assistant');
  });

  it('publication d’une extraction de sa réunion : réunion de l’appel, méthodes de CALL_MEETING_METHODS seulement', () => {
    for (const callMeeting of ['writable', 'unverifiable'] as const) {
      expect(passes(call('recordingShares.publishProposals', { callMeeting }))).toEqual({ pass: 'publication' });
    }
    for (const callMeeting of ['not_writable', null] as const) {
      expect(refusedAs(call('recordingShares.publishProposals', { callMeeting }))).toBe('read_only');
    }
    // Hors CALL_MEETING_METHODS, la réunion de l'appel ne compte pas (état de RO-1 ; Q-RO-SH ouverte, réponse attendue par RO-2).
    for (const method of ['recordingShares.stop', 'recordingShares.purge', 'recordingShares.preview', 'recordingShares.publish', 'recordingShares.requestGrant']) {
      expect(refusedAs(call(method, { callMeeting: 'writable' }))).toBe('read_only');
    }
    const service = { serviceWrite: true, nested: true };
    expect(passes(call('proposals.create', { ...service, topLevelMethod: 'recordingShares.publishProposals' }))).toEqual({ pass: 'publication' });
    expect(refusedAs(call('proposals.create', { ...service, topLevelMethod: 'imports.execute' }))).toBe('read_only');
    expect(refusedAs(call('proposals.create', { ...service, topLevelMethod: 'providers.run' }))).toBe('read_only');
    expect(refusedAs(call('proposals.create', { serviceWrite: false, nested: true, topLevelMethod: 'recordingShares.publishProposals' }))).toBe('read_only');
    expect(refusedAs(call('links.create', { ...service, topLevelMethod: 'recordingShares.publishProposals' }))).toBe('read_only');
  });

  it('méthode précisée visant le projet, absente des listes : refusée', () => {
    for (const method of ['links.create', 'links.delete', 'connectors.run', 'documents.importVersion', 'imports.execute']) {
      expect(RULES.get(method)?.status).toBe('precise');
      expect(partialWriteRefused(call(method))).toEqual({ refusalClass: 'read_only', message: PARTIAL_WRITE_MESSAGES.read_only });
    }
  });

  it('administration et écriture du projet visant le projet : refusées (D-UC08-2, « lecture seule partout »)', () => {
    for (const method of ['connectors.setSecret', 'access.assign']) {
      expect(RULES.get(method)).toMatchObject({ nature: 'admin', status: 'precise' });
      expect(partialWriteRule(call(method, { nature: 'admin' }))).toEqual({
        refusal: { refusalClass: 'read_only', message: PARTIAL_WRITE_MESSAGES.read_only },
      });
    }
    expect(RULES.get('projects.update')).toMatchObject({ nature: 'write', status: 'precise' });
    expect(partialWriteRule(call('projects.update'))).toEqual({
      refusal: { refusalClass: 'read_only', message: PARTIAL_WRITE_MESSAGES.read_only },
    });
    // Toute administration du prédicat, telle que le catalogue la décrit : refusée, sur une réunion comme ailleurs.
    const admins = [...RULES.values()].filter((r) => r.nature === 'admin' && r.status !== 'always' && r.target.kind !== 'workspace');
    expect(admins.map((r) => r.method)).toEqual(expect.arrayContaining(['access.assign', 'access.unassign', 'connectors.setSecret']));
    for (const rule of admins) {
      const expected = ASSISTANT_PREFIXES.some((p) => rule.method.startsWith(p)) ? 'assistant' : 'read_only';
      for (const targetIsMeeting of [false, true]) {
        expect([rule.method, refusedAs(call(rule.method, { nature: 'admin', targetIsMeeting }))]).toEqual([rule.method, expected]);
      }
      expect([rule.method, partialWritePreview(rule)?.decision]).toEqual([rule.method, 'denied']);
    }
  });

  it('textes des refus, mot pour mot (fiche §3, RO-1, règle 8 ; R-21, R-51)', () => {
    expect(PARTIAL_WRITE_MESSAGES.read_only).toBe('Lecture seule : votre compte ne lit qu’une partie de ce projet.');
    expect(PARTIAL_WRITE_MESSAGES.acceptance).toBe(
      'Lecture seule : votre compte ne lit qu’une partie de ce projet ; accepter une proposition demande de lire tout le projet.',
    );
    expect(PARTIAL_WRITE_MESSAGES.designated).toBe(
      'Sur une action où vous êtes désigné·e, votre compte, qui ne lit qu’une partie de ce projet, peut en modifier les champs et en changer l’état, mais ni la supprimer ni créer d’élément.',
    );
    expect(PARTIAL_WRITE_MESSAGES.assistant).toBe(
      'Lecture seule : votre compte ne lit qu’une partie de ce projet ; seule l’extraction des actions de la transcription de votre réunion vous est permise auprès de l’assistant.',
    );
    expect(Object.keys(PARTIAL_WRITE_MESSAGES).sort()).toEqual(['acceptance', 'assistant', 'designated', 'read_only']);
  });

  it('resolvesToMeeting : cible typée, création, cible sans type, espace', () => {
    const typed = (typeKey: string): CallTarget => ({ projectId: 'p1', typeKey, objectId: 'o1' });
    expect(resolvesToMeeting({ method: 'items.update', target: typed('reunion'), moduleObjectTypeKey: null }, isMeetingType)).toBe(true);
    expect(resolvesToMeeting({ method: 'meetings.updateAgendaPoint', target: typed('copil'), moduleObjectTypeKey: null }, isMeetingType)).toBe(true);
    expect(resolvesToMeeting({ method: 'items.update', target: typed('action'), moduleObjectTypeKey: null }, isMeetingType)).toBe(false);
    // La réponse du module ne retype pas une cible déjà typée d'un autre type pour une méthode hors liste.
    expect(resolvesToMeeting({ method: 'items.update', target: typed('action'), moduleObjectTypeKey: 'reunion' }, isMeetingType)).toBe(false);
    expect(resolvesToMeeting({ method: 'links.delete', target: { projectId: 'p1', objectId: 'x' }, moduleObjectTypeKey: null }, isMeetingType)).toBe(false);
    expect(resolvesToMeeting({ method: 'items.create', target: { projectId: null }, moduleObjectTypeKey: null }, isMeetingType)).toBe(false);
    // Création : la source déclarée par le client n'est jamais lue. Les paramètres bruts, `sourceKind`, `sourceId` et
    // `sourceItemId` compris, sont passés tels quels comme cible : une lecture de l'un d'eux changerait la réponse.
    for (const sourceKind of [undefined, 'meeting', 'import', 'assistant']) {
      for (const [typeKey, expected] of [['reunion', true], ['action', false]] as const) {
        const params = { projectId: 'p1', typeKey, title: 'Copil', sourceKind, sourceId: 'reunion-1', sourceItemId: 'reunion-1' };
        const target: CallTarget = params;
        expect(resolvesToMeeting({ method: 'items.create', target, moduleObjectTypeKey: null }, isMeetingType)).toBe(expected);
      }
    }
  });

  it('aperçu : exemples (défaut majeur 2 de la relecture v15)', () => {
    const preview = (method: string) => partialWritePreview(RULES.get(method)!);
    for (const method of ['links.create', 'links.delete', 'connectors.run', 'documents.importVersion', 'recordingShares.stop']) {
      expect(preview(method)).toEqual({ decision: 'denied', classes: [], explanation: PARTIAL_WRITE_MESSAGES.read_only });
    }
    expect(preview('proposals.accept')).toEqual({ decision: 'denied', classes: [], explanation: PARTIAL_WRITE_MESSAGES.acceptance });
    expect(preview('meetings.acceptProposal')?.decision).toBe('denied');
    expect(preview('items.update')).toEqual({
      decision: 'partial',
      classes: ['designated', 'meeting'],
      explanation:
        'Lecture seule : votre compte ne lit qu’une partie de ce projet ; permise seulement sur les actions où vous êtes désigné·e (modifier, changer l’état) et sur les réunions.',
    });
    expect(preview('meetings.updateNotes')).toMatchObject({ decision: 'partial', classes: ['meeting'] });
    expect(preview('providers.run')).toMatchObject({ decision: 'partial', classes: ['extraction'] });
    expect(preview('recordingShares.publishProposals')).toMatchObject({ decision: 'partial', classes: ['publication'] });
    expect(preview('proposals.create')).toMatchObject({ decision: 'partial', classes: ['meeting', 'publication'] });
    // Hors du prédicat : lecture, toujours permise, cible de l'espace.
    expect(preview('meetings.get')).toBeNull();
    expect(preview('profile.update')).toBeNull();
    expect(preview('providers.test')).toBeNull();
  });
});

/* ------------------------------------------------------------------ Cohérence et classement */

const CALL_MEETINGS: CallMeeting[] = ['writable', 'not_writable', 'unverifiable', null];
const TOP_LEVELS: (string | null)[] = [null, 'recordings.extractActions', 'recordingShares.publishProposals', 'imports.execute'];
const inPredicate = (rule: CapabilityRule): boolean =>
  (rule.nature === 'write' || rule.nature === 'admin') && rule.status !== 'always' && rule.target.kind !== 'workspace';

/**
 * E(R) : tout ce par quoi la règle laisse passer un appel de la méthode, sur toutes les combinaisons, `not_write` compris
 * (la fiche compte `not_write` parmi les passages : une capacité du prédicat qui passerait par là serait ouverte au compte
 * partiel alors que l'aperçu la dit refusée).
 */
function enumeratedPasses(rule: CapabilityRule): Set<PassClass | 'not_write'> {
  const seen = new Set<PassClass | 'not_write'>();
  for (const targetIsMeeting of [false, true])
    for (const designatedAction of [false, true])
      for (const callMeeting of CALL_MEETINGS)
        for (const nested of [false, true])
          for (const serviceWrite of [false, true])
            for (const topLevelMethod of TOP_LEVELS) {
              const outcome = partialWriteRule({
                method: rule.method,
                nature: rule.nature,
                always: rule.status === 'always',
                topLevelMethod,
                nested,
                serviceWrite,
                targetIsMeeting,
                designatedAction,
                callMeeting,
              });
              if ('pass' in outcome) seen.add(outcome.pass);
            }
  return seen;
}

/** Classes de E(R), dans l'ordre d'énoncé (sans `not_write`). */
function enumeratedClasses(rule: CapabilityRule): PassClass[] {
  const seen = enumeratedPasses(rule);
  return PASS_CLASSES.filter((c) => seen.has(c));
}

describe('uc08-RO-1 — cohérence de l’aperçu sur tout le catalogue (énoncé unique)', () => {
  it('l’aperçu dit exactement ce que la règle laisse passer, capacité par capacité', () => {
    const incoherent: string[] = [];
    let checked = 0;
    for (const rule of RULES.values()) {
      const preview = partialWritePreview(rule);
      if (!inPredicate(rule)) {
        if (preview !== null) incoherent.push(`${rule.method} : aperçu hors prédicat`);
        continue;
      }
      checked++;
      // Une capacité du prédicat n'est jamais « pas une écriture » : passer par `not_write` l'ouvrirait sans le dire.
      if (enumeratedPasses(rule).has('not_write')) {
        incoherent.push(`${rule.method} : passe comme not_write (${rule.nature}), aperçu ${preview?.decision ?? 'absent'}`);
        continue;
      }
      const e = enumeratedClasses(rule);
      const expected =
        e.length === 0
          ? { decision: 'denied', classes: [] }
          : { decision: 'partial', classes: e, explanation: explainPartial(e) };
      if (!preview) incoherent.push(`${rule.method} : aperçu absent`);
      else if (preview.decision !== expected.decision || preview.classes.join() !== expected.classes.join()) {
        incoherent.push(`${rule.method} : aperçu ${preview.decision}[${preview.classes.join('+')}], règle ${expected.decision}[${e.join('+')}]`);
      } else if (expected.decision === 'partial' && preview.explanation !== expected.explanation) {
        incoherent.push(`${rule.method} : explication`);
      }
    }
    expect(incoherent).toEqual([]);
    expect(checked).toBeGreaterThan(50);
  });

  it('chaque classe est atteinte par au moins une capacité du catalogue', () => {
    const reached = new Set<PassClass>();
    for (const rule of RULES.values()) if (inPredicate(rule)) for (const c of enumeratedClasses(rule)) reached.add(c);
    expect([...reached].sort()).toEqual([...PASS_CLASSES].sort());
  });
});

describe('uc08-RO-1 — classement fermé des écritures des réunions', () => {
  const meetingNamespace = [...RULES.values()].filter((r) => inPredicate(r) && /^(meetings|recordings)\./.test(r.method));

  it('toute écriture meetings.* ou recordings.* visant un projet est classée', () => {
    expect(meetingNamespace.length).toBeGreaterThan(0);
    const unclassified = meetingNamespace
      .map((r) => r.method)
      .filter((m) => !MEETING_WRITES.has(m) && !ACCEPTANCES.has(m) && !MEETING_NAMESPACE_REFUSED.has(m));
    expect(unclassified).toEqual([]);
  });

  it('chaque méthode des listes existe au catalogue', () => {
    const listed = [
      ...MEETING_WRITES,
      ...ACCEPTANCES,
      ...DESIGNATED_WRITES,
      ...MEETING_MODULE_METHODS,
      ...CALL_MEETING_METHODS,
      ...MEETING_NAMESPACE_REFUSED,
      EXTRACTION_SEND.method,
      EXTRACTION_SEND.topLevelMethod,
      PUBLICATION_SERVICE_WRITE.method,
      PUBLICATION_SERVICE_WRITE.topLevelMethod,
    ];
    expect(listed.filter((m) => !RULES.has(m))).toEqual([]);
  });

  it('chaque écriture de réunion a une règle de cible qui peut nommer une réunion', () => {
    const allowed = new Set(['item', 'entity', 'moduleEntity', 'newItem', 'proposal', 'firstOf']);
    expect([...MEETING_WRITES].filter((m) => !allowed.has(RULES.get(m)?.target.kind ?? ''))).toEqual([]);
  });

  it('MEETING_MODULE_METHODS : exactement les méthodes meetings.* de MEETING_WRITES de règle entity ou moduleEntity', () => {
    const expected = [...MEETING_WRITES].filter((m) => {
      const kind = RULES.get(m)?.target.kind;
      return m.startsWith('meetings.') && (kind === 'entity' || kind === 'moduleEntity');
    });
    expect([...MEETING_MODULE_METHODS].sort()).toEqual(expected.sort());
  });

  it('les acceptations n’ont aucun élément commun avec MEETING_WRITES ni avec DESIGNATED_WRITES', () => {
    expect([...ACCEPTANCES].filter((m) => MEETING_WRITES.has(m))).toEqual([]);
    expect([...ACCEPTANCES].filter((m) => DESIGNATED_WRITES.has(m))).toEqual([]);
  });

  it('les écritures refusées en le disant n’ont aucun élément commun avec MEETING_WRITES ni avec ACCEPTANCES', () => {
    expect([...MEETING_NAMESPACE_REFUSED].filter((m) => MEETING_WRITES.has(m) || ACCEPTANCES.has(m))).toEqual([]);
  });
});
