/** Validation de la condition `linked` (fiche SCR-A1b, UC-10) : références, états, lieux d'emploi, pack. */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Condition, MethodDefinition } from '../../src/core/contracts/method';
import { canonicalJson } from '../../src/core/domain/canonical';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { simpleMethod_1_2_0 } from '../../src/core/methods/builtin';
import { buildElementPack, contentFromMethod, parseElementPack, remapCondition, serializeElementPack } from '../../src/core/packs';
import { describeCondition } from '../../src/core/studio/condition-builder';

const checksumOf = (v: unknown) => createHash('sha256').update(canonicalJson(v)).digest('hex');

/** Méthode livrée + un champ `reference` sur « action » ; la condition testée est posée sur la transition de la réunion. */
function methodWith(condition: Condition): MethodDefinition {
  const def: MethodDefinition = structuredClone(simpleMethod_1_2_0);
  def.objectTypes.find((t) => t.key === 'action')!.fields.push({ key: 'reunion_liee', label: 'Réunion liée', type: 'reference', refType: 'reunion' });
  def.workflows.find((w) => w.key === 'reunion')!.transitions = [{ from: ['planifiee'], to: 'tenue', conditions: [condition] }, { from: '*', to: 'annulee' }];
  return def;
}
const messages = (c: Condition) => validateMethodDefinition(methodWith(c)).issues.map((i) => i.message);
const LINK: Condition = { op: 'linked', typeKey: 'action', via: { link: 'meetings.agenda_item' }, states: ['a_faire'], require: 'none' };

const META = { key: 'liens', version: '1.0.0', name: 'Liens', description: '', author: '', createdAt: '2026-10-25T10:00:00.000Z', software: { name: 'Project OS', version: '0.6.0' } };

describe('SCR-A1b : validation de la condition « objets liés »', () => {
  it('accepte une condition correcte (lien, champ référence, imbriquée dans all/not)', () => {
    expect(messages(LINK)).toEqual([]);
    expect(messages({ op: 'linked', typeKey: 'action', via: { reference: 'reunion_liee' }, require: 'filled', field: 'responsable' })).toEqual([]);
    expect(messages({ op: 'all', conditions: [{ op: 'not', condition: LINK }] })).toEqual([]);
  });

  it('refuse un type inconnu, un champ qui n’est pas une référence, un état ou un champ inconnus', () => {
    expect(messages({ ...LINK, typeKey: 'fantome' } as Condition).join(' ')).toContain('type inconnu : fantome');
    expect(messages({ ...LINK, via: { reference: 'responsable' } } as Condition).join(' ')).toContain('exige un champ de type référence');
    expect(messages({ ...LINK, via: { reference: 'absent' } } as Condition).join(' ')).toContain('champ absent du type « Action » : absent');
    expect(messages({ ...LINK, states: ['nulle_part'] } as Condition).join(' ')).toContain('statut inconnu du type « Action » : nulle_part');
    expect(messages({ op: 'linked', typeKey: 'action', via: { link: 'depends_on' }, require: 'filled', field: 'absent' }).join(' ')).toContain('champ absent du type « Action » : absent');
  });

  it('refuse la condition hors des transitions (contrôle, prérequis de jalon, formule)', () => {
    const rule = methodWith(LINK);
    rule.objectTypes.find((t) => t.key === 'reunion')!.rules = [{ key: 'r1', condition: LINK, severity: 'error', message: 'x' }];
    expect(validateMethodDefinition(rule).issues.map((i) => i.message).join(' ')).toContain('le contrôle « r1 »');
    const phased = methodWith(LINK);
    phased.closure = { checks: [{ kind: 'project', condition: { op: 'not', condition: LINK }, message: 'Prérequis' }] } as MethodDefinition['closure'];
    expect(validateMethodDefinition(phased).issues.map((i) => i.message).join(' ')).toContain('le prérequis « Prérequis »');
    const formula = methodWith(LINK);
    formula.objectTypes.find((t) => t.key === 'action')!.fields.push({ key: 'calc', label: 'Calc', type: 'number', formula: { op: 'if', condition: LINK, then: { value: 1 }, else: { value: 0 } } });
    expect(validateMethodDefinition(formula).issues.map((i) => i.message).join(' ')).toContain('la formule de « Calc »');
  });

  it('l’option skipLinkedCitations est le seul moyen de passer outre ; sans elle une citation fausse reste refusée', () => {
    const bad = methodWith({ ...LINK, typeKey: 'fantome', states: ['nulle_part'] } as Condition);
    expect(validateMethodDefinition(bad).issues.map((i) => i.message).join(' ')).toContain('type inconnu : fantome');
    expect(validateMethodDefinition(bad, { skipLinkedCitations: false }).issues).not.toEqual([]);
    expect(validateMethodDefinition(bad, { skipLinkedCitations: true }).issues).toEqual([]);
    // Même une méthode de clé « pack.essai » est désormais contrôlée normalement.
    expect(validateMethodDefinition({ ...bad, key: 'pack.essai' }).issues).not.toEqual([]);
  });

  it('pack : la condition survit à l’export, à la lecture et au remappage avec les clés du type lié', () => {
    const cond: Condition = { op: 'linked', typeKey: 'action', via: { reference: 'reunion_liee' }, states: ['a_faire'], require: 'filled', field: 'responsable' };
    const content = contentFromMethod(methodWith(cond), { workflows: ['reunion'], forms: [] }, []);
    expect(content.workflows[0]!.workflow.transitions![0]!.conditions).toEqual([cond]);
    const pack = buildElementPack(META, content, checksumOf);
    const back = parseElementPack(serializeElementPack(pack), checksumOf);
    expect(back).toEqual(pack);
    expect(back.content.workflows[0]!.workflow.transitions![0]!.conditions).toEqual([cond]);
    expect(remapCondition(cond, new Map([['responsable', 'autre'], ['reunion_liee', 'autre']]))).toEqual(cond);
    expect(describeCondition(cond, { fields: [], states: [] } as never)).toContain('éléments « action » reliés par leur champ « reunion_liee »');
  });
});
