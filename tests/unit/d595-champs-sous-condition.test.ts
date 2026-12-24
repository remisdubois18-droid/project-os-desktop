/** D-595 : champs affichés ou obligatoires sous condition, listes liées, options qui ne sont plus proposées, présentations. */
import { describe, expect, it } from 'vitest';
import { MethodDefinitionSchema, type FieldDef, type MethodDefinition } from '../../src/core/contracts/method';
import { changeField, dependentIssues, missingRequired, offeredOptions, shownFields } from '../../src/core/domain/field-rules';
import { applyFieldPatch, displayValue } from '../../src/core/domain/fields';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { formatNumber, textFormatIssue, withoutUnit } from '../../src/core/domain/number-format';
import { removeTypeField, withoutField } from '../../src/core/studio/editing';
import { simulateMethod } from '../../src/core/studio/simulation';
import { convertCell } from '../../src/core/imports/convert';
import { convertFillReply } from '../../src/backend/modules/providers/fill-value';
import { CHAMPS_INCIDENT as F, methodeIncident } from '../fixtures/champs-sous-condition';

const keys = (list: FieldDef[]) => list.map((f) => f.key);
const field = (key: string) => F.find((f) => f.key === key)!;
const messages = (change: (d: MethodDefinition) => void) => {
  const d = methodeIncident();
  change(d);
  return validateMethodDefinition(d).issues.map((i) => i.message);
};

describe('affichage et obligation sous condition', () => {
  it('le champ n’apparaît que si sa condition est vraie, et devient obligatoire selon la sienne', () => {
    expect(keys(shownFields(F, {}))).not.toContain('motif_urgence');
    expect(shownFields(F, { urgent: true }).find((f) => f.key === 'motif_urgence')?.required).toBeFalsy();
    expect(shownFields(F, { urgent: true, domaine: 'materiel' }).find((f) => f.key === 'motif_urgence')?.required).toBe(true);
    expect(missingRequired(F, { urgent: true, domaine: 'materiel' })).toEqual([{ path: 'fields.motif_urgence', message: 'Le champ « Motif de l’urgence » est obligatoire.' }]);
    // Obligatoire mais pas affiché : rien n'est exigé.
    expect(missingRequired(F, { domaine: 'materiel' })).toEqual([]);
  });

  it('un champ rempli reste affiché quand la condition devient fausse, sans être exigé', () => {
    const values = { urgent: false, motif_urgence: 'Site arrêté' };
    expect(keys(shownFields(F, values))).toContain('motif_urgence');
    expect(applyFieldPatch(F, { ...values, urgent: true }, { urgent: false }).values.motif_urgence).toBe('Site arrêté');
  });
});

describe('listes liées et options retirées du choix', () => {
  it('propose les seuls choix qui conviennent, et garde celui déjà porté', () => {
    expect(offeredOptions(field('cause'), { domaine: 'materiel' }).map((o) => o.key)).toEqual(['panne', 'autre']);
    expect(offeredOptions(field('cause'), {}).map((o) => o.key)).toEqual(['autre']);
    expect(offeredOptions(field('domaine'), {}).map((o) => o.key)).toEqual(['materiel', 'logiciel']);
    expect(offeredOptions(field('domaine'), { domaine: 'fax' }).map((o) => o.key)).toContain('fax');
  });

  it('changer la première liste vide la seconde si le choix ne va plus, et le refuse s’il est imposé', () => {
    expect(changeField(F, { domaine: 'materiel', cause: 'panne' }, 'domaine', 'logiciel')).toEqual({ domaine: 'logiciel' });
    expect(changeField(F, { domaine: 'materiel', cause: 'autre' }, 'domaine', 'logiciel')).toEqual({ domaine: 'logiciel', cause: 'autre' });
    expect(dependentIssues(F, { domaine: 'logiciel', cause: 'panne' }, ['cause'])[0]?.message).toBe('« Panne » ne va pas avec « Logiciel ».');
    expect(dependentIssues(F, { domaine: 'logiciel', cause: 'panne' }, ['solution'])).toEqual([]);
  });
});

describe('présentations', () => {
  const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
  it('montant, pourcentage, note, avancement et unité', () => {
    expect(plain(formatNumber({ format: 'amount' }, 1250.5))).toBe('1 250,50 €');
    expect(plain(formatNumber({ format: 'percent' }, 40))).toBe('40 %');
    expect(plain(formatNumber({ format: 'rating' }, 3))).toBe('3 sur 5');
    expect(plain(formatNumber({ unit: 'jours' }, 12))).toBe('12 jours');
    expect(plain(displayValue(field('cout'), 10))).toBe('10 €');
    expect(withoutUnit(field('cout'), '10 €')).toBe('10');
  });
  it('une note hors bornes, une adresse ou un téléphone mal écrits sont refusés', () => {
    expect(applyFieldPatch(F, {}, { avis: 6 }).issues).toHaveLength(1);
    expect(applyFieldPatch(F, {}, { avis: 5, contact: 'prenom.nom@exemple.fr' }).issues).toEqual([]);
    expect(applyFieldPatch(F, {}, { contact: 'prenom.nom' }).issues[0]?.message).toContain('adresse électronique');
    expect(textFormatIssue({ format: 'phone', label: 'Tél.' }, '+33 1 23 45 67 89')).toBeNull();
    expect(textFormatIssue({ format: 'phone', label: 'Tél.' }, 'demain')).not.toBeNull();
  });
});

describe('ce que l’écran écrit se relit', () => {
  it('import et réponse de l’assistant : le nombre avec son unité', () => {
    const jours: FieldDef = { key: 'j', label: 'Durée', type: 'number', unit: 'jours' };
    expect(convertCell(jours, '12 jours')).toMatchObject({ value: 12, error: null });
    expect(convertCell({ ...jours, unit: undefined, format: 'percent' } as FieldDef, '40 %')).toMatchObject({ value: 40 });
    expect(convertCell(field('avis'), '3 sur 5')).toMatchObject({ value: 3 });
    expect(convertCell(jours, '12 semaines').error).toBeTruthy();
    expect(convertFillReply(field('avis'), '3 sur 5')).toEqual({ ok: true, value: 3 });
  });
});

describe('validation de la méthode', () => {
  it('la méthode d’essai est valide, dans le format et dans les règles', () => {
    expect(MethodDefinitionSchema.safeParse(methodeIncident()).success).toBe(true);
    expect(messages(() => undefined)).toEqual([]);
  });
  it.each<[string, (d: MethodDefinition) => void, string]>([
    ['champ inconnu', (d) => void (d.objectTypes[0]!.fields[3]!.visibleWhen = { op: 'filled', field: 'rien' }), 'champ inconnu : rien'],
    ['condition sur lui-même', (d) => void (d.objectTypes[0]!.fields[3]!.requiredWhen = { op: 'filled', field: 'motif_urgence' }), 'sur ce champ lui-même'],
    ['statut dans la fiche projet', (d) => void (d.projectFields[1]!.visibleWhen = { op: 'eq', field: 'state', value: 'ouvert' }), 'champ inconnu : state'],
    ['valeur par défaut d’un champ sous condition', (d) => void (d.objectTypes[0]!.fields[3]!.defaultValue = 'x'), 'retirez sa valeur par défaut'],
    ['présentation d’un autre type', (d) => void (d.objectTypes[0]!.fields[7]!.format = 'amount'), 'ne convient pas au type'],
    ['liste parente absente', (d) => void (d.objectTypes[0]!.fields[1]!.optionsFrom = 'solution'), 'liste à choix unique du même formulaire'],
    ['choix parent retiré', (d) => void d.objectTypes[0]!.fields[0]!.options!.shift(), 'dépend d’un choix absent'],
    ['toutes les options retirées', (d) => d.objectTypes[0]!.fields[0]!.options!.forEach((o) => (o.retired = true)), 'au moins une option à proposer'],
    ['attente croisée', (d) => void (d.objectTypes[0]!.fields[2]!.visibleWhen = { op: 'filled', field: 'motif_urgence' }), 'attendent l’un l’autre'],
  ])('refuse : %s', (_nom, change, attendu) => {
    expect(messages(change).join('\n')).toContain(attendu);
  });
  it('l’essai de la méthode signale une condition impossible', () => {
    const d = methodeIncident();
    d.objectTypes[0]!.fields[3]!.visibleWhen = { op: 'all', conditions: [{ op: 'eq', field: 'domaine', value: 'materiel' }, { op: 'eq', field: 'domaine', value: 'logiciel' }] };
    expect(simulateMethod(d).findings.find((f) => f.rule === 'field_condition')?.message).toContain('ne s’affichera jamais');
    expect(simulateMethod(methodeIncident()).findings.filter((f) => f.rule === 'field_condition')).toEqual([]);
  });
});

describe('retrait d’un champ dans le Studio', () => {
  it('la liste qui en dépendait propose de nouveau tous ses choix', () => {
    const cause = withoutField(F, 'domaine').find((f) => f.key === 'cause')!;
    expect(cause.optionsFrom).toBeUndefined();
    expect(cause.options!.some((o) => o.parents)).toBe(false);
  });
  it('les changements de statut ne le demandent plus et ne le remplissent plus', () => {
    const d = removeTypeField(removeTypeField(methodeIncident(), 'incident', 'cout'), 'incident', 'clos_par');
    const [resolve] = d.workflows[0]!.transitions!;
    expect(resolve!.ask).toEqual([{ field: 'solution', required: true }]);
    expect(resolve!.set!.map((e) => e.field)).toEqual(['cloture', 'urgent']);
    expect(validateMethodDefinition(d).issues).toEqual([]);
  });
  it('un champ gardé par un autre type des mêmes statuts reste demandé', () => {
    const d = methodeIncident();
    d.objectTypes.push({ ...structuredClone(d.objectTypes[0]!), key: 'demande', label: 'Demande', pluralLabel: 'Demandes', refPrefix: 'DEM' });
    expect(removeTypeField(d, 'incident', 'cout').workflows).toEqual(d.workflows);
  });
});
