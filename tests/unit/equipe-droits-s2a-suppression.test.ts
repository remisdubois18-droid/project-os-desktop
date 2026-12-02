/**
 * EQUIPE-DROITS, S2a, point 2 — méthodes qui demandent la Suppression (D-275 ; D-276, réponse 3 : archiver = Suppression ;
 * conception § 2.2 ; cas 20 du § 7.2). Une liste du noyau, **pas** une quatrième nature : `catalog.ts` n'est pas touché.
 * Les listes attendues sont recopiées ici en clair : retirer une méthode de la liste du noyau fait échouer l'essai.
 */
import { describe, expect, it } from 'vitest';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import {
  PROFILE_DELETE_METHODS,
  PROFILE_KEPT_EDIT_METHODS,
  PROFILE_OUTSIDE_PROJECT_DELETE_METHODS,
  PROFILE_OUTSIDE_PROJECT_DELETE_SIBLINGS,
  PROFILE_WHOLE_PROJECT_METHODS,
  buildRules,
  profilePlaceOf,
  profileRightOf,
} from '../../src/core/access';

const RULES = buildRules(API_MODULE_PARAMS);
const placeOf = (m: string) => profilePlaceOf(m, RULES.get(m));

/** § 2.2, rubrique par rubrique (archiver compris, réponse 3 de D-276). */
const SECTION_2_2 = {
  elements: ['items.delete', 'items.restore', 'cardfile.remove', 'links.delete'],
  archiverElements: ['board.archiveCards', 'board.archiveColumnCards', 'board.restoreCards', 'board.archiveTemplate', 'board.restoreTemplate'],
  pilotage: ['report.remove', 'survey.remove', 'survey.removeResponse', 'board.removeColumn', 'label.remove'],
  archiverPilotage: [
    'analysis.archive', 'analysis.restore', 'communications.archive', 'board.archiveColumn', 'board.restoreColumn', 'rule.archive', 'rule.restore', 'automation.archiveButton',
    'automation.archiveRepeat', 'automation.restoreButton', 'automation.restoreRepeat',
  ],
  temps: ['timesheets.erasePerson'],
  reunions: ['meetings.removeAttachment'],
  documents: ['docReview.withdraw', 'documents.setArchived'],
  imports: ['imports.revert', 'connectors.archive'],
} as const;
const EXPECTED_DELETE = Object.values(SECTION_2_2).flat();
/** § 2.2, colonne « Reste une Modification (détail) », et les écritures de même nature relues au catalogue. */
const EXPECTED_KEPT_EDIT = [
  'checklist.remove', 'checklist.removeList', 'comment.remove', 'label.detach', 'automation.markUndone', 'assistantFill.undo', 'assistantFill.fill', 'timesheets.unapprove',
  'meetings.removeAgendaPoint', 'meetings.removeParticipant', 'meetings.restoreAttachmentFile', 'recordings.abortCapture', 'recordingShares.stop', 'recordingShares.purge',
  // S2c-2c, point B : accord et reprise de capture gardées en Modification (décision 2 de la coordination, moment C de S2c-2b).
  'recordings.recordConsent', 'recordings.recoverCapture',
  'imports.mappings.delete', 'people.unmerge',
];
const CASE_20 = ['methods.archiveDraft', 'boardmodel.archive', 'portfolio.archiveCriterion', 'documents.discardTemplateDraft', 'people.remove'];
// S2b, point 2 : `people.merge` rejoint les sœurs du cas 20 (avant : trois sœurs).
const CASE_20_SIBLINGS = ['methods.deleteDraft', 'methods.restoreDraft', 'boardmodel.restore', 'people.merge'];

describe('S2a, point 2 : liste des méthodes de Suppression', () => {
  it('la liste du noyau est exactement celle du § 2.2 (trente et une méthodes), sans doublon', () => {
    expect(EXPECTED_DELETE).toHaveLength(31);
    expect([...PROFILE_DELETE_METHODS].sort()).toEqual([...EXPECTED_DELETE].sort());
    expect(new Set(PROFILE_DELETE_METHODS).size).toBe(PROFILE_DELETE_METHODS.length);
  });

  it('chaque méthode du § 2.2 demande la Suppression, une par une ; chacune est une écriture du catalogue placée dans un projet', () => {
    for (const m of EXPECTED_DELETE) {
      expect(RULES.get(m)?.nature, `${m} au catalogue`).toBe('write');
      expect(RULES.get(m)?.status, m).toBe('precise');
      expect(profileRightOf(m), m).toBe('delete');
      expect(['rubric', 'element', 'all-elements'], m).toContain(placeOf(m).kind);
    }
  });

  it('places : la rubrique de chaque méthode du § 2.2', () => {
    for (const m of SECTION_2_2.elements.filter((x) => x !== 'links.delete')) expect(placeOf(m), m).toEqual({ kind: 'element' });
    expect(placeOf('links.delete')).toEqual({ kind: 'all-elements' });
    // Archiver des cartes : toutes les rubriques d'éléments (cible sans type) ; un modèle de carte porte son type.
    for (const m of ['board.archiveCards', 'board.archiveColumnCards', 'board.restoreCards']) expect(placeOf(m), m).toEqual({ kind: 'all-elements' });
    for (const m of ['board.archiveTemplate', 'board.restoreTemplate']) expect(placeOf(m), m).toEqual({ kind: 'element' });
    for (const m of [...SECTION_2_2.pilotage, ...SECTION_2_2.archiverPilotage]) expect(placeOf(m), m).toEqual({ kind: 'rubric', rubric: 'pilotage', line: 'projet' });
    expect(placeOf('timesheets.erasePerson')).toEqual({ kind: 'rubric', rubric: 'temps', line: 'temps' });
    expect(placeOf('meetings.removeAttachment')).toEqual({ kind: 'rubric', rubric: 'reunions', line: 'reunions' });
    for (const m of SECTION_2_2.documents) expect(placeOf(m), m).toEqual({ kind: 'rubric', rubric: 'documents', line: 'documents' });
    for (const m of SECTION_2_2.imports) expect(placeOf(m), m).toEqual({ kind: 'all-elements' });
  });

  it('cas 20 : les cinq méthodes hors des projets, dans une liste à part ; leurs sœurs trouvées à la relecture, et `people.merge` (S2b)', () => {
    expect([...PROFILE_OUTSIDE_PROJECT_DELETE_METHODS]).toEqual(CASE_20);
    expect([...PROFILE_OUTSIDE_PROJECT_DELETE_SIBLINGS]).toEqual(CASE_20_SIBLINGS);
    for (const m of [...CASE_20, ...CASE_20_SIBLINGS]) {
      expect(RULES.get(m)?.nature, `${m} au catalogue`).toBe('write');
      expect(RULES.get(m)?.target, m).toEqual({ kind: 'workspace' });
      expect(profileRightOf(m), m).toBe('delete');
      expect(placeOf(m), m).toEqual({ kind: 'workspace' });
      expect(PROFILE_DELETE_METHODS as readonly string[], m).not.toContain(m);
    }
  });

  it('limite figée : `boardmodel.archive` et `boardmodel.restore` sont permises à tout compte actif par le catalogue (demande pour S3a)', () => {
    expect(RULES.get('boardmodel.archive')?.anyAccount).toBe(true);
    expect(RULES.get('boardmodel.restore')?.anyAccount).toBe(true);
    for (const m of [...CASE_20, ...CASE_20_SIBLINGS].filter((x) => !x.startsWith('boardmodel.'))) expect(RULES.get(m)?.anyAccount, m).toBeUndefined();
  });

  it('« reste une Modification » : liste fermée, sans recouvrement avec la Suppression', () => {
    expect([...PROFILE_KEPT_EDIT_METHODS].sort()).toEqual([...EXPECTED_KEPT_EDIT].sort());
    for (const m of EXPECTED_KEPT_EDIT) {
      expect(RULES.get(m)?.nature, `${m} au catalogue`).toBe('write');
      expect(profileRightOf(m), m).toBe('edit');
    }
  });

  it('toute autre méthode demande la Modification ; une méthode inconnue aussi (le droit ne donne jamais la place)', () => {
    const del = new Set<string>([...EXPECTED_DELETE, ...CASE_20, ...CASE_20_SIBLINGS]);
    for (const m of RULES.keys()) expect(profileRightOf(m), m).toBe(del.has(m) ? 'delete' : 'edit');
    expect(profileRightOf('inconnue.methode')).toBe('edit');
  });

  /** Écritures qui ne passent par aucun profil : toujours permises, administration, tout compte, projet entier, non tranchées. */
  const beyondProfiles = (m: string) => placeOf(m).kind === 'outside';

  it('toute écriture dont le libellé dit supprimer, retirer, archiver, effacer, abandonner, mettre de côté ou annuler est en Suppression, ou dans la liste fermée « reste Modification », ou hors de tout profil', () => {
    const WORDS = /supprim|retir|archiv|effac|abandon|de côté|annul/i;
    const stray: string[] = [];
    let seen = 0;
    for (const rule of RULES.values()) {
      if (rule.nature !== 'write' || !WORDS.test(rule.label)) continue;
      seen += 1;
      const inDelete = profileRightOf(rule.method) === 'delete';
      const kept = (PROFILE_KEPT_EDIT_METHODS as readonly string[]).includes(rule.method);
      if (inDelete === kept && !beyondProfiles(rule.method)) stray.push(`${rule.method} (« ${rule.label} »)`);
      if (inDelete && kept) stray.push(`${rule.method} : dans les deux listes`);
    }
    expect(stray).toEqual([]);
    expect(seen).toBeGreaterThan(50);
    // Hors de tout profil parmi elles, sans être d'administration ni toujours permises : les neuf gestes du projet entier, et deux réglages non tranchés.
    const outside = [...RULES.values()]
      .filter((r) => r.nature === 'write' && r.status !== 'always' && WORDS.test(r.label) && beyondProfiles(r.method) && profileRightOf(r.method) !== 'delete' && !(PROFILE_WHOLE_PROJECT_METHODS as readonly string[]).includes(r.method))
      .map((r) => r.method);
    expect(outside.sort()).toEqual(['connectors.m365Archive', 'workspace.forgetMount']);
  });

  it('faire revenir : toute écriture dont le libellé dit restaurer, remettre, rétablir, sortir des archives ou défaire est en Suppression, dans la liste fermée, ou hors de tout profil', () => {
    const WORDS = /restaur|remettre|rétabl|sortir .* des archives|défaire/i;
    const stray: string[] = [];
    let seen = 0;
    for (const rule of RULES.values()) {
      if (rule.nature !== 'write' || !WORDS.test(rule.label)) continue;
      seen += 1;
      const inDelete = profileRightOf(rule.method) === 'delete';
      const kept = (PROFILE_KEPT_EDIT_METHODS as readonly string[]).includes(rule.method);
      if (inDelete === kept && !beyondProfiles(rule.method)) stray.push(`${rule.method} (« ${rule.label} »)`);
    }
    expect(stray).toEqual([]);
    expect(seen).toBeGreaterThan(8);
  });

  it('aucune méthode de Suppression ne suit le droit d’une autre (`equivalentTo`) ; limite figée : le rejeu d’une version de document suit aussi « Archiver un document »', () => {
    for (const m of [...EXPECTED_DELETE, ...CASE_20, ...CASE_20_SIBLINGS]) expect(RULES.get(m)?.equivalentTo, m).toBeUndefined();
    const followers = [...RULES.values()].filter((r) => {
      const eq = r.equivalentTo === undefined ? [] : typeof r.equivalentTo === 'string' ? [r.equivalentTo] : r.equivalentTo;
      return eq.some((x) => profileRightOf(x) === 'delete');
    });
    expect(followers.map((r) => r.method)).toEqual(['documents.recordVersion']);
    expect(RULES.get('documents.recordVersion')?.equivalentTo).toEqual(['documents.generate', 'documents.importVersion', 'documents.syncExternal', 'documents.setArchived']);
  });
});
