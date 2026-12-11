/**
 * EQUIPE-DROITS, S2c-2b, points 2 et 3 de la règle commune — résultat de la relecture « corps par corps » des écritures
 * des places de S2c-2 : Réunions, Documents, Temps, hors des projets, personnes, ses heures (84). Noyau pur.
 *
 * Critère borné de R1 : « à confirmer » ne vaut que si une chose entière est effacée ou écrasée et qu'une autre prend sa
 * place sans retour. Une méthode « selon le paramètre » trouvée ici reste à sa place : sa fonction est proposée (demande),
 * pas codée. Les verdicts sont recopiés en clair, place par place.
 */
import { describe, expect, it } from 'vitest';
import { PROFILE_DELETE_METHODS, PROFILE_EDIT_METHODS, PROFILE_KEPT_EDIT_METHODS, PROFILE_PENDING_EDIT_METHODS, profilePlaceOf, profileRightOf } from '../../src/core/access';
import { ALPHA, RULES, can, onAlpha, prof, typed } from './equipe-droits-s2b-monde';
import { editOpenedWrites } from './equipe-droits-s2c-tirage';

const placeOf = (m: string) => profilePlaceOf(m, RULES.get(m));
const writes = editOpenedWrites();
const inPlace = (place: string) => writes.filter((w) => w.place === place).map((w) => w.method);
const marked = (methods: readonly string[], prefix: string) => methods.filter((m) => PROFILE_EDIT_METHODS[m]?.startsWith(prefix)).sort();
const keptIn = (methods: readonly string[]) => (PROFILE_KEPT_EDIT_METHODS as readonly string[]).filter((m) => methods.includes(m)).sort();

/** Verdicts d'une place : nombre d'écritures, « selon le paramètre », « rejeu », « reste une Modification » de S2a relues. */
interface PlaceVerdicts {
  place: string;
  count: number;
  byParameter: string[];
  replay: string[];
  kept: string[];
}

const PLACES: PlaceVerdicts[] = [
  {
    place: 'rubrique reunions',
    count: 41,
    byParameter: [],
    replay: [],
    kept: ['meetings.removeAgendaPoint', 'meetings.removeParticipant', 'meetings.restoreAttachmentFile', 'recordingShares.purge', 'recordingShares.stop', 'recordings.abortCapture', 'recordings.recordConsent', 'recordings.recoverCapture'],
  },
  {
    place: 'rubrique documents',
    // 15 depuis `documents.saveNativeVersion` (MANDAT-AUTONOMIE, Doc-A, D-288 ; raison écrite dans profiles.ts ; attente recalée par la coordination, CH-328).
    count: 15,
    byParameter: [],
    replay: ['documents.recordCreation', 'documents.recordVersion'],
    kept: [],
  },
  {
    place: 'rubrique temps',
    count: 7,
    byParameter: ['timesheets.setFor'],
    replay: [],
    kept: ['timesheets.unapprove'],
  },
  {
    place: 'workspace',
    count: 19,
    byParameter: ['documents.updateTemplate'],
    replay: ['documents.recordTemplate', 'documents.recordTemplateVersion', 'packs.record'],
    kept: [],
  },
  {
    place: 'people-list',
    count: 6,
    byParameter: [],
    replay: [],
    kept: ['people.unmerge'],
  },
  {
    place: 'own-time',
    count: 2,
    byParameter: [],
    replay: [],
    kept: [],
  },
];

describe('S2c-2b, point 2 : verdicts de la relecture, place par place', () => {
  for (const v of PLACES) {
    const mine = inPlace(v.place);

    it(`${v.place} : ${v.count} écritures, toutes relues avec leur raison, aucune passée en Suppression`, () => {
      expect(mine).toHaveLength(v.count);
      for (const m of mine) {
        expect(typeof PROFILE_EDIT_METHODS[m], m).toBe('string');
        expect(profileRightOf(m), m).toBe('edit');
      }
    });

    it(`${v.place} : « selon le paramètre » et « rejeu », restées à leur place, la raison le dit`, () => {
      expect(marked(mine, 'SELON LE PARAMÈTRE')).toEqual(v.byParameter);
      expect(marked(mine, 'REJEU')).toEqual(v.replay);
    });

    it(`${v.place} : les méthodes « reste une Modification » de S2a relues ici gardent leur verdict`, () => {
      expect(keptIn(mine)).toEqual(v.kept);
    });
  }

  it('aucune écriture « à confirmer » ; la liste du § 2.2 garde ses trente et une méthodes', () => {
    expect(Object.keys(PROFILE_PENDING_EDIT_METHODS)).toEqual([]);
    expect(PROFILE_DELETE_METHODS).toHaveLength(31);
  });

  it('les raisons ne portent pas le mot réservé de la garde SM-27', () => {
    for (const [m, reason] of Object.entries(PROFILE_EDIT_METHODS)) {
      if (reason === null) continue;
      expect(/\bphases?\b/iu.test(reason), m).toBe(false);
    }
  });
});

describe('S2c-2c, point B : accord et reprise de capture, gardées en Modification', () => {
  /** Fin exacte de la raison (décision 2 de la coordination au moment C de S2c-2b), recopiée en clair. */
  const ENDING: Record<string, string> = {
    'recordings.recordConsent': 'Reste une Modification : suite de R-31 (M3-M-1), un refus ou un retrait d’accord termine les captures ouvertes et retire leur partiel.',
    'recordings.recoverCapture': 'Reste une Modification : abandon d’une capture interrompue, de même nature que `recordings.abortCapture` (§ 2.2, détail).',
  };

  it('les deux sont dans `PROFILE_KEPT_EDIT_METHODS`, après `recordings.abortCapture`, et demandent la Modification', () => {
    const kept = PROFILE_KEPT_EDIT_METHODS as readonly string[];
    const at = kept.indexOf('recordings.abortCapture');
    expect(at).toBeGreaterThanOrEqual(0);
    expect(kept.slice(at + 1, at + 3)).toEqual(['recordings.recordConsent', 'recordings.recoverCapture']);
    for (const m of Object.keys(ENDING)) expect(profileRightOf(m), m).toBe('edit');
  });

  it('leur raison garde la description du corps (fichier et lignes), n’est plus « selon le paramètre » et finit par la raison décidée', () => {
    for (const [m, ending] of Object.entries(ENDING)) {
      const reason = PROFILE_EDIT_METHODS[m]!;
      expect(reason.includes('SELON LE PARAMÈTRE'), m).toBe(false);
      expect(reason.includes('fonction proposée'), m).toBe(false);
      expect(reason.startsWith('recordings/service.ts l. '), m).toBe(true);
      expect(reason.endsWith(` ${ending}`), m).toBe(true);
    }
    expect(PROFILE_EDIT_METHODS['recordings.recordConsent']).toContain('`endCapturesOf` l. 1067-1076');
    expect(PROFILE_EDIT_METHODS['recordings.recoverCapture']).toContain('`keep: false` retire sans retour le fichier partiel d’une capture interrompue (l. 985-992)');
  });
});

describe('S2c-2b : Réunions', () => {
  it('les deux méthodes d’accord et de reprise de capture, gardées en Modification, restent ouvertes par la Modification de Réunions seule', () => {
    const edit = onAlpha(prof({ reunions: 'edit' }));
    const others = onAlpha(prof({ pilotage: 'delete', temps: 'delete', documents: 'delete' }));
    for (const m of ['recordings.recordConsent', 'recordings.recoverCapture']) {
      expect(placeOf(m), m).toMatchObject({ kind: 'rubric', rubric: 'reunions' });
      expect(can(edit, m, typed(ALPHA, 'reunion')), m).toBe(true);
      expect(can(others, m, typed(ALPHA, 'reunion')), m).toBe(false);
    }
  });
});
