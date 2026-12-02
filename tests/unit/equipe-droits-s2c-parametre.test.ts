/**
 * EQUIPE-DROITS, S2c-2a, point A — écritures « selon le paramètre » : la Modification les ouvre, mais certaines valeurs
 * de paramètre font disparaître ou revenir une chose entière. Trois fonctions pures disent quand ; une constante dit la
 * méthode dont le droit est alors exigé. Noyau pur : le service les appellera en S3a, à l'origine seulement (jamais au
 * rejeu, tranché en S3b).
 *
 * S2c-2c, point A : deux fonctions de plus (`templateUpdateNeedsDelete`, `timesheetEntriesNeedDelete`), six clés.
 */
import { describe, expect, it } from 'vitest';
import {
  PROFILE_DELETE_METHODS,
  PROFILE_EDIT_METHODS,
  PROFILE_PARAMETER_DELETE_METHODS,
  dueRepeatNeedsDelete,
  profilePlaceOf,
  profileRightOf,
  surveyAnswerNeedsDelete,
  surveyOpenNeedsDelete,
  templateUpdateNeedsDelete,
  timesheetEntriesNeedDelete,
} from '../../src/core/access';
import { RULES } from './equipe-droits-s2b-monde';

/** Méthode « selon le paramètre » → méthode dont le droit est exigé, recopiée en clair (décision de la coordination, D-276). */
const REQUIRED: Record<string, string> = {
  'automation.setDueRepeat': 'items.delete',
  'documents.updateTemplate': 'documents.discardTemplateDraft',
  'survey.answer': 'survey.removeResponse',
  'survey.importResponse': 'survey.removeResponse',
  'survey.open': 'survey.removeResponse',
  'timesheets.setFor': 'timesheets.erasePerson',
};
/** Fonction pure que la raison de chaque méthode doit nommer. */
const FUNCTION_OF: Record<string, string> = {
  'automation.setDueRepeat': 'dueRepeatNeedsDelete',
  'documents.updateTemplate': 'templateUpdateNeedsDelete',
  'survey.answer': 'surveyAnswerNeedsDelete',
  'survey.importResponse': 'surveyAnswerNeedsDelete',
  'survey.open': 'surveyOpenNeedsDelete',
  'timesheets.setFor': 'timesheetEntriesNeedDelete',
};
/**
 * Seule méthode exigée admise hors de `PROFILE_DELETE_METHODS` et de `items.delete`, et pour cette seule clé : la Suppression
 * hors des projets (`PROFILE_OUTSIDE_PROJECT_DELETE_METHODS`), toutes deux à la place « workspace » (S2c-2c).
 */
const OUTSIDE_PROJECT = { key: 'documents.updateTemplate', required: 'documents.discardTemplateDraft' };
/** Seule méthode « selon le paramètre » sans fonction : son service redécide `items.delete` pour le compte (demande 2 de S2c-1). */
const REDECIDED = 'connectors.apply';

/**
 * Méthodes « selon le paramètre » trouvées par S2c-2b : la fonction est **proposée, pas codée** (demande à la coordination) ;
 * elles restent à leur place, sans clé dans la constante tant que la demande n'est pas tranchée. Nommées en clair.
 * S2c-2c : la liste est **vide** — `documents.updateTemplate` et `timesheets.setFor` sont codées (point A) ;
 * `recordings.recordConsent` et `recordings.recoverCapture` restent des Modifications gardées (point B, décision 2 de la
 * coordination au moment C de S2c-2b). Toute raison « SELON LE PARAMÈTRE » a donc sa fonction, ou c'est `connectors.apply`.
 */
const PROPOSED: string[] = [];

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

describe('S2c-2c, point A : `templateUpdateNeedsDelete`', () => {
  it('vraie dès que `archived` est donné : `true` archive le modèle, `false` le fait revenir', () => {
    expect(templateUpdateNeedsDelete({ archived: true })).toBe(true);
    expect(templateUpdateNeedsDelete({ archived: false })).toBe(true);
  });

  it('fausse sans `archived` : seuls le nom ou la description changent', () => {
    expect(templateUpdateNeedsDelete({})).toBe(false);
    expect(templateUpdateNeedsDelete({ archived: undefined })).toBe(false);
    expect(templateUpdateNeedsDelete(anyValue({ templateId: 'm', name: 'Nom', description: 'Texte' }))).toBe(false);
  });

  it('au plus prudent : toute autre valeur de `archived` répond vrai, `null` compris ; une entrée qui n’est pas un objet aussi', () => {
    for (const archived of [null, 0, 1, '', 'true', 'false', 'non', NaN, {}, []]) {
      expect(templateUpdateNeedsDelete({ archived: anyValue(archived) }), String(archived)).toBe(true);
    }
    expect(templateUpdateNeedsDelete(anyValue(null))).toBe(true);
    expect(templateUpdateNeedsDelete(anyValue(undefined))).toBe(true);
    expect(templateUpdateNeedsDelete(anyValue('false'))).toBe(true);
    expect(templateUpdateNeedsDelete(anyValue(false))).toBe(true);
  });
});

describe('S2c-2c, point A : `timesheetEntriesNeedDelete`', () => {
  const cell = (quantity: unknown) => anyValue({ itemId: 'e', day: '2026-12-02', quantity });
  const one = (quantity: unknown) => timesheetEntriesNeedDelete({ entries: [cell(quantity)] });

  it('fausse pour un tableau vide, et quand toutes les cases portent un nombre fini strictement positif après l’arrondi du service', () => {
    expect(timesheetEntriesNeedDelete({ entries: [] })).toBe(false);
    for (const quantity of [0.005, 0.01, 0.5, 1, 7.5, 24, 1e6, Number.MAX_VALUE]) expect(one(quantity), String(quantity)).toBe(false);
    expect(timesheetEntriesNeedDelete({ entries: [cell(1), cell(0.25), cell(0.005)] })).toBe(false);
  });

  it('vraie pour une case à `null`, à zéro, ou négative : le service efface la ligne d’heures', () => {
    for (const quantity of [null, 0, -0, -0.01, -1, -1e6]) expect(one(quantity), String(quantity)).toBe(true);
  });

  it('vraie pour une valeur nulle après l’arrondi au centième du service (`roundAmount`) : 0,004 et 0,0049 ; fausse à partir de 0,005', () => {
    expect(one(0.004)).toBe(true);
    expect(one(0.0049)).toBe(true);
    expect(one(-0.004)).toBe(true);
    expect(one(Number.MIN_VALUE)).toBe(true);
    expect(one(0.005)).toBe(false);
    expect(one(0.01)).toBe(false);
  });

  it('au plus prudent : une valeur qui n’est pas un nombre fini répond vrai, quantité absente comprise', () => {
    for (const quantity of [undefined, NaN, Infinity, -Infinity, '0', '1', '', 'un', false, true, {}, [], [1], 1n]) expect(one(quantity), String(quantity)).toBe(true);
    expect(timesheetEntriesNeedDelete({ entries: [anyValue({ itemId: 'e', day: '2026-12-02' })] })).toBe(true);
    expect(timesheetEntriesNeedDelete({ entries: [anyValue({})] })).toBe(true);
  });

  it('une seule case qui efface suffit, où qu’elle soit dans le tableau', () => {
    expect(timesheetEntriesNeedDelete({ entries: [cell(null), cell(1), cell(2)] })).toBe(true);
    expect(timesheetEntriesNeedDelete({ entries: [cell(1), cell(0), cell(2)] })).toBe(true);
    expect(timesheetEntriesNeedDelete({ entries: [cell(1), cell(2), cell(0.004)] })).toBe(true);
    expect(timesheetEntriesNeedDelete({ entries: [cell(1), cell(2), cell('3')] })).toBe(true);
  });

  it('au plus prudent : une case qui n’est pas un objet répond vrai, case absente d’un tableau à trous comprise', () => {
    for (const bad of [null, undefined, 'case', 1, 0, true, false]) {
      expect(timesheetEntriesNeedDelete({ entries: [cell(1), anyValue(bad)] }), String(bad)).toBe(true);
      expect(timesheetEntriesNeedDelete({ entries: [anyValue(bad), cell(1)] }), String(bad)).toBe(true);
    }
    // Tableaux à trous : `some` et `every` sautent les cases absentes ; le parcours par indice les voit.
    const holeInside: unknown[] = [cell(1), cell(2), cell(3)];
    delete holeInside[1];
    expect(holeInside).toHaveLength(3);
    expect(timesheetEntriesNeedDelete({ entries: anyValue(holeInside) })).toBe(true);
    const holeAtEnd: unknown[] = [cell(1)];
    holeAtEnd.length = 2;
    expect(timesheetEntriesNeedDelete({ entries: anyValue(holeAtEnd) })).toBe(true);
    expect(timesheetEntriesNeedDelete({ entries: anyValue(new Array(1)) })).toBe(true);
  });

  it('au plus prudent : `entries` qui n’est pas un tableau répond vrai ; une entrée qui n’est pas un objet aussi', () => {
    for (const entries of [undefined, null, 'cases', 0, 1, true, {}, { length: 0 }, { 0: { quantity: 1 }, length: 1 }, new Set([{ quantity: 1 }])]) {
      expect(timesheetEntriesNeedDelete({ entries: anyValue(entries) }), String(entries)).toBe(true);
    }
    expect(timesheetEntriesNeedDelete(anyValue({}))).toBe(true);
    expect(timesheetEntriesNeedDelete(anyValue(null))).toBe(true);
    expect(timesheetEntriesNeedDelete(anyValue(undefined))).toBe(true);
    expect(timesheetEntriesNeedDelete(anyValue('entries'))).toBe(true);
    expect(timesheetEntriesNeedDelete(anyValue([{ quantity: 1 }]))).toBe(true);
  });
});

describe('S2c-2a, point A : `PROFILE_PARAMETER_DELETE_METHODS`', () => {
  it('six méthodes, chacune liée en clair à la méthode dont le droit est exigé', () => {
    expect(PROFILE_PARAMETER_DELETE_METHODS).toEqual(REQUIRED);
  });

  it('chaque clé est une écriture du catalogue que la Modification ouvre ; chaque méthode exigée demande la Suppression : elle est dans `PROFILE_DELETE_METHODS`, ou c’est `items.delete`, ou, pour la seule `documents.updateTemplate`, la seule `documents.discardTemplateDraft`', () => {
    for (const [m, required] of Object.entries(PROFILE_PARAMETER_DELETE_METHODS)) {
      expect(RULES.get(m)?.nature, m).toBe('write');
      expect(profileRightOf(m), m).toBe('edit');
      expect(RULES.get(required)?.nature, required).toBe('write');
      const outside = m === OUTSIDE_PROJECT.key && required === OUTSIDE_PROJECT.required;
      expect(outside || required === 'items.delete' || (PROFILE_DELETE_METHODS as readonly string[]).includes(required), `${m} → ${required}`).toBe(true);
      expect(profileRightOf(required), required).toBe('delete');
    }
    expect((PROFILE_DELETE_METHODS as readonly string[]).includes(OUTSIDE_PROJECT.required)).toBe(false);
  });

  it('`documents.updateTemplate` et `documents.discardTemplateDraft` sont toutes deux hors des projets (place « workspace ») ; `timesheets.setFor` et `timesheets.erasePerson` sont à la même rubrique, Temps', () => {
    const placeOf = (m: string) => profilePlaceOf(m, RULES.get(m));
    expect(placeOf('documents.updateTemplate')).toEqual({ kind: 'workspace' });
    expect(placeOf('documents.discardTemplateDraft')).toEqual({ kind: 'workspace' });
    expect(placeOf('timesheets.setFor')).toMatchObject({ kind: 'rubric', rubric: 'temps' });
    expect(placeOf('timesheets.erasePerson')).toMatchObject({ kind: 'rubric', rubric: 'temps' });
    expect(placeOf('timesheets.setFor')).toEqual(placeOf('timesheets.erasePerson'));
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
