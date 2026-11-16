/**
 * Suite de D235-COURSE-DROITS (UC-36) : le catalogue des droits de « Membres et rôles » est lu par un appel épinglé au
 * compte de `access.status`. S'il est refusé parce que le compte a changé entre les deux lectures (`account_changed`), il
 * doit être relu pour le nouveau compte dès que le statut l'a rendu, sinon l'onglet « Rôles » reste vide sans message.
 * Pas de DOM ici : la clé de relecture est une fonction pure ; la course elle-même n'est pas rejouée (limite écrite).
 */
import { describe, expect, it } from 'vitest';
import { catalogQueryKey } from '../../src/renderer/features/access/MembersPage';

const status = (id: string | null, canManage = true) => ({ team: true, canManage, currentAccount: id === null ? null : { id } });

describe('clé de relecture du catalogue', () => {
  it('change avec le compte du statut, même quand équipe et droit de gérer ne changent pas', () => {
    expect(catalogQueryKey(status('A'))).not.toEqual(catalogQueryKey(status('B')));
  });

  it('reste la même tant que le compte, l’équipe et le droit de gérer ne changent pas (aucune relecture sur une notification)', () => {
    expect(catalogQueryKey(status('A'))).toEqual(catalogQueryKey(status('A')));
  });

  it('change avec le droit de gérer et avec le passage en équipe', () => {
    expect(catalogQueryKey(status('A', false))).not.toEqual(catalogQueryKey(status('A', true)));
    expect(catalogQueryKey({ team: false, canManage: true, currentAccount: null })).not.toEqual(catalogQueryKey(status(null)));
  });

  it('statut pas encore lu : une clé stable', () => {
    expect(catalogQueryKey(undefined)).toEqual(catalogQueryKey(undefined));
  });
});
