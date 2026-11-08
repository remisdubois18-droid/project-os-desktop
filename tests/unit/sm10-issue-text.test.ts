/**
 * SM-10 (§22, ARB-I-28, ARB-I-11) — textes des problèmes de la méthode : messages de validation en français sans chemin
 * technique ni clé, phrase de comptage, bouton de publication. Fonctions pures de `src/core/studio/issue-text.ts`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { simpleMethod_1_6_0 } from '../../src/core/methods/builtin';
import { simulateMethod } from '../../src/core/studio/simulation';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import {
  BLOCKED_PUBLISH_SENTENCE,
  blockedPublishSentence,
  goLabel,
  locateProblems,
  moduleIssuesOf,
  problemsFromReports,
  problemsSentence,
  publishButtonLabel,
  reviewButtonLabel,
  translateDetails,
  translateIssueMessage,
  type Problem,
} from '../../src/core/studio/issue-text';

/** Situation d'E09 (ARB-I-28) : « Méthode Atelier » 1.0.0 et son erreur, injectée telle quelle (les contrôles sont ceux de SM-24). */
const E09: Problem[] = [
  { severity: 'blocking', target: 'document', path: 'documents[2]', message: 'le document « Procès-verbal de recette » est demandé pour un point qui n’existe plus.' },
  { severity: 'check', target: 'step', path: 'phases[0]', message: 'l’étape « Demande » n’a aucun point de validation.' },
  { severity: 'check', target: 'step', path: 'phases[3]', message: 'l’étape « Bilan » n’a aucun point de validation.' },
  { severity: 'check', target: 'document', path: 'documents[0]', message: 'le document obligatoire « Fiche de demande » est dans une étape sans point de validation.' },
  { severity: 'check', target: 'document', path: 'documents[4]', message: 'le document obligatoire « Bilan du projet » est dans une étape sans point de validation.' },
  { severity: 'check', target: 'document', path: 'documents[1]', message: 'le document « Planning » n’est demandé par aucun point ni aucune règle de la méthode.' },
];
const CORRECTED = E09.filter((p) => p.severity === 'check');

describe('messages de validation en français, sans chemin technique', () => {
  const ENGLISH = /\b(invalid|expected|received|undefined|too small|too big|unrecognized|input|option|string|number|array|object)\b/i;
  const TECHNICAL = /objectTypes|projectFields|workflows|\bphases\b|\[\d+\]|\.\d+\.|[a-z]+\.[a-z]+\.[a-z]/;
  const bad: { path: string; message: string }[] = (() => {
    const r = validateMethodDefinition({ key: 3, version: '1.0', name: '', description: 1, format: 'x', phases: 'a', objectTypes: [{ key: 'A b', label: 5, fields: [{ key: 'x', type: 'zzz' }] }] });
    return r.ok ? [] : (r.issues as { path: string; message: string }[]);
  })();

  it('le jeu d’essai produit bien des messages zod en anglais (le contrôle est réel)', () => {
    expect(bad.length).toBeGreaterThan(8);
    expect(bad.some((i) => ENGLISH.test(i.message))).toBe(true);
  });
  it('chaque message traduit est en français : ni anglais, ni chemin, ni clé', () => {
    for (const i of bad) {
      const out = translateIssueMessage(i.message, i.path);
      expect(out, `${i.path} : ${i.message}`).not.toMatch(ENGLISH);
      expect(out, i.path).not.toMatch(TECHNICAL);
      expect(out, i.path).toMatch(/^[A-ZÀÉÈ«L].*[.)]$/);
    }
  });
  it('un message déjà en français reste tel quel', () => {
    expect(translateIssueMessage('Libellé obligatoire.', 'name')).toBe('Libellé obligatoire.');
    expect(translateIssueMessage('Version attendue au format MAJEUR.MINEUR.CORRECTIF.', 'version')).toBe('Version attendue au format MAJEUR.MINEUR.CORRECTIF.');
  });
  it('les formes zod connues', () => {
    expect(translateIssueMessage('Invalid input: expected string, received undefined', 'objectTypes.0.pluralLabel')).toMatch(/obligatoire|absent/);
    expect(translateIssueMessage('Invalid input: expected string, received number', 'key')).toMatch(/forme attendue|valide/);
    expect(translateIssueMessage('Invalid option: expected one of "text"|"longtext"', 'objectTypes.0.fields.0.type')).toMatch(/choix|propos/);
    expect(translateIssueMessage('Too small: expected string to have >=1 characters', 'name')).toMatch(/court|vide/);
    expect(translateIssueMessage('Unrecognized key: "x"', '')).not.toMatch(/Unrecognized|"x"/);
  });
  it('seules les formes zod ancrées en début de message sont traduites : tout autre message reste tel quel (SM-10 relance, constat 4)', () => {
    for (const m of [
      'Something odd happened: expected foo',
      'Le champ « Priorité » doit proposer au moins une option.',
      'Option en double : urgent.',
      'Le champ « Statut » cite une option inconnue : x.',
      'Le champ « Input » est Required et Must être renseigné.',
    ]) {
      expect(translateIssueMessage(m, 'objectTypes[0].fields[0]'), m).toBe(m);
    }
  });
  it('les messages français du noyau qui contiennent « option » restent inchangés', () => {
    const msgs = [
      'Le champ « Priorité » doit proposer au moins une option.',
      'Option en double : x.',
      'Le champ « Priorité » cite une option inconnue : y.',
    ];
    for (const m of msgs) expect(translateIssueMessage(m, 'objectTypes[0].fields[1]')).toBe(m);
  });
});

describe('comptage d’ARB-I-28 sur le jeu injecté d’E09', () => {
  it('« 6 problèmes détectés : 1 bloquant, 5 à vérifier »', () => {
    expect(problemsSentence(E09)).toBe('6 problèmes détectés : 1 bloquant, 5 à vérifier');
    expect(reviewButtonLabel(E09)).toBe('Vérifier la méthode (6 problèmes)');
  });
  it('après correction : « 5 problèmes détectés : 0 bloquant, 5 à vérifier »', () => {
    expect(problemsSentence(CORRECTED)).toBe('5 problèmes détectés : 0 bloquant, 5 à vérifier');
    expect(reviewButtonLabel(CORRECTED)).toBe('Vérifier la méthode (5 problèmes)');
  });
  it('singulier et pluriel, jamais « (s) »', () => {
    expect(problemsSentence([CORRECTED[0]!])).toBe('1 problème détecté : 0 bloquant, 1 à vérifier');
    expect(problemsSentence([E09[0]!])).toBe('1 problème détecté : 1 bloquant, 0 à vérifier');
    expect(problemsSentence([E09[0]!, E09[0]!])).toBe('2 problèmes détectés : 2 bloquants, 0 à vérifier');
    expect(reviewButtonLabel([CORRECTED[0]!])).toBe('Vérifier la méthode (1 problème)');
    for (const t of [problemsSentence(E09), problemsSentence([]), reviewButtonLabel([]), reviewButtonLabel(E09)]) expect(t).not.toContain('(s)');
  });
  it('sans problème', () => {
    expect(problemsSentence([])).toBe('Aucun problème détecté.');
    expect(reviewButtonLabel([])).toBe('Vérifier la méthode');
  });
  it('le libellé du bouton « aller à » suit la cible', () => {
    expect(goLabel('document')).toBe('Aller au document');
    expect(goLabel('step')).toBe('Aller à l’étape');
    expect(goLabel('rule')).toBe('Aller à la règle de la méthode');
    expect(goLabel('element')).toBe('Aller à l’élément');
  });
});

describe('problèmes tirés des rapports du noyau', () => {
  it('les erreurs de validation bloquent, les alertes de simulation sont à vérifier, les informations ne comptent pas', () => {
    const list = problemsFromReports(
      [{ path: 'name', message: 'Libellé obligatoire.' }, { path: 'key', message: 'Invalid input: expected string, received number' }],
      [
        { rule: 'unusable_view', severity: 'warning', path: 'views[1].columns', message: 'La vue liste « Liste » n’affiche aucune colonne.' },
        { rule: 'free_board', severity: 'info', path: 'views[0]', message: 'Tableau libre.' },
      ],
    );
    expect(list.map((p) => p.severity)).toEqual(['blocking', 'blocking', 'check']);
    expect(list[1]!.message).not.toMatch(/Invalid|expected/);
    expect(problemsSentence(list)).toBe('3 problèmes détectés : 2 bloquants, 1 à vérifier');
    expect(list[2]!.path).toBe('views[1].columns');
  });
});

describe('barre de publication : les alertes que la publication refuse comptent comme bloquantes (P3)', () => {
  const def = structuredClone(simpleMethod_1_6_0);
  def.objectTypes[0]!.fields.push({ key: 'charge_test', label: 'Charge', type: 'number', min: 0, max: 100 });
  def.objectTypes[0]!.rules = [
    { key: 'r1', severity: 'error', message: 'Charge négative interdite', condition: { op: 'lt', field: 'charge_test', value: 0 } },
    { key: 'r2', severity: 'warning', message: 'Priorité inconnue', condition: { op: 'eq', field: 'charge_test', value: -5 } },
  ];
  const report = simulateMethod(def);
  it('le contrôle bloquant jamais satisfait est bloquant ; l’alerte jamais satisfaite reste à vérifier', () => {
    const rules = report.findings.filter((f) => f.rule === 'impossible_rule');
    expect(rules).toHaveLength(2);
    const list = problemsFromReports([], report.findings, def);
    const blocking = list.filter((p) => p.severity === 'blocking');
    expect(blocking).toHaveLength(1);
    expect(blocking[0]!.message).toContain('Charge négative interdite');
    expect(blocking[0]!.path).toBe('objectTypes[0].rules[0]');
    expect(list.filter((p) => p.severity === 'check').some((p) => p.message.includes('Priorité inconnue'))).toBe(true);
  });
  it('sans la définition, aucune alerte n’est promue (pas de devinette)', () => {
    expect(problemsFromReports([], report.findings).every((p) => p.severity === 'check')).toBe(true);
  });
});

describe('bouton de publication (ARB-I-11)', () => {
  it('sans point à vérifier : le texte actuel', () => {
    expect(publishButtonLabel('1.0.0', 0)).toBe('Publier définitivement la version 1.0.0');
  });
  it('avec des points à vérifier', () => {
    expect(publishButtonLabel('1.0.0', 5)).toBe('Publier définitivement la version 1.0.0 malgré 5 points à vérifier');
    expect(publishButtonLabel('1.1.0', 2)).toBe('Publier définitivement la version 1.1.0 malgré 2 points à vérifier');
  });
  it('au singulier, jamais « (s) »', () => {
    expect(publishButtonLabel('1.0.0', 1)).toBe('Publier définitivement la version 1.0.0 malgré 1 point à vérifier');
    for (const n of [0, 1, 4, 5]) expect(publishButtonLabel('1.0.0', n)).not.toContain('(s)');
  });
  it('la phrase du bloquant renvoie au problème', () => {
    expect(BLOCKED_PUBLISH_SENTENCE).toBe('Corrigez le problème bloquant avant de publier.');
    expect(blockedPublishSentence(1)).toBe('Corrigez le problème bloquant avant de publier.');
    expect(blockedPublishSentence(3)).toBe('Corrigez les problèmes bloquants avant de publier.');
  });
});

describe('icône des problèmes', () => {
  it('⛔ et ⚠ sont affichés par le style (attribut de l’élément masqué), jamais dans le texte', () => {
    const css = readFileSync(new URL('../../src/renderer/features/studio/studio.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.studio-problem-icon::before\s*\{[^}]*content:\s*attr\(data-icon\)/);
  });
});

describe('relance 2 — constat 6 : un prérequis de jalon impossible est bloquant, une condition de transition reste à vérifier', () => {
  const def = structuredClone(simpleMethod_1_6_0);
  const finding = (path: string) => ({ rule: 'impossible_condition' as const, severity: 'warning' as const, path, message: 'Ce prérequis ne peut jamais être rempli.' });
  it('prérequis du jalon de clôture : bloquant', () => {
    const list = problemsFromReports([], [finding('closure.checks[0]')], def);
    expect(list.map((p) => p.severity)).toEqual(['blocking']);
    expect(problemsSentence(list)).toBe('1 problème détecté : 1 bloquant, 0 à vérifier');
  });
  it('prérequis du jalon de sortie d’une étape : bloquant', () => {
    const list = problemsFromReports([], [finding('phases[0].exit.checks[0]')], def);
    expect(list.map((p) => p.severity)).toEqual(['blocking']);
  });
  it('condition d’une transition : à vérifier (la publication ne la refuse pas)', () => {
    const list = problemsFromReports([], [finding('workflows[0].transitions[0].conditions')], def);
    expect(list.map((p) => p.severity)).toEqual(['check']);
  });
});

describe('relance 2 — rang de l’élément pour les vrais messages de validation (chemins en notation pointée)', () => {
  it('deux étapes au libellé invalide : « étape 1 » et « étape 2 », jamais « 1 sur 2 »', () => {
    const def = structuredClone(simpleMethod_1_6_0) as unknown as Record<string, unknown>;
    const phases = [{ key: 'a', label: 3 }, { key: 'b', label: 3 }];
    const r = validateMethodDefinition({ ...def, phases } as never);
    const issues = r.ok ? [] : (r.issues as { path?: string; message: string }[]);
    expect(issues.length).toBeGreaterThanOrEqual(2);
    const list = problemsFromReports(issues as never, []);
    const where = locateProblems(list).filter(Boolean);
    expect(where.length).toBeGreaterThanOrEqual(2);
    expect(where.join(' ')).toMatch(/étape 1/);
    expect(where.join(' ')).toMatch(/étape 2/);
    expect(where.join(' ')).not.toMatch(/ sur /);
  });
});

describe('relance 3', () => {
  const twin = (path: string): Problem => ({ severity: 'blocking', path, message: 'Libellé obligatoire.' });

  it('constat 2 : les issues d’une erreur d’enregistrement passent par la traduction (« Too small » devient français), le reste est intact', () => {
    const out = translateDetails([
      { path: 'objectTypes.0.rules.0.message', message: 'Too small: expected string to have >=1 characters' },
      { path: 'name', message: 'Libellé obligatoire.' },
    ]) as { path: string; message: string }[];
    expect(out[0]?.message).not.toMatch(/Too small|expected/);
    expect(out[0]?.message).toMatch(/trop courte ou vide/);
    expect(out[1]?.message).toBe('Libellé obligatoire.');
    expect(translateDetails(undefined)).toBeUndefined();
    expect(translateDetails({ reason: 'x' })).toEqual({ reason: 'x' });
  });

  it('constat 3 : le rang compose la chaîne des rangs avec les mots de l’écran (type, champ, contrôle, vue), jamais « circuit »', () => {
    const ranks = locateProblems([twin('objectTypes.1.fields.1.label'), twin('objectTypes.0.fields.0.label')]);
    expect(ranks).toEqual(['type 2, champ 2', 'type 1, champ 1']);
    expect(locateProblems([twin('objectTypes.0.rules.1.message'), twin('objectTypes.1.rules.0.message')])).toEqual(['type 1, contrôle 2', 'type 2, contrôle 1']);
  });

  it('constat 3 : deux jeux d’étapes → « n sur m », aucun mot absent de l’écran', () => {
    const r = locateProblems([twin('workflows.0.states.0.label'), twin('workflows.1.states.0.label')]);
    expect(r).toEqual(['1 sur 2', '2 sur 2']);
    expect(r.join(' ')).not.toMatch(/circuit/);
  });

  it('à juger : les messages des blocs de modules sont traduits et situés (deux « Libellé obligatoire. » ne se confondent pas)', () => {
    const out = moduleIssuesOf([
      { path: 'modules.meetings.types.0.label', message: 'Too small: expected string to have >=1 characters' },
      { path: 'modules.meetings.types.1.label', message: 'Too small: expected string to have >=1 characters' },
      { path: 'modules.risks.scale', message: 'Libellé obligatoire.' },
      { path: 'name', message: 'Libellé obligatoire.' },
    ]);
    expect(out).toHaveLength(3);
    expect(out[0]?.message).not.toMatch(/Too small/);
    expect(new Set(out.map((i) => i.message)).size).toBe(3);
    expect(out[0]?.message).toMatch(/\(1 sur 2\)/);
    expect(out[1]?.message).toMatch(/\(2 sur 2\)/);
  });
});
