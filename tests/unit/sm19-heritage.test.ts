/**
 * SM-19 (STU-5 b, ARB-E-06) — Modèle d'un projet passé à une copie de sa méthode : qui sert quel projet, et la phrase de l'écran.
 * Logique pure (aucun espace, aucun écran).
 */
import { describe, expect, it } from 'vitest';
import { linkedTemplate, originLine, originSentence, templateChoices, templateServes, type TemplateChoice } from '../../src/core/documents/template-serving';

describe('SM-19 — un modèle sert-il ce projet ?', () => {
  it('modèle de la méthode du projet : le sien, sans héritage', () => {
    expect(templateServes({ templateMethodKey: 'org.m', projectMethodKey: 'org.m', ancestors: [] })).toEqual({ kind: 'own' });
  });
  it('modèle du parent direct : hérité', () => {
    expect(templateServes({ templateMethodKey: 'org.parent', projectMethodKey: 'org.copie', ancestors: ['org.parent'] })).toEqual({ kind: 'inherited', originKey: 'org.parent' });
  });
  it('modèle d’un ancêtre lointain : hérité, avec sa clé', () => {
    expect(templateServes({ templateMethodKey: 'org.racine', projectMethodKey: 'org.petite_fille', ancestors: ['org.fille', 'org.racine'] })).toEqual({ kind: 'inherited', originKey: 'org.racine' });
  });
  it('sans filiation : refus (null)', () => {
    expect(templateServes({ templateMethodKey: 'org.autre', projectMethodKey: 'org.copie', ancestors: ['org.parent'] })).toBeNull();
    expect(templateServes({ templateMethodKey: 'org.autre', projectMethodKey: 'org.copie', ancestors: [] })).toBeNull();
  });
  it('une copie fille ne sert pas son parent : le sens est de l’origine vers la copie', () => {
    expect(templateServes({ templateMethodKey: 'org.fille', projectMethodKey: 'org.parent', ancestors: [] })).toBeNull();
  });
  it('modèle sans rattachement : jamais servi', () => {
    expect(templateServes({ templateMethodKey: '', projectMethodKey: 'org.copie', ancestors: ['org.parent', ''] })).toBeNull();
  });
});

describe('SM-19 — la phrase de l’écran', () => {
  it('dit « Modèle de la méthode d’origine « ‹nom› » »', () => {
    expect(originSentence('Méthode Maison')).toBe('Modèle de la méthode d’origine « Méthode Maison »');
  });
  it('sans nom connu : la phrase sans nom, jamais une clé', () => {
    expect(originSentence(null)).toBe('Modèle de la méthode d’origine');
  });
});

describe('SM-19 — choix d’un modèle pour un document attendu, et phrase d’origine d’un modèle', () => {
  const t = (id: string, o: Partial<TemplateChoice> = {}): TemplateChoice => ({ id, name: `Modèle ${id}`, methodKey: 'org.m', typeKey: 'note', publishedVersion: 1, archived: false, ...o });
  const tous = [t('ok'), t('brouillon', { publishedVersion: null }), t('archive', { archived: true }), t('autre_sorte', { typeKey: 'action' }), t('autre_methode', { methodKey: 'org.x' }), t('libre', { methodKey: null, typeKey: null })];
  it('seuls les modèles non archivés de la même méthode et de la même sorte sont proposés, brouillons compris (D-753)', () => {
    expect(templateChoices(tous, { methodKey: 'org.m', typeKey: 'note' }).map((x) => x.id)).toEqual(['ok', 'brouillon']);
  });
  it('le modèle rattaché à un document attendu est retrouvé par l’identifiant du document', () => {
    expect(linkedTemplate([t('a'), t('b', { deliverables: ['doc_note'] })], 'doc_note')?.id).toBe('b');
    expect(linkedTemplate([t('a')], 'doc_note')).toBeUndefined();
  });
  it('la phrase d’origine ne se dit que pour un modèle hérité', () => {
    expect(originLine(t('h', { inheritedFrom: { key: 'org.parent', name: 'Méthode Maison' } }))).toBe('Modèle de la méthode d’origine « Méthode Maison »');
    expect(originLine(t('p'))).toBeNull();
  });
});
