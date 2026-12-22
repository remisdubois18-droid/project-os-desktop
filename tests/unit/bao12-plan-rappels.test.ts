/**
 * BAO-12, étape 3 — plan de communication. Une ligne du plan est un élément d'un type déclaré par le bloc, avec une échéance
 * (rôle `due`) : elle entre d'elle-même dans les rappels existants (`computeReminders`, **sans changement** de
 * `src/core/reminders/**`). Le plan garde le titre d'une communication du projet ; une communication renommée ou archivée est
 * signalée, jamais devinée.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays } from '../../src/core/domain/dates';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin';
import { computeReminders, type ReminderProject } from '../../src/core/reminders/compute';
import { computeCommunicationPlan, recommendedStakeholderAdditions, resolveStakeholdersConfig, validateStakeholdersConfig, withRecommendedStakeholders } from '../../src/core/stakeholders';
import { element, methodeEssai, partie } from '../fixtures/bao12/methode';

const today = '2026-10-28'; // mercredi
const def = methodeEssai();
const config = resolveStakeholdersConfig(def).config!;
const claire = partie('Claire');
const ligne = (title: string, fields: Record<string, unknown>, extra: Partial<Item> = {}) => element('communication_prevue', title, fields, { state: 'a_faire', ...extra });
const projet = (items: Item[]): ReminderProject => ({ id: 'p1', name: 'Refonte', definition: def, items });
const refs = (r: ReturnType<typeof computeReminders>, key: 'overdue' | 'soon') => r.groups.find((g) => g.key === key)!.lines.map((l) => l.ref);

describe('exemple recommandé : type du plan', () => {
  it('ajoute le type « Communication prévue », ses statuts et la partie « plan » du bloc ; définition valide', () => {
    expect(validateMethodDefinition(def).issues).toEqual([]);
    expect(config.plan).toEqual({ typeKey: 'communication_prevue', audienceField: 'destinataire', communicationField: 'communication' });
    const type = def.objectTypes.find((t) => t.key === 'communication_prevue')!;
    expect(type.roles).toMatchObject({ due: 'echeance' });
    expect(type.fields.find((f) => f.key === 'destinataire')).toMatchObject({ type: 'reference', refType: 'partie_prenante' });
    expect(type.fields.find((f) => f.key === 'communication')).toMatchObject({ type: 'text' });
    // Aucune coordonnée, aucun envoi : ni courriel ni téléphone dans le type du plan.
    expect(type.fields.map((f) => `${f.key} ${f.label} ${f.type}`).join(' ')).not.toMatch(/courriel|mail|t[ée]l[ée]phone|adresse|url/i);
    expect(recommendedStakeholderAdditions({ ...structuredClone(simpleMethod_1_3_0), key: 'test.x', version: '1.0.0' })).toEqual(
      expect.arrayContaining(['type d’élément « Communication prévue »', 'statuts « Suivi du plan de communication »', 'plan de communication (« Plan de communication »)']),
    );
  });

  it('un bloc sans plan reçoit le plan ; un plan déjà là n’est pas remplacé ; un type de même clé qui ne convient pas n’est ni remplacé ni désigné', () => {
    const sans = structuredClone(def);
    delete (sans.modules!.stakeholders as { plan?: unknown }).plan;
    expect(resolveStakeholdersConfig(withRecommendedStakeholders(sans)).config!.plan?.typeKey).toBe('communication_prevue');

    // Un plan déjà configuré sur un autre type reste tel quel, et le type de l'exemple n'est pas ajouté pour autant.
    const mien = structuredClone(def);
    const copie = structuredClone(mien.objectTypes.find((t) => t.key === 'communication_prevue')!);
    mien.objectTypes = mien.objectTypes.filter((t) => t.key !== 'communication_prevue');
    mien.objectTypes.push({ ...copie, key: 'ma_communication', label: 'Ma communication', refPrefix: 'MC' });
    (mien.modules!.stakeholders as { plan: { typeKey: string } }).plan.typeKey = 'ma_communication';
    expect(validateMethodDefinition(mien).issues).toEqual([]);
    const garde = withRecommendedStakeholders(mien);
    expect(resolveStakeholdersConfig(garde).config!.plan).toEqual({ typeKey: 'ma_communication', audienceField: 'destinataire', communicationField: 'communication' });
    expect(garde.objectTypes.some((t) => t.key === 'communication_prevue')).toBe(false);
    expect(recommendedStakeholderAdditions(mien)).toEqual([]);

    const autre: MethodDefinition = { ...structuredClone(simpleMethod_1_3_0), key: 'test.autre', version: '1.0.0' };
    autre.objectTypes.push({ key: 'communication_prevue', label: 'Autre chose', pluralLabel: 'Autres choses', refPrefix: 'AU', traits: [], fields: [] });
    const after = withRecommendedStakeholders(autre);
    expect(after.objectTypes.find((t) => t.key === 'communication_prevue')).toEqual({ key: 'communication_prevue', label: 'Autre chose', pluralLabel: 'Autres choses', refPrefix: 'AU', traits: [], fields: [] });
    const cfg = resolveStakeholdersConfig(after);
    expect(cfg.issues).toEqual([]);
    expect(cfg.config!.plan).toBeUndefined();
    expect(recommendedStakeholderAdditions(autre).join(' ')).not.toContain('plan de communication');
  });

  it('bloc : type du plan sans échéance, destinataire qui ne vise pas une partie prenante, communication non textuelle : problème nommé', () => {
    const messages = (change: (d: MethodDefinition, plan: Record<string, string>) => void) => {
      const d = structuredClone(def);
      change(d, (d.modules!.stakeholders as { plan: Record<string, string> }).plan);
      return validateStakeholdersConfig(d.modules!.stakeholders, d).issues.map((i) => `${i.path} : ${i.message}`);
    };
    const planType = (d: MethodDefinition) => d.objectTypes.find((t) => t.key === 'communication_prevue')!;
    expect(messages((d) => delete planType(d).roles!.due)).toEqual([
      'modules.stakeholders.plan.typeKey : Le type « Communication prévue » doit avoir une échéance (rôle « échéance »), pour entrer dans les rappels.',
    ]);
    expect(messages((d) => (planType(d).fields.find((f) => f.key === 'destinataire')!.refType = 'action'))).toEqual([
      'modules.stakeholders.plan.audienceField : Destinataire : le champ « Destinataire » doit désigner un type de partie prenante.',
    ]);
    expect(messages((_d, plan) => (plan.communicationField = 'echeance'))).toEqual([
      'modules.stakeholders.plan.communicationField : Communication : le champ « Échéance » doit être de type text (actuellement date).',
    ]);
    expect(messages((_d, plan) => (plan.typeKey = 'partie_prenante'))[0]).toContain('le plan de communication demande un autre type');
  });
});

describe('rappels existants, sans changement de leur code', () => {
  it('échéance dans l’horizon : « Échéances proches » ; dépassée : « En retard » ; hors horizon ou faite : rien', () => {
    const proche = ligne('Point d’étape', { echeance: addDays(today, 2), destinataire: claire.id });
    const retard = ligne('Lettre d’information', { echeance: addDays(today, -1), destinataire: claire.id });
    const loin = ligne('Bilan', { echeance: addDays(today, 30) });
    const faite = ligne('Lancement', { echeance: addDays(today, -5) }, { state: 'faite' });
    const annulee = ligne('Annulée', { echeance: addDays(today, 1) }, { state: 'annulee' });
    const r = computeReminders([projet([claire, proche, retard, loin, faite, annulee])], today);
    expect(refs(r, 'soon')).toEqual([proche.ref]);
    expect(refs(r, 'overdue')).toEqual([retard.ref]);
    expect(r.total).toBe(2);
    expect(r.groups.find((g) => g.key === 'soon')!.lines[0]).toMatchObject({ itemId: proche.id, title: 'Point d’étape', date: addDays(today, 2), projectName: 'Refonte' });
    // La même ligne, une fois l'échéance dépassée, passe de « proches » à « en retard ».
    const plusTard = computeReminders([projet([claire, proche])], addDays(today, 3));
    expect(refs(plusTard, 'soon')).toEqual([]);
    expect(refs(plusTard, 'overdue')).toEqual([proche.ref]);
  });
});

describe('plan de communication', () => {
  const coms = [
    { id: 'c1', title: 'Point d’avancement', archived: false },
    { id: 'c2', title: 'Ancien modèle', archived: true },
    { id: 'c3', title: 'Doublon', archived: false },
    { id: 'c4', title: 'doublon ', archived: false },
  ];
  const l1 = ligne('Point mensuel', { echeance: '2026-11-05', destinataire: claire.id, communication: 'point d’avancement' });
  const l2 = ligne('Lettre', { echeance: '2026-10-20', destinataire: 'inconnu', communication: 'Titre renommé depuis' });
  const l3 = ligne('Rappel', { communication: 'Ancien modèle' });
  const l4 = ligne('Faite en retard', { echeance: '2026-10-01' }, { state: 'faite' });
  const l5 = ligne('Ambiguë', { echeance: '2026-11-05', communication: 'Doublon' });
  const plan = computeCommunicationPlan(def, config, [claire, l1, l2, l3, l4, l5], coms, today)!;
  const row = (id: string) => plan.rows.find((r) => r.id === id)!;

  it('lignes triées par échéance (sans date en dernier), puis par référence', () => {
    expect(plan.rows.map((r) => r.id)).toEqual([l4.id, l2.id, l1.id, l5.id, l3.id]);
    expect(plan).toMatchObject({ typeKey: 'communication_prevue', dueLabel: 'Échéance', audienceLabel: 'Destinataire', communicationLabel: 'Communication' });
  });

  it('destinataire : la partie prenante lue ; référence vers un élément non lu ou supprimé : signalée', () => {
    expect(row(l1.id).audience).toEqual({ status: 'found', id: claire.id, ref: claire.ref, title: 'Claire' });
    expect(row(l2.id).audience).toEqual({ status: 'missing' });
    expect(row(l3.id).audience).toEqual({ status: 'none' });
  });

  it('communication retrouvée par son titre (casse, accents, espaces) ; renommée ou archivée : signalée, jamais devinée', () => {
    expect(row(l1.id).communication).toEqual({ status: 'found', title: 'point d’avancement', id: 'c1' });
    expect(row(l2.id).communication).toEqual({ status: 'missing', title: 'Titre renommé depuis' });
    expect(row(l3.id).communication).toEqual({ status: 'archived', title: 'Ancien modèle' });
    expect(row(l4.id).communication).toEqual({ status: 'none' });
    expect(row(l5.id).communication).toEqual({ status: 'ambiguous', title: 'Doublon' });
  });

  it('retard : échéance dépassée et ligne encore ouverte seulement', () => {
    expect(plan.rows.filter((r) => r.late).map((r) => r.id)).toEqual([l2.id]);
    expect(row(l4.id)).toMatchObject({ late: false, due: '2026-10-01' });
  });

  it('communications non lues (lecture en échec) : état « non lu », jamais « introuvable »', () => {
    const sansLecture = computeCommunicationPlan(def, config, [claire, l1, l4], null, today)!;
    expect(sansLecture.rows.find((r) => r.id === l1.id)!.communication).toEqual({ status: 'unread', title: 'point d’avancement' });
    expect(sansLecture.rows.find((r) => r.id === l4.id)!.communication).toEqual({ status: 'none' });
  });

  it('sans plan configuré : rien', () => {
    const { plan: _plan, ...sans } = config;
    expect(computeCommunicationPlan(def, sans, [l1], coms, today)).toBeNull();
  });
});
