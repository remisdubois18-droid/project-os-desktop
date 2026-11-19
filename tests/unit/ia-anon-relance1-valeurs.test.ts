/**
 * IA-ANON, relance 1 (UC-41) — valeur d'un champ lue dans la réponse de l'assistant, selon le type du champ ; champs
 * proposés au remplissage ; propositions de réunion citant une étiquette inconnue. Fonctions pures.
 */
import { describe, expect, it } from 'vitest';
import { withoutUnknownLabels } from '../../src/backend/modules/providers/anonymize';
import { buildFillContext, FILLABLE_TYPES, FILL_OPTIONS_HEADING, FILL_TYPE_HINTS, fillText, sentOptions } from '../../src/backend/modules/providers/contexts/fill';
import { convertFillReply, currentAsText } from '../../src/backend/modules/providers/fill-value';
import type { FieldDef } from '../../src/core/contracts/method';
import { FIELD_TYPES } from '../../src/core/contracts/method';
import { fillableFields } from '../../src/renderer/features/providers/anonymize-texts';

const def = (type: FieldDef['type'], extra: Partial<FieldDef> = {}): FieldDef => ({ key: 'c', label: 'Champ', type, ...extra });
const OPTIONS = [
  { key: 'basse', label: 'Basse' },
  { key: 'haute', label: 'Haute' },
];
const value = (d: FieldDef, reply: string) => {
  const r = convertFillReply(d, reply);
  return r.ok ? r.value : r.empty ? '(vide)' : `refus : ${r.reason}`;
};

describe('conversion par type', () => {
  it('texte court sur une ligne, texte long gardé avec ses lignes', () => {
    expect(value(def('text'), '  Relancer\n le prestataire ')).toBe('Relancer le prestataire');
    expect(value(def('longtext'), 'Ligne 1\r\nLigne 2\n')).toBe('Ligne 1\nLigne 2');
    expect(value(def('text'), '  \n ')).toBe('(vide)');
  });
  it('nombre : règle unique du noyau, bornes de la méthode ; jamais une valeur devinée', () => {
    expect(value(def('number'), '2,5')).toBe(2.5);
    expect(value(def('number'), '12 500')).toBe(12500);
    expect(value(def('number'), 'douze')).toContain('refus');
    expect(value(def('number'), '3 jours')).toContain('refus');
    expect(value(def('number', { min: 0 }), '-1')).toContain('refus');
    expect(value(def('number', { max: 10 }), '11')).toContain('refus');
  });
  it('date : AAAA-MM-JJ valide seulement', () => {
    expect(value(def('date'), '2026-12-24')).toBe('2026-12-24');
    for (const bad of ['2026-02-30', '24/12/2026', 'demain', '2026-12-24 à midi']) expect(value(def('date'), bad), bad).toContain('refus');
  });
  it('liste : libellé exact ou clé exacte ; liste multiple : une option par ligne', () => {
    expect(value(def('enum', { options: OPTIONS }), 'Haute')).toBe('haute');
    expect(value(def('enum', { options: OPTIONS }), 'basse')).toBe('basse');
    for (const bad of ['HAUTE', 'Haute.', 'Très haute', 'Haute ou Basse']) expect(value(def('enum', { options: OPTIONS }), bad), bad).toContain('refus');
    expect(value(def('multienum', { options: OPTIONS }), '- Haute\n- Basse\n- Haute')).toEqual(['haute', 'basse']);
    expect(value(def('multienum', { options: OPTIONS }), 'Haute\nMoyenne')).toContain('refus');
  });
  it('booléen : « Oui » ou « Non » seulement', () => {
    expect(value(def('boolean'), 'Oui')).toBe(true);
    expect(value(def('boolean'), 'non')).toBe(false);
    expect(value(def('boolean'), 'peut-être')).toContain('refus');
  });
  it('personne : une seule ligne ; adresse web : forme vérifiée par la règle des champs', () => {
    expect(value(def('person'), ' Mia Durand ')).toBe('Mia Durand');
    expect(value(def('person'), 'Mia Durand\nOctave Lemaitre')).toContain('refus');
    expect(value(def('url'), 'https://exemple.example/page')).toBe('https://exemple.example/page');
    expect(value(def('url'), 'exemple.example')).toContain('refus');
  });
  it('référence : jamais convertie', () => {
    expect(value(def('reference'), 'A-12')).toContain('refus');
  });
  it('valeur actuelle écrite en texte, quel que soit le type', () => {
    expect(currentAsText(def('enum', { options: OPTIONS }), 'haute')).toBe('Haute');
    expect(currentAsText(def('number'), 12500)).toBe('12500');
    expect(currentAsText(def('date'), '2026-12-24')).toBe('2026-12-24');
    expect(currentAsText(def('boolean'), false)).toBe('Non');
    expect(currentAsText(def('multienum', { options: OPTIONS }), ['haute', 'basse'])).toBe('Haute, Basse');
    expect(currentAsText(def('person'), 'Mia Durand')).toBe('Mia Durand');
    expect(currentAsText(def('text'), null)).toBeNull();
  });
});

describe('texte de la demande', () => {
  it('une consigne de forme pour chaque type remplissable ; tous les types de champ sauf la référence', () => {
    expect([...FILLABLE_TYPES].sort()).toEqual(FIELD_TYPES.filter((t) => t !== 'reference').sort());
    for (const t of FILLABLE_TYPES) expect(FILL_TYPE_HINTS[t].length, t).toBeGreaterThan(10);
  });
  it('structure (libellé, forme) à part ; options puis données (titre, valeur, consigne) entre les balises dans le texte à masquer (relance 2)', () => {
    const c = buildFillContext({ ref: 'A-1', typeLabel: 'Action', title: 'Titre', stateLabel: 'Ouvert', fieldLabel: 'Priorité', fieldType: 'enum', options: ['Basse', 'Haute'], current: 'Basse', instruction: 'Choisis', token: 'abcdef0123456789' });
    expect(c.head).toContain('« Priorité »');
    expect(c.head).toContain(FILL_TYPE_HINTS.enum);
    // Relance 2 : les options d'une liste sont masquées comme le reste (même table), hors des balises de données.
    expect(c.head).not.toContain('Basse');
    expect(c.head).not.toContain('Titre');
    expect(c.data.startsWith(`${FILL_OPTIONS_HEADING}\n- Basse\n- Haute\n<donnees-abcdef0123456789>`)).toBe(true);
    expect(c.options).toEqual(['Basse', 'Haute']);
    expect(sentOptions(c.data)).toEqual(['Basse', 'Haute']);
    expect(sentOptions('Options de la liste :\n- Basse\n- Personne 1\n<donnees-x>\n- pas une option')).toEqual(['Basse', 'Personne 1']);
    expect(c.data).toContain('[A-1] Action | Titre | état : Ouvert');
    expect(c.data).toContain('Valeur actuelle du champ : Basse');
    expect(c.data).toContain('Consigne de la personne : Choisis');
    expect(fillText(c.head, c.data)).toBe(`${c.head}\n${c.data}`);
    expect(buildFillContext({ ref: 'A-1', typeLabel: 'Action', title: 'T', stateLabel: null, fieldLabel: 'Charge', fieldType: 'number', min: 0, max: 60, current: null, instruction: null, token: 'abcdef0123456789' }).head).toContain('(au moins 0, au plus 60)');
  });
});

describe('champs proposés à l’écran', () => {
  it('tout champ non calculé, « personne » compris ; ni champ calculé, ni référence', () => {
    const fields = [
      { key: 'a', label: 'A', type: 'text' },
      { key: 'b', label: 'B', type: 'person' },
      { key: 'c', label: 'C', type: 'number' },
      { key: 'd', label: 'D', type: 'enum' },
      { key: 'e', label: 'E', type: 'number', formula: { value: 1 } },
      { key: 'f', label: 'F', type: 'reference' },
    ];
    expect(fillableFields(fields).map((f) => f.key)).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('propositions de réunion et étiquettes inconnues', () => {
  it('seules les propositions qui citent une étiquette inconnue sont retirées ; « Personne 1 » ne retire pas « Personne 12 »', () => {
    const parsed = { actions: [{ title: 'Voir Personne 12' }, { title: 'Voir Personne 1 demain' }, { title: 'Sans étiquette' }], warnings: ['déjà là'] };
    const out = withoutUnknownLabels(parsed, ['Personne 1'])!;
    expect(out.actions).toEqual([{ title: 'Voir Personne 12' }, { title: 'Sans étiquette' }]);
    expect(out.warnings).toHaveLength(2);
    expect(out.warnings[1]).toContain('« Personne 1 »');
    expect(out.warnings[1]).not.toContain('demain');
    expect(withoutUnknownLabels(parsed, [])).toBe(parsed);
    expect(withoutUnknownLabels(null, ['Personne 1'])).toBeNull();
  });
});
