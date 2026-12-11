/**
 * EQUIPE-DROITS, S2b, point 6 — totaux du classement **figés** (mineur gardé de l'intégration de S2a) et treize écritures
 * refusées à tout profil (décision de la coordination : refus gardé jusqu'à une décision). Noyau pur : rien n'est branché.
 *
 * Un total qui bouge n'est pas une faute : c'est une méthode ajoutée, retirée ou déplacée au catalogue. L'essai tombe pour
 * que son classement soit **relu** (procédure G1a-D1), puis le nombre est corrigé ici, avec la méthode nommée au journal.
 */
import { describe, expect, it } from 'vitest';
import { BASE_PROFILES, PROFILE_ASSISTANT_HISTORY_READS, profilePlaceOf, type ProfilePlace } from '../../src/core/access';
import { ALPHA, BETA, RULES, TYPES, UNRESOLVED, WORKSPACE, can, entity, onAlpha, onProject, onWorkspace, typed } from './equipe-droits-s2b-monde';

const placeOf = (method: string): ProfilePlace => profilePlaceOf(method, RULES.get(method));
const keyOf = (p: ProfilePlace): string => (p.kind === 'rubric' ? `rubrique ${p.rubric}` : p.kind === 'outside' ? `hors rubriques (${p.reason})` : p.kind);

/** Les treize écritures que la conception ne range pas : refusées à tout profil (intégration de S2a). */
const THIRTEEN = [
  'connectors.m365Archive', 'connectors.m365Connect', 'connectors.m365Create', 'connectors.m365Disconnect', 'connectors.m365Test',
  'portfolio.setScore',
  'extensions.create', 'extensions.run', 'extensions.stop', 'extensions.panelAction',
  'providers.test', 'resources.setRate', 'documents.setFolder',
];

/** Tête de S2b (`b657b2932` et le point 2 : `people.merge` passe de « people-list » à « workspace »). */
// 677 et « toujours-permise » 96 : `backup.checkDirectory` (SAV-FINALISATION T-B, SAV-6b ; passage P-6 annoncé à EQUIPE-DROITS, CH-313).
// 678 et « administration » 117 : `connectors.rekeyLinks` (CF-FINALISATION T1, ligne `a(...)`, passage P-6 annoncé, CH-309 ; attente
// recalée par la coordination à l'intégration, CH-316).
// 681, « read » 203 et « rubrique documents » 17 : `documents.readNative`, `documents.exportNative` (lectures) et
// `documents.saveNativeVersion` (rubrique documents) (MANDAT-AUTONOMIE, Doc-A, D-288 ; attente recalée par la coordination, CH-328).
// 682 et « rubrique pilotage » 60 : l3-6 : `board.setStatusChoice` (MANDAT-AUTONOMIE, D-293 Q28 ; attente recalée par la coordination, CH-341).
// 683 et « rubrique reunions » 38 : r1-sources : `recordings.importTranscript` (MANDAT-AUTONOMIE, vague 6 ; attente recalée par la coordination, CH-345).
// 686, « administration » 118 et « rubrique reunions » 40 : vague 7 : s36a1 `backup.exportProjectDossier` (administration),
// r2-seance `meetings.logSession` et r3-micro `recordings.testMicrophone` (rubrique reunions) (MANDAT-AUTONOMIE ; attente
// recalée par la coordination, CH-350, CH-353, CH-354).
// 690, « read » 205 et « rubrique reunions » 42 : vague 7 bis : r3-avant `meetings.setAccess`, `meetings.savePrivateNotes`
// (rubrique reunions) et `meetings.privateNotes` (lecture), s36a2 `backup.verifyProjectDossier` (lecture) (MANDAT-AUTONOMIE ;
// attente recalée par la coordination, CH-358, CH-359).
// 693, « read » 207 et « administration » 119 : vague 9 : doc-f `documents.versionChanges`, `documents.exportOriginal` (lecture),
// x-b4 `backup.diagnoseDocuments` (administration) (MANDAT-AUTONOMIE ; attente recalée par la coordination, CH-372, CH-375).
const TOTAL = 693;
const EXPECTED: Record<string, number> = {
  read: 207,
  'people-names': 1,
  'rubrique pilotage': 60,
  'rubrique reunions': 42,
  'rubrique documents': 17,
  'rubrique temps': 8,
  element: 37,
  'all-elements': 41,
  'own-time': 2,
  'people-list': 6,
  workspace: 28,
  'hors rubriques (administration)': 119,
  'hors rubriques (toujours-permise)': 96,
  'hors rubriques (projet-entier)': 9,
  'hors rubriques (tout-compte)': 3,
  'hors rubriques (a-confirmer)': 17,
};

describe('S2b, point 6 : totaux du classement figés', () => {
  it('nombre de capacités par place (tête de S2b)', () => {
    const counts: Record<string, number> = {};
    for (const r of RULES.values()) {
      const k = keyOf(placeOf(r.method));
      counts[k] = (counts[k] ?? 0) + 1;
    }
    expect(counts).toEqual(EXPECTED);
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(RULES.size);
    expect(RULES.size).toBe(TOTAL);
    expect(counts.unclassified).toBeUndefined();
  });

  it('« à confirmer » : les treize écritures, et les quatre lectures de l’assistant ; rien d’autre', () => {
    const pending = [...RULES.values()].filter((r) => keyOf(placeOf(r.method)) === 'hors rubriques (a-confirmer)').map((r) => r.method);
    expect(pending.sort()).toEqual([...THIRTEEN, ...PROFILE_ASSISTANT_HISTORY_READS].sort());
    for (const m of THIRTEEN) expect(RULES.get(m)?.nature, m).toBe('write');
    for (const m of PROFILE_ASSISTANT_HISTORY_READS) expect(RULES.get(m)?.nature, m).toBe('read');
  });

  it('les treize écritures restent refusées à tout profil : sur un projet comme sur tout l’espace, « Suppression » partout comprise', () => {
    const targets = [onProject(ALPHA), entity(ALPHA), ...TYPES.map((t) => typed(ALPHA, t.key)), onProject(BETA), WORKSPACE, UNRESOLVED];
    for (const state of [onAlpha(BASE_PROFILES.write), onAlpha(BASE_PROFILES.delete), onWorkspace(BASE_PROFILES.write), onWorkspace(BASE_PROFILES.delete)]) {
      for (const m of THIRTEEN) for (const t of targets) expect(can(state, m, t), m).toBe(false);
    }
  });
});

