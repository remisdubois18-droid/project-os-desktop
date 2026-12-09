/**
 * Mandat D-288, tranche j4a (S04-b ; D-297) : règle pure de l'absence datée du titulaire d'un rôle (`src/core/domain/role-absence.ts`).
 * - bornes comprises (le 10 et le 20 acceptés, le 9 et le 21 refusés), dates invalides ou hors 2000-2999, début après fin ;
 * - absence en vigueur un jour donné : sans absence, absence retirée, titulaire remplacé (titulaire relevé comparé) ;
 * - délégataires prévus d'un rôle par la méthode (lecture M1 : `delegateRoles` des jalons réservés dont il est le décideur) ;
 * - relevé A+ (`delegatesAt`) : les personnes qui tiennent les rôles délégataires au moment du relevé ; qu'elles ne soient jamais relues
 *   ensuite est prouvé en intégration (`mandat-j4a-absence.test.ts`, « réenregistrer… ») ;
 * - textes exacts de l'écran et de l'historique.
 */
import { describe, expect, it } from 'vitest';
import type { ProjectRoleAbsence } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import {
  absenceDatesError,
  absenceHistoryText,
  absenceLineText,
  absenceOn,
  absenceState,
  delegatesAt,
  holderAbsenceText,
  plannedDelegateRoles,
} from '../../src/core/domain/role-absence';

const MARIE: { person: string; accountId: string | null } = { person: 'Marie Martin', accountId: null };
const absence = (patch: Partial<ProjectRoleAbsence> = {}): ProjectRoleAbsence => ({
  id: 'abs-1',
  from: '2026-12-10',
  to: '2026-12-20',
  holder: { ...MARIE },
  delegates: [{ roleKey: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: null }],
  ...patch,
});
const tenue = (absences: ProjectRoleAbsence[], holder = MARIE) => ({ ...holder, absences });

/** Méthode à la manière de s05 : « Arbitrage budgétaire » réservé au « Responsable du budget », délégataire prévu « Suppléant ». */
function methode(opts: { reserved?: boolean; delegates?: string[] } = {}): MethodDefinition {
  const d = structuredClone(phasesMethod) as MethodDefinition & { formatVersion?: number };
  const reserved = opts.reserved ?? true;
  return {
    ...d,
    key: 'user.j4a',
    version: '1.0.0',
    formatVersion: 2,
    projectRoles: [
      { key: 'resp_budget', label: 'Responsable du budget' },
      { key: 'suppleant', label: 'Suppléant' },
      { key: 'adjoint', label: 'Adjoint' },
      { key: 'chef', label: 'Chef de projet' },
    ],
    phases: d.phases.map((p, i) =>
      i === 0
        ? {
            ...p,
            exit: { ...p.exit!, deciderRole: 'resp_budget', ...(reserved ? { approval: 'reserved', delegateRoles: ['adjoint'] } : {}) },
            points: [
              {
                id: 'pt_arbitrage',
                label: 'Arbitrage budgétaire',
                level: 'required',
                deciderRole: 'resp_budget',
                ...(reserved ? { approval: 'reserved', delegateRoles: opts.delegates ?? ['suppleant', 'adjoint'] } : {}),
                checks: [],
              },
            ],
          }
        : p,
    ),
  } as MethodDefinition;
}

describe('bornes et refus des dates', () => {
  it('dates valides : aucun refus ; même jour accepté', () => {
    expect(absenceDatesError('2026-12-10', '2026-12-20')).toBeNull();
    expect(absenceDatesError('2026-12-10', '2026-12-10')).toBeNull();
  });
  it('dates invalides, hors 2000-2999, début après fin : refus dits', () => {
    expect(absenceDatesError('2026-02-30', '2026-03-01')).toBe('Date de début invalide : attendue au format AAAA-MM-JJ, entre 2000 et 2999.');
    expect(absenceDatesError('2026-12-10', '20/12/2026')).toBe('Date de fin invalide : attendue au format AAAA-MM-JJ, entre 2000 et 2999.');
    expect(absenceDatesError('1999-12-31', '2026-12-20')).toBe('Date de début invalide : attendue au format AAAA-MM-JJ, entre 2000 et 2999.');
    expect(absenceDatesError('2026-12-10', '3000-01-01')).toBe('Date de fin invalide : attendue au format AAAA-MM-JJ, entre 2000 et 2999.');
    expect(absenceDatesError('', '2026-12-20')).toBe('Date de début invalide : attendue au format AAAA-MM-JJ, entre 2000 et 2999.');
    expect(absenceDatesError('2026-12-20', '2026-12-10')).toBe('La date de début (20/12/2026) est après la date de fin (10/12/2026).');
  });
});

describe('absence en vigueur un jour donné', () => {
  it('bornes comprises : le 10 et le 20 acceptés, le 9 et le 21 refusés', () => {
    const r = tenue([absence()]);
    expect(absenceOn(r, '2026-12-09')).toBeNull();
    expect(absenceOn(r, '2026-12-10')?.id).toBe('abs-1');
    expect(absenceOn(r, '2026-12-15')?.id).toBe('abs-1');
    expect(absenceOn(r, '2026-12-20')?.id).toBe('abs-1');
    expect(absenceOn(r, '2026-12-21')).toBeNull();
  });
  it('sans absence, sans attribution : rien', () => {
    expect(absenceOn({ ...MARIE }, '2026-12-15')).toBeNull();
    expect(absenceOn(tenue([]), '2026-12-15')).toBeNull();
    expect(absenceOn(null, '2026-12-15')).toBeNull();
    expect(absenceOn(undefined, '2026-12-15')).toBeNull();
  });
  it('absence retirée : sans effet, gardée et dite « retirée »', () => {
    const r = tenue([absence({ withdrawnAt: '2026-12-12T09:00:00.000Z' })]);
    expect(absenceOn(r, '2026-12-15')).toBeNull();
    expect(absenceState(r.absences[0]!, r, '2026-12-15')).toBe('withdrawn');
  });
  it('titulaire remplacé : l’absence de Marie ne vaut pas pour Paul (titulaire relevé comparé)', () => {
    const r = tenue([absence()], { person: 'Paul Durand', accountId: null });
    expect(absenceOn(r, '2026-12-15')).toBeNull();
    expect(absenceState(r.absences[0]!, r, '2026-12-15')).toBe('stale');
  });
  it('titulaire avec compte : comparé par le compte ; même personne reliée plus tard à un compte : toujours valable', () => {
    const avecCompte = absence({ holder: { person: 'Marie Martin', accountId: 'cpt-marie' } });
    expect(absenceOn(tenue([avecCompte], { person: 'Marie Martin', accountId: 'cpt-marie' }), '2026-12-15')?.id).toBe('abs-1');
    expect(absenceOn(tenue([avecCompte], { person: 'Marie Martin', accountId: 'cpt-homonyme' }), '2026-12-15')).toBeNull();
    expect(absenceOn(tenue([absence()], { person: 'Marie Martin', accountId: 'cpt-marie' }), '2026-12-15')?.id).toBe('abs-1');
  });
  it('états : à venir, en vigueur, passée', () => {
    const r = tenue([absence()]);
    expect(absenceState(r.absences[0]!, r, '2026-12-01')).toBe('upcoming');
    expect(absenceState(r.absences[0]!, r, '2026-12-20')).toBe('current');
    expect(absenceState(r.absences[0]!, r, '2026-12-21')).toBe('past');
  });
});

describe('délégataires prévus par la méthode (M1) et relevé A+', () => {
  it('union des délégataires des jalons réservés du rôle, dans l’ordre de la méthode', () => {
    expect(plannedDelegateRoles(methode(), 'resp_budget')).toEqual(['adjoint', 'suppleant']);
    expect(plannedDelegateRoles(methode({ delegates: ['suppleant'] }), 'resp_budget')).toEqual(['adjoint', 'suppleant']);
  });
  it('méthode sans jalon réservé pour ce rôle : aucun délégataire', () => {
    expect(plannedDelegateRoles(methode({ reserved: false }), 'resp_budget')).toEqual([]);
    expect(plannedDelegateRoles(methode(), 'chef')).toEqual([]);
  });
  it('relevé A+ : les personnes qui tiennent alors les rôles délégataires, non attribué compris', () => {
    const assigned = { suppleant: { person: 'Luc Petit', accountId: 'cpt-luc', label: 'Suppléant' } };
    expect(delegatesAt(methode(), 'resp_budget', assigned)).toEqual([
      { roleKey: 'adjoint', label: 'Adjoint', person: null, accountId: null },
      { roleKey: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: 'cpt-luc' },
    ]);
  });
});

describe('textes exacts', () => {
  it('ligne de l’écran : en vigueur, sans délégataire, plusieurs, retirée, titulaire remplacé', () => {
    const r = tenue([absence()]);
    expect(absenceLineText(absence(), absenceState(absence(), r, '2026-12-15'))).toBe('Marie Martin absente du 10/12 au 20/12 — délégataire prévu : Luc Petit (« Suppléant »)');
    expect(absenceLineText(absence({ delegates: [] }), 'current')).toBe('Marie Martin absente du 10/12 au 20/12 — aucun délégataire prévu par la méthode pour ce rôle');
    expect(
      absenceLineText(
        absence({ delegates: [{ roleKey: 'adjoint', label: 'Adjoint', person: null, accountId: null }, { roleKey: 'suppleant', label: 'Suppléant', person: 'Luc Petit', accountId: null }] }),
        'upcoming',
      ),
    ).toBe('Marie Martin absente du 10/12 au 20/12 — délégataires prévus : « Adjoint » (non attribué), Luc Petit (« Suppléant »)');
    expect(absenceLineText(absence(), 'withdrawn')).toBe('Marie Martin absente du 10/12 au 20/12 — délégataire prévu : Luc Petit (« Suppléant ») — absence retirée');
    expect(absenceLineText(absence(), 'stale')).toBe('Marie Martin absente du 10/12 au 20/12 — délégataire prévu : Luc Petit (« Suppléant ») — sans effet : Marie Martin ne tient plus ce rôle');
  });
  it('année différente : les dates sont écrites en entier', () => {
    expect(absenceLineText(absence({ from: '2026-12-28', to: '2027-01-05', delegates: [] }), 'current')).toBe(
      'Marie Martin absente du 28/12/2026 au 05/01/2027 — aucun délégataire prévu par la méthode pour ce rôle',
    );
  });
  it('historique : enregistrée, réenregistrée, retirée', () => {
    expect(absenceHistoryText('Responsable du budget', absence(), 'added')).toBe('Rôle « Responsable du budget » : absence de Marie Martin du 10/12 au 20/12');
    expect(absenceHistoryText('Responsable du budget', absence(), 'renewed')).toBe('Rôle « Responsable du budget » : absence de Marie Martin du 10/12 au 20/12, délégataires prévus relus');
    expect(absenceHistoryText('Responsable du budget', absence(), 'withdrawn')).toBe('Rôle « Responsable du budget » : absence de Marie Martin du 10/12 au 20/12 retirée');
  });
  it('note d’approbation : qui peut décider à la place du titulaire absent', () => {
    const base = { id: 'abs-1', from: '2026-12-10', to: '2026-12-20', holder: 'Marie Martin' };
    expect(holderAbsenceText({ ...base, delegates: [{ key: 'suppleant', label: 'Suppléant', person: 'Luc Petit' }] })).toBe('Marie Martin est absente du 10/12 au 20/12 : Luc Petit peut décider à sa place.');
    expect(
      holderAbsenceText({ ...base, delegates: [{ key: 'suppleant', label: 'Suppléant', person: 'Luc Petit' }, { key: 'adjoint', label: 'Adjoint', person: 'Paul Durand' }] }),
    ).toBe('Marie Martin est absente du 10/12 au 20/12 : Luc Petit ou Paul Durand peuvent décider à sa place.');
    expect(holderAbsenceText({ ...base, delegates: [{ key: 'suppleant', label: 'Suppléant', person: null }] })).toBe(
      'Marie Martin est absente du 10/12 au 20/12 : aucun délégataire prévu n’était nommé à l’enregistrement de l’absence.',
    );
    expect(holderAbsenceText({ ...base, delegates: [] })).toBe('Marie Martin est absente du 10/12 au 20/12 : la méthode ne prévoit aucun délégataire pour ce rôle.');
  });
});
