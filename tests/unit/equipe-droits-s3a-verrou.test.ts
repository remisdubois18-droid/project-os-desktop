/**
 * EQUIPE-DROITS, S3a-1a — rôle système « Partage : Suppression » : constante à part et prédicat du verrou (noyau pur ; la
 * ligne est créée par la migration de S3a-1b, le verrou appelé par le service en S3a-1b).
 */
import { describe, expect, it } from 'vitest';
import {
  CUSTOM_SHARING_ROLE_ID,
  DELETE_SHARING_ROLE_ID,
  DELETE_SHARING_ROLE_NAME,
  LEVEL_LABELS,
  SHARING_ROLE_IDS,
  SHARING_ROLE_NAMES,
  SHARING_ROLE_PERMISSIONS,
  isLockedSystemRole,
  isSharingRole,
  levelOfRole,
  roleOfLevel,
} from '../../src/core/access';

describe('S3a-1a : « Partage : Suppression », constante à part et verrou', () => {
  it('identifiant et nom fixes', () => {
    expect(DELETE_SHARING_ROLE_ID).toBe('systeme-suppression');
    expect(DELETE_SHARING_ROLE_NAME).toBe('Partage : Suppression');
  });

  it('hors des trois niveaux de partage : ni identifiant, ni permissions, ni nom, ni niveau', () => {
    expect(Object.values(SHARING_ROLE_IDS)).toEqual(['systeme-lecture', 'systeme-modification', 'systeme-proprietaire']);
    expect(Object.keys(SHARING_ROLE_PERMISSIONS).sort()).toEqual(['systeme-lecture', 'systeme-modification', 'systeme-proprietaire']);
    expect(Object.keys(SHARING_ROLE_NAMES).sort()).toEqual(['systeme-lecture', 'systeme-modification', 'systeme-proprietaire']);
    expect(Object.values(SHARING_ROLE_NAMES)).not.toContain(DELETE_SHARING_ROLE_NAME);
    expect(Object.keys(LEVEL_LABELS).sort()).toEqual(['owner', 'read', 'write']);
    expect(isSharingRole(DELETE_SHARING_ROLE_ID)).toBe(false);
    expect(levelOfRole(DELETE_SHARING_ROLE_ID)).toBeNull();
    for (const level of ['read', 'write', 'owner', 'none'] as const) expect(roleOfLevel(level)).not.toBe(DELETE_SHARING_ROLE_ID);
  });

  it('verrou : les trois rôles de partage et « Partage : Suppression » ; aucun autre rôle', () => {
    for (const id of [...Object.values(SHARING_ROLE_IDS), DELETE_SHARING_ROLE_ID]) expect(isLockedSystemRole(id), id).toBe(true);
    for (const id of [CUSTOM_SHARING_ROLE_ID, 'systeme-suppression ', 'Systeme-Suppression', 'contributeur', '']) expect(isLockedSystemRole(id), id).toBe(false);
  });
});
