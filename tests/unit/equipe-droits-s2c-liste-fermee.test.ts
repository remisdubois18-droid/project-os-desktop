/**
 * EQUIPE-DROITS, S2c, point 4 de la règle commune — **liste fermée** de ce qui reste une Modification. La constante du
 * noyau nomme toutes les écritures que la Modification ouvre, chacune « relue » (avec sa raison) ou « non relue ». Une
 * écriture ajoutée au catalogue et ouverte par la Modification fait tomber cet essai : elle est relue dans son service
 * (procédure G1a-D1), puis ajoutée avec sa raison. S3a ne part pas tant qu'il reste une ligne « non relue ».
 */
import { describe, expect, it } from 'vitest';
import { PROFILE_DELETE_METHODS, PROFILE_EDIT_METHODS, PROFILE_KEPT_EDIT_METHODS, profileRightOf } from '../../src/core/access';
import { RULES } from './equipe-droits-s2b-monde';
import { S2C1_PLACES, editOpenedWrites } from './equipe-droits-s2c-tirage';

/**
 * Lignes « non relues ». Au départ de S2c-1 : les 191. À sa fin : les 84 de S2c-2 (Réunions, Documents, Temps, hors des
 * projets, personnes, ses heures), et plus aucune dans les trois places de S2c-1. S2c-2b, place par place : 48 après
 * Réunions, 34 après Documents, 27 après Temps, 8 après « hors des projets », 2 après les personnes, **0** après « ses
 * heures » : plus aucune ligne « non relue ».
 */
const UNREAD = 0;
const UNREAD_IN_S2C1_PLACES = 0;

describe('S2c, point 4 : liste fermée des écritures ouvertes par la Modification', () => {
  const writes = editOpenedWrites();
  const listed = Object.keys(PROFILE_EDIT_METHODS);

  it('la liste fermée est exactement la liste tirée du code : rien de plus, rien de moins', () => {
    expect([...listed].sort()).toEqual(writes.map((w) => w.method));
  });

  it('chaque méthode nommée est une écriture du catalogue ; aucune ne demande la Suppression', () => {
    for (const m of listed) {
      expect(RULES.get(m)?.nature, `${m} au catalogue`).toBe('write');
      expect(profileRightOf(m), m).toBe('edit');
      expect(PROFILE_DELETE_METHODS as readonly string[], m).not.toContain(m);
    }
  });

  it('« relu » porte une raison écrite ; « non relu » vaut `null`', () => {
    for (const [m, reason] of Object.entries(PROFILE_EDIT_METHODS)) {
      if (reason === null) continue;
      expect(typeof reason, m).toBe('string');
      expect(reason.trim().length, m).toBeGreaterThan(20);
    }
  });

  it('nombre de « non relu » figé : S2c-2 le ramène à zéro', () => {
    const unread = listed.filter((m) => PROFILE_EDIT_METHODS[m] === null);
    expect(unread).toHaveLength(UNREAD);
    const place = new Map(writes.map((w) => [w.method, w.place]));
    expect(unread.filter((m) => S2C1_PLACES.has(place.get(m) ?? ''))).toHaveLength(UNREAD_IN_S2C1_PLACES);
  });

  it('les méthodes « reste une Modification » de S2a, quand la Modification les ouvre, sont dans la liste fermée', () => {
    const opened = new Set(writes.map((w) => w.method));
    for (const m of PROFILE_KEPT_EDIT_METHODS) if (opened.has(m)) expect(listed, m).toContain(m);
  });
});
