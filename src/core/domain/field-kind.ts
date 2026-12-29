/** Genre d'un champ de la méthode pour un filtre ou une colonne commune (D-920, D-922). */
import type { FieldDef } from '../contracts/method';
import type { RuleKind } from './filter-rules';
import { isFormattedNumber, unitOf } from './number-format';

const KINDS: Partial<Record<FieldDef['type'], RuleKind>> = { number: 'number', date: 'date', boolean: 'flag', enum: 'choice', multienum: 'choice', reference: 'choice', references: 'choice', person: 'person', people: 'person', file: 'file' };
export const fieldKind = (f: Pick<FieldDef, 'type'>): RuleKind => KINDS[f.type] ?? 'text';
export const fieldUnit = (f: FieldDef): string => (f.type === 'number' && isFormattedNumber(f) ? unitOf(f) : '');
