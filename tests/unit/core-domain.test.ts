import { describe, expect, it } from 'vitest';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { coreParams } from '../../src/core/contracts/api/core';
import { evaluateCondition } from '../../src/core/domain/conditions';
import { addDays, isIsoDate } from '../../src/core/domain/dates';
import { applyFieldPatch, displayValue, initialFieldValues, normalizeFieldValue } from '../../src/core/domain/fields';
import { newId, UUID_PATTERN } from '../../src/core/domain/ids';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { compareSemver, bumpMinor } from '../../src/core/domain/semver';
import { slugify } from '../../src/core/domain/text';
import { checkTransition, transitionOptions } from '../../src/core/domain/workflow';
import { BUILTIN_METHODS, simpleMethod } from '../../src/core/methods/builtin';
import type { FieldDef } from '../../src/core/contracts/method';

describe('méthodes fournies', () => {
  it.each(BUILTIN_METHODS.map((m) => [m.key, m]))('%s est valide', (_k, m) => {
    const v = validateMethodDefinition(m);
    expect(v.issues).toEqual([]);
  });
});

describe('contrat d’API', () => {
  it('chaque module préfixe ses méthodes par son identifiant et aucune méthode n’est en double', () => {
    const seen = new Set<string>();
    for (const [mod, schemas] of Object.entries(API_MODULE_PARAMS)) {
      for (const method of Object.keys(schemas)) {
        expect(seen.has(method), method).toBe(false);
        seen.add(method);
        if (mod !== 'core') expect(method.startsWith(`${mod}.`), method).toBe(true);
      }
    }
    expect(Object.keys(coreParams).every((m) => /^(app|profile|workspace|methods|projects|phases|baselines|items|links|proposals|history)\./.test(m))).toBe(true);
  });
});

describe('identifiants', () => {
  it('produit des UUID v7 uniques et triés dans le temps', () => {
    const a = newId(1_000);
    const b = newId(2_000);
    expect(a).toMatch(UUID_PATTERN);
    expect(a[14]).toBe('7');
    expect(a < b).toBe(true);
    expect(new Set(Array.from({ length: 1000 }, () => newId())).size).toBe(1000);
  });
});

describe('valeurs de champs', () => {
  const prio: FieldDef = { key: 'p', label: 'Priorité', type: 'enum', options: [{ key: 'h', label: 'Haute' }] };
  it('normalise et valide', () => {
    expect(normalizeFieldValue({ key: 'n', label: 'N', type: 'number', min: 0 }, '3,5')).toEqual({ value: 3.5 });
    expect(normalizeFieldValue({ key: 'n', label: 'N', type: 'number', min: 0 }, -1).issue).toBeDefined();
    expect(normalizeFieldValue({ key: 't', label: 'T', type: 'text' }, '   ')).toEqual({ value: null });
    expect(normalizeFieldValue({ key: 'd', label: 'D', type: 'date' }, '2026-02-29').issue).toBeDefined();
    expect(normalizeFieldValue({ key: 'd', label: 'D', type: 'date' }, '2028-02-29')).toEqual({ value: '2028-02-29' });
    expect(normalizeFieldValue(prio, 'x').issue).toBeDefined();
    expect(displayValue(prio, 'h')).toBe('Haute');
    expect(displayValue({ key: 'd', label: 'D', type: 'date' }, '2026-10-05')).toBe('05/10/2026');
  });
  it('applique un correctif partiel et les valeurs par défaut', () => {
    const defs: FieldDef[] = [prio, { key: 'n', label: 'N', type: 'text', defaultValue: 'x' }];
    expect(initialFieldValues(defs, {}).values).toEqual({ n: 'x' });
    expect(applyFieldPatch(defs, { n: 'x', p: 'h' }, { p: null }).values).toEqual({ n: 'x' });
  });
});

describe('conditions et workflow', () => {
  const wf = simpleMethod.workflows.find((w) => w.key === 'decision')!;
  const fields = simpleMethod.objectTypes.find((t) => t.key === 'decision')!.fields;
  it('évalue de façon déterministe avec des explications', () => {
    const subject = { title: 't', state: 'a_instruire', fields: { decideur: 'X' } };
    expect(evaluateCondition({ op: 'filled', field: 'decideur' }, subject).ok).toBe(true);
    const r = evaluateCondition({ op: 'all', conditions: [{ op: 'filled', field: 'date_decision' }] }, subject, { fields });
    expect(r).toEqual({ ok: false, reasons: ['Le champ « Date de décision » doit être renseigné.'] });
    expect(evaluateCondition({ op: 'in', field: 'state', values: ['prise'] }, subject).ok).toBe(false);
    expect(evaluateCondition({ op: 'gte', field: 'x', value: 3 }, { ...subject, fields: { x: 4 } }).ok).toBe(true);
  });
  it('propose uniquement les transitions prévues, avec raisons', () => {
    const subject = { title: 't', state: 'a_instruire', fields: {} };
    const opts = transitionOptions(wf, subject, fields);
    expect(opts.map((o) => [o.to, o.allowed])).toEqual([
      ['prise', false],
      ['abandonnee', true],
    ]);
    expect(checkTransition(wf, { ...subject, state: 'abandonnee' }, 'prise', fields).allowed).toBe(false);
  });
});

describe('utilitaires', () => {
  it('dates, versions, clés', () => {
    expect(isIsoDate('2026-13-01')).toBe(false);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(compareSemver('1.10.0', '1.9.3')).toBeGreaterThan(0);
    expect(bumpMinor('2.3.4')).toBe('2.4.0');
    expect(slugify('Méthode « Agile » 2')).toBe('methode_agile_2');
    expect(slugify('2 phases')).toBe('m_2_phases');
  });
});
