/**
 * EQUIPE-DROITS, S2c-2a, point A — écritures « selon le paramètre » : la Modification les ouvre, mais certaines valeurs
 * de paramètre font disparaître ou revenir une chose entière. Trois fonctions pures disent quand ; une constante dit la
 * méthode dont le droit est alors exigé. Noyau pur : le service les appellera en S3a, à l'origine seulement (jamais au
 * rejeu, tranché en S3b).
 */
import { describe, expect, it } from 'vitest';
import { PROFILE_DELETE_METHODS, PROFILE_EDIT_METHODS, PROFILE_PARAMETER_DELETE_METHODS, dueRepeatNeedsDelete, profileRightOf, surveyAnswerNeedsDelete, surveyOpenNeedsDelete } from '../../src/core/access';
import { RULES } from './equipe-droits-s2b-monde';

/** Méthode « selon le paramètre » → méthode dont le droit est exigé, recopiée en clair (décision de la coordination, D-276). */
const REQUIRED: Record<string, string> = {
  'automation.setDueRepeat': 'items.delete',
  'survey.answer': 'survey.removeResponse',
  'survey.importResponse': 'survey.removeResponse',
  'survey.open': 'survey.removeResponse',
};
/** Fonction pure que la raison de chaque méthode doit nommer. */
const FUNCTION_OF: Record<string, string> = {
  'automation.setDueRepeat': 'dueRepeatNeedsDelete',
  'survey.answer': 'surveyAnswerNeedsDelete',
  'survey.importResponse': 'surveyAnswerNeedsDelete',
  'survey.open': 'surveyOpenNeedsDelete',
};
/** Seule méthode « selon le paramètre » sans fonction : son service redécide `items.delete` pour le compte (demande 2 de S2c-1). */
const REDECIDED = 'connectors.apply';

/**
 * Méthodes « selon le paramètre » trouvées par S2c-2b : la fonction est **proposée, pas codée** (demande à la coordination) ;
 * elles restent à leur place, sans clé dans la constante tant que la demande n'est pas tranchée. Nommées en clair.
 */
const PROPOSED = ['documents.updateTemplate', 'recordings.recordConsent', 'recordings.recoverCapture', 'timesheets.setFor'];

const anyValue = (v: unknown) => v as never;

describe('S2c-2a, point A : `dueRepeatNeedsDelete`', () => {
  const RULE = { unit: 'week', every: 1 };

  it('vraie quand la série en service est mise de côté (`rule: null`), ou quand la série mise de côté revient (règle donnée)', () => {
    expect(dueRepeatNeedsDelete({ rule: null, existing: 'active' })).toBe(true);
    expect(dueRepeatNeedsDelete({ rule: RULE, existing: 'aside' })).toBe(true);
  });

  it('fausse quand rien ne disparaît ni ne revient', () => {
    expect(dueRepeatNeedsDelete({ rule: null, existing: 'none' })).toBe(false);
    expect(dueRepeatNeedsDelete({ rule: null, existing: 'aside' })).toBe(false);
    expect(dueRepeatNeedsDelete({ rule: RULE, existing: 'none' })).toBe(false);
    expect(dueRepeatNeedsDelete({ rule: RULE, existing: 'active' })).toBe(false);
  });

  it('la règle n’est pas validée ici : toute valeur autre que `null` vaut « règle donnée »', () => {
    for (const rule of [undefined, 0, '', false, 'n’importe quoi', {}, []]) {
      expect(dueRepeatNeedsDelete({ rule, existing: 'aside' }), String(rule)).toBe(true);
      expect(dueRepeatNeedsDelete({ rule, existing: 'active' }), String(rule)).toBe(false);
      expect(dueRepeatNeedsDelete({ rule, existing: 'none' }), String(rule)).toBe(false);
    }
  });

  it('au plus prudent : tout autre état de la série répond vrai, `paused` et `unreadable` compris, règle donnée ou non', () => {
    for (const existing of ['paused', 'unreadable', 'archived', 'ACTIVE', '', undefined, null, 0, true, {}]) {
      expect(dueRepeatNeedsDelete({ rule: null, existing: anyValue(existing) }), String(existing)).toBe(true);
      expect(dueRepeatNeedsDelete({ rule: RULE, existing: anyValue(existing) }), String(existing)).toBe(true);
    }
    expect(dueRepeatNeedsDelete(anyValue(null))).toBe(true);
    expect(dueRepeatNeedsDelete(anyValue(undefined))).toBe(true);
    expect(dueRepeatNeedsDelete(anyValue('active'))).toBe(true);
  });
});

describe('S2c-2a, point A : `surveyOpenNeedsDelete`', () => {
  it('pour un objet, vraie si et seulement si `discardBallots === true` : le service ne jette rien pour une autre valeur', () => {
    expect(surveyOpenNeedsDelete({ discardBallots: true })).toBe(true);
    for (const discardBallots of [false, undefined, null, 1, 'true', 'oui', {}, []]) {
      expect(surveyOpenNeedsDelete({ discardBallots: anyValue(discardBallots) }), String(discardBallots)).toBe(false);
    }
    expect(surveyOpenNeedsDelete({})).toBe(false);
  });

  it('au plus prudent : une entrée qui n’est pas un objet répond vrai, comme les deux autres fonctions', () => {
    expect(surveyOpenNeedsDelete(anyValue(null))).toBe(true);
    expect(surveyOpenNeedsDelete(anyValue(undefined))).toBe(true);
    expect(surveyOpenNeedsDelete(anyValue('true'))).toBe(true);
  });
});

describe('S2c-2a, point A : `surveyAnswerNeedsDelete`', () => {
  it('fausse sans choix ou pour « garder les deux »', () => {
    expect(surveyAnswerNeedsDelete({})).toBe(false);
    expect(surveyAnswerNeedsDelete({ onDuplicate: undefined })).toBe(false);
    expect(surveyAnswerNeedsDelete({ onDuplicate: 'keep' })).toBe(false);
  });

  it('vraie pour « remplacer », même sans réponse du même nom (prudence assumée)', () => {
    expect(surveyAnswerNeedsDelete({ onDuplicate: 'replace' })).toBe(true);
  });

  it('au plus prudent : toute autre valeur répond vrai', () => {
    for (const onDuplicate of ['Replace', 'KEEP', 'merge', '', null, 0, false, true, {}, []]) {
      expect(surveyAnswerNeedsDelete({ onDuplicate: anyValue(onDuplicate) }), String(onDuplicate)).toBe(true);
    }
    expect(surveyAnswerNeedsDelete(anyValue(null))).toBe(true);
    expect(surveyAnswerNeedsDelete(anyValue(undefined))).toBe(true);
    expect(surveyAnswerNeedsDelete(anyValue('keep'))).toBe(true);
  });
});

describe('S2c-2a, point A : `PROFILE_PARAMETER_DELETE_METHODS`', () => {
  it('quatre méthodes, chacune liée en clair à la méthode dont le droit est exigé', () => {
    expect(PROFILE_PARAMETER_DELETE_METHODS).toEqual(REQUIRED);
  });

  it('chaque clé est une écriture du catalogue que la Modification ouvre ; chaque méthode exigée demande la Suppression : elle est dans `PROFILE_DELETE_METHODS` ou c’est `items.delete`', () => {
    for (const [m, required] of Object.entries(PROFILE_PARAMETER_DELETE_METHODS)) {
      expect(RULES.get(m)?.nature, m).toBe('write');
      expect(profileRightOf(m), m).toBe('edit');
      expect(RULES.get(required)?.nature, required).toBe('write');
      expect(required === 'items.delete' || (PROFILE_DELETE_METHODS as readonly string[]).includes(required), `${m} → ${required}`).toBe(true);
      expect(profileRightOf(required), required).toBe('delete');
    }
  });

  it('toute raison « SELON LE PARAMÈTRE » de la liste fermée est une clé de la constante, ou `connectors.apply` (redécision de `items.delete`), ou une méthode de S2c-2b dont la fonction est proposée, nommée en clair', () => {
    const marked = Object.entries(PROFILE_EDIT_METHODS).filter(([, reason]) => reason !== null && reason.includes('SELON LE PARAMÈTRE')).map(([m]) => m);
    for (const m of marked) {
      expect(PROFILE_EDIT_METHODS[m]!.startsWith('SELON LE PARAMÈTRE'), m).toBe(true);
      expect(m === REDECIDED || PROPOSED.includes(m) || Object.hasOwn(PROFILE_PARAMETER_DELETE_METHODS, m), m).toBe(true);
    }
    expect(marked.filter((m) => m !== REDECIDED && !Object.hasOwn(PROFILE_PARAMETER_DELETE_METHODS, m)).sort()).toEqual(PROPOSED);
    for (const m of PROPOSED) {
      expect(PROFILE_EDIT_METHODS[m]!.startsWith('SELON LE PARAMÈTRE (fonction proposée, non codée : demande S2c-2b n° '), m).toBe(true);
      expect(Object.hasOwn(PROFILE_PARAMETER_DELETE_METHODS, m), m).toBe(false);
    }
    expect(marked).toContain(REDECIDED);
    expect(Object.hasOwn(PROFILE_PARAMETER_DELETE_METHODS, REDECIDED)).toBe(false);
    expect(PROFILE_EDIT_METHODS[REDECIDED]).toContain('items.delete');
  });

  it('chaque clé de la constante est dans la liste fermée ; sa raison commence par « SELON LE PARAMÈTRE » et nomme sa fonction et la méthode exigée', () => {
    for (const [m, required] of Object.entries(PROFILE_PARAMETER_DELETE_METHODS)) {
      expect(Object.hasOwn(PROFILE_EDIT_METHODS, m), m).toBe(true);
      const reason = PROFILE_EDIT_METHODS[m];
      expect(typeof reason, m).toBe('string');
      expect(reason!.startsWith('SELON LE PARAMÈTRE'), m).toBe(true);
      expect(reason, m).toContain(`\`${FUNCTION_OF[m]}\``);
      expect(reason, m).toContain(`\`${required}\``);
    }
  });
});
