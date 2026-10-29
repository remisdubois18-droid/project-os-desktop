/**
 * CORR-AUDIT-47 (points 9 et 10) — enchaînements réels de gestes de l'assistant « Créer ma méthode », joués sur les fonctions
 * pures que l'écran appelle (`guided-flow.ts`), puis sur le brouillon construit (`buildGuidedDraft`).
 */
import { describe, expect, it } from 'vitest';
import { emptyAnswers, buildGuidedDraft, infosOf, validateAnswers, viewAvailability, type GuidedAnswers } from '../../src/core/studio/guided';
import { pageProblem, withGenre, withInfo, withOtherNames, withStages, withView } from '../../src/renderer/features/studio/guided-flow';

const base = (): GuidedAnswers => ({ ...emptyAnswers(), name: 'Ma méthode' });

describe('point 9 — retirer le premier nom de « Autre chose »', () => {
  it('les choix de chaque nom restent attachés à leur nom', () => {
    let a = withGenre(base(), 'autre', true); // [''] 
    a = withOtherNames(a, ['Contrat', 'Dossier']);
    a = withStages(a, 'autre:0', { kind: 'free' }); // le premier (principal) en tableau libre
    a = withInfo(a, 'autre:1', 'priorite', false); // une information de moins pour le second
    // geste réel de l'écran : « Retirer le nom 1 »
    a = withOtherNames(a, ['Dossier'], 0);
    expect(a.otherNames).toEqual(['Dossier']);
    // « Dossier » (devenu autre:0) garde SES choix : étapes proposées, sans « priorité » ; il ne reprend pas le tableau libre de « Contrat »
    expect(a.kinds['autre:0']?.stages?.kind ?? 'default').toBe('default');
    expect(infosOf(a, 'autre:0')).not.toContain('priorite');
    expect(infosOf(a, 'autre:0')).toContain('echeance');
    expect(Object.keys(a.kinds)).not.toContain('autre:1');
  });
  it('retirer le dernier nom ne touche pas aux choix du premier', () => {
    let a = withGenre(base(), 'autre', true);
    a = withOtherNames(a, ['Contrat', 'Dossier']);
    a = withInfo(a, 'autre:0', 'priorite', false);
    a = withOtherNames(a, ['Contrat'], 1);
    expect(infosOf(a, 'autre:0')).not.toContain('priorite');
  });
});

describe('point 10 — dates décochées : calendrier et planning retirés', () => {
  const cocheDates = (): GuidedAnswers => {
    let a = withGenre(base(), 'action', true);
    a = withView(a, 'calendar', true);
    a = withView(a, 'timeline', true);
    return a;
  };
  it('décocher échéance et début retire le calendrier et le planning des réponses', () => {
    let a = cocheDates();
    a = withInfo(a, 'action', 'echeance', false);
    a = withInfo(a, 'action', 'debut', false);
    expect(viewAvailability(a).calendar.available).toBe(false);
    expect(a.views).not.toContain('calendar');
    expect(a.views).not.toContain('timeline');
  });
  it('page 6 : sans aucune vue construite, « Suivant » reste bloqué ; l’échéance décochée n’est pas rajoutée', () => {
    let a = withView(cocheDates(), 'list', false);
    a = withView(a, 'kanban', false);
    a = withInfo(a, 'action', 'echeance', false);
    a = withInfo(a, 'action', 'debut', false);
    expect(pageProblem(a, { page: 'vues', sub: 0 })).not.toBeNull();
    expect(validateAnswers(a).some((i) => i.path === 'views')).toBe(true);
  });
  it('avec la liste gardée, le brouillon ne contient ni calendrier ni planning ni champ Échéance', () => {
    let a = cocheDates();
    a = withInfo(a, 'action', 'echeance', false);
    a = withInfo(a, 'action', 'debut', false);
    const def = buildGuidedDraft(a);
    expect(def.views.map((v) => v.kind)).toEqual(['list']);
    const action = def.objectTypes.find((t) => t.key.startsWith("action"))!;
    expect(action.fields.some((f) => f.type === 'date' && /ch[ée]ance/i.test(f.label))).toBe(false);
  });
});
