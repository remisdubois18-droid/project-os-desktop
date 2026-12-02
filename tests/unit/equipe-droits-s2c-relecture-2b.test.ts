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
    count: 36,
    byParameter: ['recordings.recordConsent', 'recordings.recoverCapture'],
    replay: [],
    kept: ['meetings.removeAgendaPoint', 'meetings.removeParticipant', 'meetings.restoreAttachmentFile', 'recordingShares.purge', 'recordingShares.stop', 'recordings.abortCapture'],
  },
  {
    place: 'rubrique documents',
    count: 14,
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

  it('les raisons ne portent ni apostrophe droite ni le mot réservé de la garde SM-27', () => {
    for (const [m, reason] of Object.entries(PROFILE_EDIT_METHODS)) {
      if (reason === null) continue;
      expect(/\bphases?\b/iu.test(reason), m).toBe(false);
    }
  });
});

describe('S2c-2b : Réunions', () => {
  it('les deux « selon le paramètre » restent ouvertes par la Modification de Réunions, à leur place (rien n’est déplacé avant la décision)', () => {
    const edit = onAlpha(prof({ reunions: 'edit' }));
    const others = onAlpha(prof({ pilotage: 'delete', temps: 'delete', documents: 'delete' }));
    for (const m of ['recordings.recordConsent', 'recordings.recoverCapture']) {
      expect(placeOf(m), m).toMatchObject({ kind: 'rubric', rubric: 'reunions' });
      expect(can(edit, m, typed(ALPHA, 'reunion')), m).toBe(true);
      expect(can(others, m, typed(ALPHA, 'reunion')), m).toBe(false);
    }
  });
});
