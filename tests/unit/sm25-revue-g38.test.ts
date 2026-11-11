/** Revue adverse G38 — SM-23 (essai) et SM-25 (assistant). Chaque essai rouge = défaut confirmé. */
import { describe, expect, it } from 'vitest';
import { validateMethodDraft } from '../../src/core/domain/method-validation';
import { buildWizardDefinition, emptyWizardAnswers, validateWizard, wizardSteps, type WizardAnswers, type WizardRule } from '../../src/core/studio/wizard-model';
import { removeItem, setStepsText } from '../../src/renderer/features/studio/wizard-flow';

const base = (o: Partial<WizardAnswers> = {}): WizardAnswers => ({ ...emptyWizardAnswers(), name: 'M', stepsText: 'A\nB\nC', ...o });
const verdict = (a: WizardAnswers) => {
  const pre = validateWizard(a);
  if (pre.length > 0) return { pre: pre.map((i) => i.message), built: null as null | string[] };
  try {
    const v = validateMethodDraft(buildWizardDefinition(a));
    return { pre: [], built: v.issues.map((i) => `${i.path}: ${i.message}`) };
  } catch (e) {
    return { pre: [], built: [`THROW ${(e as Error).message}`] };
  }
};

describe('SM-25 — définitions saisissables refusées par method-validation', () => {
  it('Y1 : toutes les combinaisons règle (modèle × cible × effet) sur une méthode complète passent le juge', () => {
    const effects = ['require', 'make_optional', 'include', 'exclude'] as const;
    const bad: string[] = [];
    const targets = ['deliverable:0', 'deliverable:1', 'meeting:0', 'meeting:1'];
    for (const t1 of ['criticite', 'point'] as const)
      for (const tg of targets)
        for (const ef of effects)
          for (const req of [true, false]) {
            const a = base({
              validations: { 0: 'V0', 1: 'V1' },
              documents: [{ label: 'D0', step: 0, required: req }, { label: 'D1', step: 1, required: !req }],
              meetings: [{ label: 'R0', step: 0, required: req }, { label: 'R1', step: null, required: !req }],
              levelsText: 'Bas\nHaut',
              rules: [{ template: t1, target: tg, effect: ef } as WizardRule],
            });
            const v = verdict(a);
            if (v.pre.length === 0 && v.built && v.built.length > 0) bad.push(`${t1}/${tg}/${ef}/req=${req}: ${v.built.join(' | ')}`);
          }
    expect(bad).toEqual([]);
  });

  it('Y2 : deux règles (criticité + point) sur la même cible, effets opposés', () => {
    const bad: string[] = [];
    for (const e1 of ['require', 'make_optional', 'include', 'exclude'] as const)
      for (const e2 of ['require', 'make_optional', 'include', 'exclude'] as const) {
        const a = base({
          validations: { 0: 'V0' },
          documents: [{ label: 'D0', step: 0, required: true }],
          levelsText: 'Bas\nHaut',
          rules: [{ template: 'criticite', target: 'deliverable:0', effect: e1 }, { template: 'point', target: 'deliverable:0', effect: e2 }],
        });
        const v = verdict(a);
        if (v.pre.length === 0 && v.built && v.built.length > 0) bad.push(`${e1}/${e2}: ${v.built.join(' | ')}`);
      }
    expect(bad).toEqual([]);
  });

  it('Y3 : libellés en double (documents, réunions, points) ou à clé vide', () => {
    const cases: Record<string, WizardAnswers> = {
      docsDoublon: base({ documents: [{ label: 'Plan', step: 0, required: true }, { label: 'plan', step: 1, required: true }] }),
      docsDoublonMemeEtape: base({ documents: [{ label: 'Plan', step: 0, required: true }, { label: 'Plan', step: 0, required: false }] }),
      reunionsDoublon: base({ meetings: [{ label: 'Point', step: 0, required: true }, { label: 'Point', step: 1, required: true }] }),
      pointsDoublon: base({ validations: { 0: 'Valider', 1: 'Valider' } }),
      pointNomEtape: base({ validations: { 0: 'A' } }),
      ponctuation: base({ stepsText: '???\n!!!\n...' }),
      accents: base({ stepsText: 'Étude\nEtude 2' , validations: { 0: 'é', 1: 'e' } }),
      docVsReunion: base({ documents: [{ label: 'Bilan', step: 0, required: true }], meetings: [{ label: 'Bilan', step: 0, required: true }] }),
      niveauxClesProches: base({ levelsText: 'A b\nA-b\nA_b' }),
      niveauxClesSymboles: base({ levelsText: '+\n++\n+++' }),
      etapeNomCle: base({ stepsText: 'Clôture\nFin\nMéthode' }),
    };
    const bad: string[] = [];
    for (const [k, a] of Object.entries(cases)) {
      const v = verdict(a);
      if (v.pre.length === 0 && v.built && v.built.length > 0) bad.push(`${k}: ${v.built.join(' | ')}`);
    }
    expect(bad).toEqual([]);
  });

  it('Y4 : une étape retirée du texte après choix des validations/documents (positions) : rien de rattaché en silence à une autre étape', () => {
    // La personne a coché la validation de « B » (position 1), un document sur « C » (position 2), puis retire la ligne « B » à la page 2.
    const avant = base({ validations: { 1: 'Valider B' } });
    const apres: WizardAnswers = setStepsText(avant, 'A\nC'); // = ce que fait WizardPages (relance 1 : réconciliation à chaque changement)
    const def = buildWizardDefinition(apres);
    const pt = def.phases.flatMap((p) => (p.points ?? []).map((x) => ({ step: p.label, label: x.label })));
    // « Valider B » ne doit pas se retrouver sur « C » : soit elle disparaît, soit elle est refusée.
    const rattacheAilleurs = pt.some((p) => p.label === 'Valider B' && p.step === 'C');
    expect({ erreurs: validateWizard(apres).length, rattacheAilleurs }).toEqual({ erreurs: 0, rattacheAilleurs: false });
  });

  it('Y5 : retirer un document n’emporte pas le document suivant dans une règle (removeItem)', () => {
    const a = base({
      validations: { 0: 'V0' },
      documents: [{ label: 'D0', step: 0, required: true }, { label: 'D1', step: 0, required: false }],
      levelsText: 'Bas\nHaut',
      rules: [{ template: 'criticite', target: 'deliverable:1', effect: 'require' }],
    });
    const b = removeItem(a, 'documents', 0);
    const rule = b.rules[0]!;
    // la règle doit soit viser encore D1 (position 0), soit être à rechoisir (cible vide)
    expect(rule.target === '' || rule.target === 'deliverable:0').toBe(true);
  });

  it('Y6 : retirer une réunion / un niveau / une validation après choix d’un modèle dépendant : plus de règle fantôme', () => {
    const a = base({ validations: { 0: 'V0' }, documents: [{ label: 'D0', step: 0, required: true }], levelsText: 'Bas\nHaut', rules: [{ template: 'point', target: 'deliverable:0', effect: 'require' }] });
    // La validation est décochée : le modèle « point » n’est plus offert, la règle doit être refusée par validateWizard (pas jetée en erreur dans build).
    const sans: WizardAnswers = { ...a, validations: {} };
    expect(validateWizard(sans).some((i) => i.path === 'rules')).toBe(true);
    // Niveaux effacés à la page 6 après avoir choisi le modèle criticité
    const b = { ...a, rules: [{ template: 'criticite' as const, target: 'deliverable:0', effect: 'require' as const }], levelsText: '' };
    expect(validateWizard(b).some((i) => i.path === 'rules')).toBe(true);
  });

  it('Y7 : un texte de plusieurs lignes dans un nom (collé) ou un nom de point de 120 signes n’est pas refusé par le juge', () => {
    const long = 'é'.repeat(120);
    const a = base({ name: long, stepsText: `${long}\nB`, validations: { 0: long }, documents: [{ label: long, step: 0, required: true }], meetings: [{ label: long, step: 1, required: true }], levelsText: `${long}\nHaut` });
    const v = verdict(a);
    expect(v.pre).toEqual([]);
    expect(v.built).toEqual([]);
  });

  it('Y8 : étapes seulement, 100 étapes, avec une validation sur la dernière', () => {
    const lines = Array.from({ length: 100 }, (_, i) => `Étape ${i + 1}`).join('\n');
    const a = base({ stepsText: lines, validations: { 99: 'V' }, documents: [{ label: 'D', step: 99, required: true }] });
    expect(verdict(a)).toEqual({ pre: [], built: [] });
    void wizardSteps;
  });
});
