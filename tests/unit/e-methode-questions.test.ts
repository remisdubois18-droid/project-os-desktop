/**
 * E1-METHODE-GUIDEE, étape 1 (tranche guidée d'UC-07, sans relations) — le noyau du questionnaire, en fonctions pures.
 * Preuve : unitaire (fonctions pures, aucun écran). Les réponses sont bornées par `validateAnswers` ; la définition rendue
 * est contrôlée par les règles partagées (`validateMethodDefinition`, `simulateMethod`), jamais par une règle recopiée.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { exampleModelBindings } from '../../src/core/documents/example-model';
import { boardMode } from '../../src/core/domain/board';
import { canonicalJson } from '../../src/core/domain/canonical';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { simpleMethod_1_6_0 } from '../../src/core/methods/builtin';
import { computeReminders } from '../../src/core/reminders/compute';
import {
  buildGuidedDraft,
  describeAnswers,
  emptyAnswers,
  FREE_BOARD_DASHBOARD_NOTE,
  kindList,
  mainKind,
  validateAnswers,
  viewAvailability,
  type ExtraInfo,
  type GuidedAnswers,
  type GuidedGenre,
  type GuidedView,
  type StagePlan,
} from '../../src/core/studio/guided';
import { moduleBlockIssues } from '../../src/core/studio/module-blocks';
import { FREE_BOARD_MESSAGE, simulateMethod } from '../../src/core/studio/simulation';
import { WORKFLOW_MODELS } from '../../src/core/studio/workflow-models';

function answers(partial: Partial<GuidedAnswers> = {}): GuidedAnswers {
  return { ...emptyAnswers(), name: 'Ma méthode', genres: ['action'], views: ['list', 'kanban'], ...partial };
}

const FREE: StagePlan = { kind: 'free' };
const model = (modelId: string): StagePlan => ({ kind: 'model', modelId });
const custom = (ordered: boolean, ...stages: [string, 'todo' | 'active' | 'blocked' | 'done' | 'cancelled'][]): StagePlan => ({
  kind: 'custom',
  ordered,
  stages: stages.map(([name, kind]) => ({ name, kind })),
});

function problems(def: MethodDefinition): string[] {
  const v = validateMethodDefinition(def);
  return [...v.issues.map((i) => `${i.path} : ${i.message}`), ...(def.modules?.risks ? moduleBlockIssues(def, 'risks').map((i) => `modules.risks ${i.message}`) : [])];
}

describe('validateAnswers : un refus par règle, en français clair', () => {
  const messages = (a: GuidedAnswers) => validateAnswers(a).map((i) => i.message);

  it('accepte une réponse minimale', () => {
    expect(validateAnswers(answers())).toEqual([]);
  });
  it('refuse un nom vide, trop long, ou une description trop longue', () => {
    expect(messages(answers({ name: '   ' }))).toContain('Donnez un nom à votre méthode.');
    expect(messages(answers({ name: 'x'.repeat(121) }))).toContain('Le nom de la méthode est trop long (120 signes au plus).');
    expect(messages(answers({ description: 'x'.repeat(5001) }))).toContain('La description est trop longue (5 000 signes au plus).');
  });
  it('refuse de ne rien suivre', () => {
    expect(messages(answers({ genres: [] }))).toContain('Choisissez au moins une chose à suivre.');
  });
  it('« autre chose » : un à trois noms, jamais vides ni en double', () => {
    expect(messages(answers({ genres: ['autre'], otherNames: [] }))).toContain('Donnez un nom à « autre chose ».');
    expect(messages(answers({ genres: ['autre'], otherNames: ['A', 'B', 'C', 'D'] }))).toContain('« Autre chose » accepte trois noms au plus.');
    expect(messages(answers({ genres: ['autre'], otherNames: ['Client', ' '] }))).toContain('Un des noms de « autre chose » est vide.');
    expect(messages(answers({ genres: ['autre'], otherNames: ['Café', 'cafe'] }))).toContain('Deux éléments portent le même nom : « cafe ».');
    expect(messages(answers({ genres: ['action', 'autre'], otherNames: ['action'] }))).toContain('Deux éléments portent le même nom : « action ».');
    expect(messages(answers({ genres: ['risque', 'autre'], otherNames: ['Risque'] }))).toContain('Deux éléments portent le même nom : « Risque ».');
  });
  it('documents : noms non vides et distincts', () => {
    expect(messages(answers({ genres: ['document'], documentNames: ['Rapport', ' '] }))).toContain('Un nom de document est vide.');
    expect(messages(answers({ genres: ['document'], documentNames: ['Rapport', 'rapport'] }))).toContain('Deux éléments portent le même nom : « rapport ».');
    expect(validateAnswers(answers({ genres: ['document'], documentNames: ['Compte rendu', 'Rapport'], views: ['list'] }))).toEqual([]);
  });
  it('information sans nom, en double, liste de choix incomplète, document « obligatoire »', () => {
    const extra = (e: Partial<ExtraInfo>): ExtraInfo => ({ name: 'Budget', kind: 'number', required: false, choices: [], ...e });
    expect(messages(answers({ kinds: { action: { extra: [extra({ name: ' ' })] } } }))).toContain('Une information de « Action » n’a pas de nom.');
    expect(messages(answers({ kinds: { action: { extra: [extra({}), extra({ name: 'budget' })] } } }))).toContain('Deux informations de « Action » portent le même nom : « budget ».');
    expect(messages(answers({ kinds: { action: { extra: [extra({ name: 'Description' })] } } }))).toContain('Deux informations de « Action » portent le même nom : « Description ».');
    expect(messages(answers({ kinds: { action: { extra: [extra({ name: 'Choix', kind: 'enum', choices: ['Un'] })] } } }))).toContain(
      'La liste de choix « Choix » demande au moins deux choix.',
    );
    expect(messages(answers({ kinds: { action: { extra: [extra({ name: 'Choix', kind: 'enum', choices: ['Un', ' '] })] } } }))).toContain(
      'Un choix de la liste « Choix » est vide.',
    );
    expect(messages(answers({ kinds: { action: { extra: [extra({ name: 'Choix', kind: 'enum', choices: ['Un', 'un'] })] } } }))).toContain(
      'Deux choix de la liste « Choix » sont identiques : « un ».',
    );
    expect(messages(answers({ genres: ['document'], views: ['list'], kinds: { document: { extra: [extra({ required: true })] } } }))).toContain(
      'Une information d’un document ne peut pas être obligatoire : l’ajout d’un document ne la demande pas.',
    );
  });
  it('étapes écrites : au moins deux, une finale, une non finale, noms non vides et distincts', () => {
    const m = (plan: StagePlan) => messages(answers({ kinds: { action: { stages: plan } } }));
    expect(m(custom(true, ['Seule', 'done']))).toContain('Écrivez au moins deux statuts.');
    expect(m(custom(true, ['A', 'todo'], ['B', 'active']))).toContain('Un statut doit être de la sorte « Terminée » ou « Abandonnée » : sans lui, rien ne peut être clos.');
    expect(m(custom(true, ['A', 'done'], ['B', 'cancelled']))).toContain('Un statut doit être de la sorte « Pas commencée », « En cours » ou « Bloquée » : une carte doit pouvoir démarrer.');
    expect(m(custom(true, ['A', 'todo'], [' ', 'done']))).toContain('Un statut n’a pas de nom.');
    expect(m(custom(true, ['A', 'todo'], ['a', 'done']))).toContain('Deux statuts portent le même nom : « a ».');
    expect(m(custom(true, ...Array.from({ length: 13 }, (_, i) => [`E${i}`, i === 12 ? 'done' : 'todo'] as [string, 'todo' | 'done'])))).toContain('Douze statuts au plus par sorte d’élément : gardez les plus utiles.');
  });
  it('tableau libre : réservé aux actions et à « autre chose » ; ni calendrier ni planning', () => {
    expect(messages(answers({ genres: ['decision'], views: ['list'], kinds: { decision: { stages: FREE } } }))).toContain(
      'Un tableau libre n’est possible que pour des actions ou « autre chose ».',
    );
    expect(messages(answers({ genres: ['action', 'reunion'], views: ['list'], kinds: { action: { stages: model('simple') }, reunion: { stages: FREE } } }))).toContain(
      'Un tableau libre n’est possible que pour des actions ou « autre chose ».',
    );
    expect(messages(answers({ views: ['kanban', 'calendar'], kinds: { action: { stages: FREE } } }))).toContain(
      'Un tableau libre n’a pas d’échéance : le calendrier et le planning n’auraient rien à montrer.',
    );
    expect(messages(answers({ views: ['timeline'], kinds: { action: { stages: FREE } } }))).toContain(
      'Un tableau libre n’a pas d’échéance : le calendrier et le planning n’auraient rien à montrer.',
    );
    expect(validateAnswers(answers({ views: ['kanban'], kinds: { action: { stages: FREE } } }))).toEqual([]);
  });
  it('au moins une façon de voir quand il y a un genre principal', () => {
    expect(messages(answers({ views: [] }))).toContain('Choisissez au moins une façon de voir vos actions.');
    expect(validateAnswers(answers({ genres: ['reunion'], views: [] }))).toEqual([]);
  });
});

describe('genre principal et vues disponibles', () => {
  it('le genre principal est le premier coché : actions, autre chose, décisions', () => {
    expect(mainKind(answers({ genres: ['decision', 'action'] }))).toBe('action');
    expect(mainKind(answers({ genres: ['decision', 'autre'], otherNames: ['Contrat'] }))).toBe('autre:0');
    expect(mainKind(answers({ genres: ['reunion', 'decision'] }))).toBe('decision');
    expect(mainKind(answers({ genres: ['reunion', 'document', 'risque'] }))).toBeNull();
    expect(kindList(answers({ genres: ['risque', 'document', 'decision', 'autre', 'action'], otherNames: ['A1', 'B1'] }))).toEqual([
      'action',
      'autre:0',
      'autre:1',
      'decision',
      'document',
      'risque',
    ]);
  });
  it('calendrier et planning grisés avec la raison tant qu’aucun champ date n’est choisi, et toujours pour un tableau libre', () => {
    const none = viewAvailability(answers({ kinds: { action: { infos: ['description'] } } }));
    expect(none.list).toEqual({ available: true });
    expect(none.kanban).toEqual({ available: true });
    expect(none.calendar.available).toBe(false);
    expect(none.calendar.reason).toBe('Choisissez d’abord une information de date (échéance ou début).');
    expect(none.timeline.available).toBe(false);
    const withDue = viewAvailability(answers({ kinds: { action: { infos: ['echeance'] } } }));
    expect(withDue.calendar).toEqual({ available: true });
    expect(withDue.timeline).toEqual({ available: true });
    const free = viewAvailability(answers({ kinds: { action: { stages: FREE } } }));
    expect(free.calendar).toEqual({ available: false, reason: 'Un tableau libre n’a pas d’échéance : le calendrier et le planning n’auraient rien à montrer.' });
    expect(free.timeline.available).toBe(false);
    expect(free.kanban).toEqual({ available: true });
    // Une décision a toujours une date de décision.
    expect(viewAvailability(answers({ genres: ['decision'] })).calendar).toEqual({ available: true });
  });
});

/* ------------------------------------------------------------------------------------------------ Grille complète */

const GENRES: GuidedGenre[] = ['action', 'autre', 'decision', 'reunion', 'document', 'risque'];
function subsets(): GuidedGenre[][] {
  const out: GuidedGenre[][] = [];
  for (let mask = 1; mask < 1 << GENRES.length; mask++) out.push(GENRES.filter((_, i) => mask & (1 << i)));
  return out;
}
const PLANS: StagePlan[] = [
  ...WORKFLOW_MODELS.map((m) => model(m.id)),
  custom(true, ['À faire', 'todo'], ['Fini', 'done']),
  custom(false, ['À faire', 'todo'], ['En cours', 'active'], ['Fini', 'done']),
  custom(true, ['À faire', 'todo'], ['En cours', 'active'], ['Bloquée', 'blocked'], ['Terminée', 'done'], ['Abandonnée', 'cancelled']),
  custom(false, ['À faire', 'todo'], ['En cours', 'active'], ['Bloquée', 'blocked'], ['Terminée', 'done'], ['Abandonnée', 'cancelled']),
  custom(true, ['À faire', 'todo'], ['Livré', 'done'], ['Suivi après livraison', 'active']),
  custom(true, ['Ouvert', 'todo'], ['En cours', 'active'], ['Clos', 'cancelled']),
  custom(true, ['À faire', 'todo'], ['En cours', 'active'], ['Terminée', 'done'], ['Abandonnée', 'cancelled']),
  FREE,
];
const VIEW_SETS: GuidedView[][] = [[], ['list'], ['kanban'], ['calendar'], ['timeline'], ['list', 'kanban', 'calendar', 'timeline']];
const EXTRA_ALL: ExtraInfo[] = [
  { name: 'Budget prévu', kind: 'number', required: true, choices: [] },
  { name: 'Type de contrat', kind: 'enum', required: false, choices: ['Court', 'Long'] },
  { name: 'Date limite', kind: 'date', required: false, choices: [] },
];

describe('grille : toute réponse jugée valide donne zéro erreur et zéro alerte', () => {
  it('genres × étapes × vues × informations × documents', { timeout: 240_000 }, () => {
    let built = 0;
    const failures: string[] = [];
    for (const genres of subsets()) {
      const base = answers({ genres, otherNames: genres.includes('autre') ? ['Contrat'] : [] });
      const hasMain = mainKind(base) !== null;
      const docVariants = genres.includes('document') ? [[], ['Compte rendu', 'Rapport']] : [[]];
      for (const documentNames of docVariants) {
        for (const plan of hasMain ? PLANS : [model('simple')]) {
          for (const views of hasMain ? VIEW_SETS : [[]]) {
            for (const rich of [false, true]) {
              const kinds: GuidedAnswers['kinds'] = {};
              if (hasMain) kinds[mainKind(base)!] = { stages: plan };
              if (rich) {
                for (const k of kindList(base)) {
                  if (k === 'risque') continue;
                  kinds[k] = { ...(kinds[k] ?? {}), infos: [], extra: k === 'document' ? EXTRA_ALL.map((e) => ({ ...e, required: false })) : EXTRA_ALL };
                }
              }
              const a = { ...base, documentNames, views, kinds };
              if (validateAnswers(a).length > 0) continue;
              built++;
              const def = buildGuidedDraft(a);
              const found = problems(def);
              const warnings = simulateMethod(def).findings.filter((f) => f.severity === 'warning');
              if (found.length > 0 || warnings.length > 0) {
                failures.push(`${JSON.stringify({ genres, documentNames, plan, views, rich })} → ${[...found, ...warnings.map((w) => w.message)].join(' | ')}`);
                if (failures.length >= 5) break;
              }
            }
          }
        }
      }
    }
    expect(failures).toEqual([]);
    expect(built).toBeGreaterThan(2000);
  });
});

describe('relecture adversariale : noms difficiles', () => {
  const NAMES = ['Éléments à 100 %', '123 Projet', '🚀 Lancement', 'x'.repeat(120), 'a', 'Œuvre d’art', 'Café crème', '   Espaces   multiples   '];
  it.each(NAMES)('« autre chose » nommé %j : réponse valide, définition sans erreur ni alerte, clés et préfixes valides', (name) => {
    const a = answers({ genres: ['autre', 'document'], otherNames: [name], documentNames: [name === 'a' ? 'b' : 'a'], views: ['list', 'kanban', 'calendar'] });
    expect(validateAnswers(a)).toEqual([]);
    const def = buildGuidedDraft(a);
    expect(problems(def)).toEqual([]);
    expect(simulateMethod(def).warnings).toBe(0);
    expect(def.objectTypes[0]!.label).toBe(name.trim());
  });
  it('une méthode très chargée : trois « autre chose », dix sortes de documents, vingt informations ajoutées, douze étapes', () => {
    const extra: ExtraInfo[] = Array.from({ length: 20 }, (_, i) => ({ name: `Info ${i}`, kind: 'text', required: i % 2 === 0, choices: [] }));
    const written: [string, 'todo' | 'active' | 'done'][] = [...Array.from({ length: 11 }, (_, i): [string, 'todo' | 'active'] => [`Étape ${i}`, i === 0 ? 'todo' : 'active']), ['Fin', 'done']];
    const stages = custom(true, ...written);
    const a = answers({
      genres: ['autre', 'document', 'decision', 'reunion', 'risque'],
      otherNames: ['Un', 'Deux', 'Trois'],
      documentNames: Array.from({ length: 10 }, (_, i) => `Sorte ${i}`),
      views: ['list', 'kanban', 'calendar', 'timeline'],
      kinds: { 'autre:0': { stages, extra }, decision: { extra: extra.map((e) => ({ ...e, name: `D ${e.name}` })) } },
    });
    expect(validateAnswers(a)).toEqual([]);
    const def = buildGuidedDraft(a);
    expect(problems(def)).toEqual([]);
    expect(simulateMethod(def).warnings).toBe(0);
    expect(new Set(def.objectTypes.map((t) => t.refPrefix)).size).toBe(def.objectTypes.length);
  });
  it('un nom de champ qui rappelle une clé réservée donne tout de même une définition valide', () => {
    const a = answers({ kinds: { action: { extra: [{ name: 'Titre', kind: 'text', required: false, choices: [] }, { name: 'État', kind: 'text', required: false, choices: [] }, { name: 'ID', kind: 'text', required: false, choices: [] }] } } });
    expect(validateAnswers(a)).toEqual([]);
    expect(problems(buildGuidedDraft(a))).toEqual([]);
  });
});

describe('construction', () => {
  it('ne crée aucun identifiant d’entité et rend le même résultat pour les mêmes réponses', () => {
    const source = readFileSync(new URL('../../src/core/studio/guided.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/newId|newEntityId|randomUUID|Math\.random|Date\.now/);
    const a = answers({ genres: ['action', 'decision', 'document'], documentNames: ['Rapport'] });
    expect(canonicalJson(buildGuidedDraft(a))).toBe(canonicalJson(buildGuidedDraft(a)));
  });

  it('clés et préfixes uniques, même avec des noms voisins ou homonymes (hors validation)', () => {
    const near = buildGuidedDraft(answers({ genres: ['autre', 'document', 'risque'], otherNames: ['Client', 'Clients', 'Contact'], documentNames: ['Compte rendu', 'Courrier'], views: ['list'] }));
    expect(problems(near)).toEqual([]);
    const keys = near.objectTypes.map((t) => t.key);
    const prefixes = near.objectTypes.map((t) => t.refPrefix);
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(prefixes).size).toBe(prefixes.length);
    const same = buildGuidedDraft({ ...answers({ genres: ['autre'], otherNames: ['Dossier', 'Dossier'], views: ['list'] }) });
    expect(problems(same)).toEqual([]);
    expect(new Set(same.objectTypes.map((t) => t.key)).size).toBe(2);
    expect(new Set(same.objectTypes.map((t) => t.refPrefix)).size).toBe(2);
    expect(new Set(same.workflows.map((w) => w.key)).size).toBe(same.workflows.length);
  });

  it('nom et description de la méthode ; clé et version provisoires', () => {
    const def = buildGuidedDraft(answers({ name: '  Suivi des travaux ', description: ' Pour la société. ' }));
    expect(def.name).toBe('Suivi des travaux');
    expect(def.description).toBe('Pour la société.');
    expect(def.version).toBe('1.0.0');
    expect(def.key).toMatch(/^user\.[a-z0-9_]+$/);
  });

  it('un type par genre, du modèle « suivi avec blocage et abandon » pour les actions, et le genre principal est une action', () => {
    const def = buildGuidedDraft(answers({ genres: ['decision', 'action'], views: ['list', 'kanban', 'calendar', 'timeline'] }));
    expect(def.objectTypes.map((t) => t.key)).toEqual(['action', 'decision']);
    expect(def.objectTypes[0]!.traits).toEqual(['action']);
    const flow = def.workflows.find((w) => w.key === def.objectTypes[0]!.workflow)!;
    expect(flow.states.map((s) => `${s.key}:${s.category}${s.blocked ? ':bloque' : ''}`)).toEqual([
      'a_faire:todo',
      'en_cours:active',
      'bloque:active:bloque',
      'termine:done',
      'abandonne:cancelled',
    ]);
    expect(def.views.map((v) => `${v.kind}:${v.typeKeys.join('+')}`)).toEqual(['list:action', 'kanban:action', 'timeline:action', 'calendar:action', 'list:decision']);
    expect(problems(def)).toEqual([]);
  });

  it('« autre chose » principal porte l’usage « action » (Mon travail, rappels, planning)', () => {
    const def = buildGuidedDraft(answers({ genres: ['autre'], otherNames: ['Contrat'], views: ['list'] }));
    expect(def.objectTypes[0]).toMatchObject({ label: 'Contrat', traits: ['action'] });
    const second = buildGuidedDraft(answers({ genres: ['action', 'autre'], otherNames: ['Contrat'], views: ['list'] }));
    expect(second.objectTypes.find((t) => t.label === 'Contrat')!.traits).toEqual([]);
  });

  it('le calendrier ajoute « Échéance » quand elle manque, et le récapitulatif le dit', () => {
    const a = answers({ views: ['calendar'], kinds: { action: { infos: ['description'] } } });
    const def = buildGuidedDraft(a);
    expect(def.objectTypes[0]!.roles?.due).toBe('echeance');
    expect(def.objectTypes[0]!.fields.some((f) => f.key === 'echeance' && f.type === 'date')).toBe(true);
    expect(problems(def)).toEqual([]);
    expect(describeAnswers(a).join('\n')).toContain('Une information « Échéance » est ajoutée à vos actions pour que le calendrier puisse les placer.');
    const kept = answers({ views: ['calendar'], kinds: { action: { infos: ['echeance'] } } });
    expect(describeAnswers(kept).join('\n')).not.toContain('est ajoutée');
  });

  it('un champ obligatoire se pose sur les informations ajoutées, jamais sur un document', () => {
    const def = buildGuidedDraft(
      answers({ genres: ['action', 'document'], views: ['list'], kinds: { action: { extra: [{ name: 'Budget', kind: 'number', required: true, choices: [] }] }, document: { extra: [{ name: 'Numéro', kind: 'text', required: true, choices: [] }] } } }),
    );
    expect(def.objectTypes.find((t) => t.key === 'action')!.fields.find((f) => f.key === 'budget')).toMatchObject({ type: 'number', required: true });
    expect(def.objectTypes.find((t) => t.key === 'document')!.fields.some((f) => f.required)).toBe(false);
  });

  it('les informations ajoutées prennent leur sorte ; la liste de choix a des options à clés uniques', () => {
    const def = buildGuidedDraft(
      answers({
        views: ['list'],
        kinds: {
          action: {
            extra: [
              { name: 'Site web', kind: 'url', required: false, choices: [] },
              { name: 'Urgent', kind: 'boolean', required: false, choices: [] },
              { name: 'Nature', kind: 'enum', required: false, choices: ['Neuf', 'Ancien', 'Neuf '] },
            ],
          },
        },
      }),
    );
    const fields = def.objectTypes[0]!.fields;
    expect(fields.find((f) => f.key === 'site_web')!.type).toBe('url');
    expect(fields.find((f) => f.key === 'urgent')!.type).toBe('boolean');
    const nature = fields.find((f) => f.key === 'nature')!;
    expect(nature.type).toBe('enum');
    expect(new Set(nature.options!.map((o) => o.key)).size).toBe(3);
    expect(problems(def)).toEqual([]);
  });

  it('étapes écrites « dans l’ordre » : on avance et on revient d’un pas, l’abandon est possible de partout ; « librement » : aucune transition déclarée', () => {
    const ordered = buildGuidedDraft(answers({ views: ['list'], kinds: { action: { stages: custom(true, ['Idée', 'todo'], ['Étude', 'active'], ['Livré', 'done'], ['Annulé', 'cancelled']) } } }));
    const wf = ordered.workflows[0]!;
    expect(wf.initial).toBe('idee');
    expect(wf.transitions).toEqual([
      { from: ['idee'], to: 'etude', label: 'Étude' },
      { from: ['etude'], to: 'idee', label: 'Idée' },
      { from: ['etude'], to: 'livre', label: 'Livré' },
      { from: ['livre'], to: 'etude', label: 'Étude' },
      { from: '*', to: 'annule', label: 'Annulé' },
      { from: ['annule'], to: 'idee', label: 'Rouvrir', commentRequired: true },
    ]);
    const free = buildGuidedDraft(answers({ views: ['list'], kinds: { action: { stages: custom(false, ['Idée', 'todo'], ['Livré', 'done']) } } }));
    expect(free.workflows[0]!.transitions).toBeUndefined();
  });
});

/* -------------------------------------------------------------------------------------------- Forme de simple 1.6.0 */

describe('forme des types communs comparée à celle de « Méthode simple » 1.6.0', () => {
  const all = answers({ genres: ['action', 'decision', 'reunion', 'document'], views: ['list'] });
  const def = buildGuidedDraft(all);
  const shape = (d: MethodDefinition, typeKey: string) => {
    const t = d.objectTypes.find((x) => x.key === typeKey)!;
    return { fields: t.fields.map((f) => `${f.key}:${f.type}${f.required ? ':obligatoire' : ''}`), roles: t.roles, traits: t.traits, refPrefix: t.refPrefix, titleLabel: t.titleLabel };
  };
  it.each(['action', 'decision', 'reunion', 'document'])('type « %s » : champs, rôles, usages, préfixe', (key) => {
    const mine = shape(def, key);
    const ref = shape(simpleMethod_1_6_0, key);
    if (key === 'action') ref.fields = ref.fields.filter((f) => f !== 'duree:number'); // champ calculé : mode expert
    if (key === 'reunion') ref.titleLabel = 'Sujet'; // voulu différent (étape 5) : « Objet » (le sujet d'une réunion) est un mot du glossaire
    expect(mine).toEqual(ref);
  });
  it.each(['decision', 'reunion', 'document'])('étapes et passages de « %s »', (key) => {
    const flows = (d: MethodDefinition) => {
      const wf = d.workflows.find((w) => w.key === d.objectTypes.find((t) => t.key === key)!.workflow)!;
      return { initial: wf.initial, states: wf.states.map((s) => `${s.key}:${s.category}`), transitions: wf.transitions };
    };
    expect(flows(def)).toEqual(flows(simpleMethod_1_6_0));
  });
  it('les étapes d’une action : mêmes catégories et même marque « bloqué » (clés voulues différentes)', () => {
    const states = (d: MethodDefinition) => d.workflows.find((w) => w.key === d.objectTypes.find((t) => t.key === 'action')!.workflow)!.states.map((s) => `${s.category}${s.blocked ? ':bloque' : ''}`);
    expect(states(def)).toEqual(states(simpleMethod_1_6_0));
  });
});

/* ------------------------------------------------------------------------------------------------- Modèle d'exemple */

describe('le modèle d’exemple d’A2', () => {
  it('s’applique à une méthode à étapes avec actions et documents', () => {
    const def = buildGuidedDraft(answers({ genres: ['action', 'document'], views: ['list'] }));
    const doc = def.objectTypes.find((t) => t.key === 'document')!;
    expect(exampleModelBindings(def, doc).ok).toBe(true);
  });
  it('rend sa raison quand l’action n’a pas d’échéance, et pour le tableau libre', () => {
    const noDue = buildGuidedDraft(answers({ genres: ['action', 'document'], views: ['list'], kinds: { action: { infos: ['description'] } } }));
    const r1 = exampleModelBindings(noDue, noDue.objectTypes.find((t) => t.key === 'document')!);
    expect(r1.ok).toBe(false);
    const free = buildGuidedDraft(answers({ genres: ['action', 'document'], views: ['kanban'], kinds: { action: { stages: FREE } } }));
    const r2 = exampleModelBindings(free, free.objectTypes.find((t) => t.key === 'document')!);
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.reason).toContain('Échéance');
  });
});

/* ------------------------------------------------------------------------------------------------------ Tableau libre */

describe('tableau libre', () => {
  const a = answers({
    views: ['list', 'kanban'],
    kinds: { action: { stages: FREE, infos: ['description', 'responsable', 'priorite', 'echeance', 'debut'], extra: [{ name: 'Date limite', kind: 'date', required: false, choices: [] }] } },
  });
  const def = buildGuidedDraft(a);
  const type = def.objectTypes[0]!;

  it('le type principal n’a ni flux, ni rôle d’échéance, ni rôle de début, ni champ Échéance ou Début', () => {
    expect(type.workflow).toBeUndefined();
    expect(def.workflows).toEqual([]);
    expect(type.roles?.due).toBeUndefined();
    expect(type.roles?.start).toBeUndefined();
    expect(type.fields.map((f) => f.key)).toEqual(['description', 'responsable', 'priorite', 'date_limite']);
    expect(type.traits).toEqual(['action']);
  });
  it('vue Kanban sur ce type, tableau de bord composé sans avancement ni retards, ni calendrier ni planning', () => {
    expect(def.views.map((v) => v.kind)).toEqual(['list', 'kanban']);
    const kanban = def.views.find((v) => v.kind === 'kanban')!;
    expect(boardMode(def, kanban).mode).toBe('free');
    expect(def.dashboard?.cards.some((c) => c.kind === 'builtin' && (c.key === 'avancement' || c.key === 'retards'))).toBe(false);
    expect(def.dashboard?.cards.some((c) => c.kind === 'view' && c.view === kanban.key)).toBe(true);
    expect(problems(def)).toEqual([]);
    expect(simulateMethod(def).warnings).toBe(0);
  });
  it('le Kanban est ajouté d’office, même si la personne ne l’a pas coché', () => {
    const d = buildGuidedDraft(answers({ views: ['list'], kinds: { action: { stages: FREE } } }));
    expect(d.views.map((v) => v.kind)).toEqual(['list', 'kanban']);
  });
  it('une carte dont un champ date est passé n’est jamais « en retard » (tableau de bord et rappels)', () => {
    const item: Item = {
      id: 'i1',
      projectId: 'p1',
      typeKey: type.key,
      ref: 'A-1',
      title: 'Carte',
      state: null,
      fields: { date_limite: '2020-01-01' },
      phase: null,
      origin: { kind: 'manual' },
      createdAt: '2026-01-01T00:00:00.000Z',
      createdBy: 'x',
      updatedAt: '2026-01-01T00:00:00.000Z',
      updatedBy: 'x',
      rev: 1,
      deletedAt: null,
    };
    const today = '2026-10-28';
    expect(computeCockpit(def, [item], today).overdue).toEqual([]);
    const reminders = computeReminders([{ id: 'p1', name: 'P', definition: def, items: [item] }], today);
    expect(reminders.groups.find((g) => g.key === 'overdue')!.lines).toEqual([]);
  });
  it('le récapitulatif porte la remarque unique du tableau libre, puis celle du tableau de bord', () => {
    const lines = describeAnswers(a);
    expect(lines).toContain(FREE_BOARD_MESSAGE);
    expect(lines).toContain(FREE_BOARD_DASHBOARD_NOTE);
    expect(lines.indexOf(FREE_BOARD_MESSAGE)).toBeLessThan(lines.indexOf(FREE_BOARD_DASHBOARD_NOTE));
    expect(FREE_BOARD_DASHBOARD_NOTE).toBe('Le tableau de bord ne compte donc ni cartes terminées ni cartes en retard pour ce tableau : ces cartes n’ont pas d’échéance.');
  });
});

/* ----------------------------------------------------------------------------------------------------- Risques */

describe('risques', () => {
  it('reprennent l’exemple recommandé du module et le disent « à relire »', () => {
    const a = answers({ genres: ['action', 'risque'], views: ['list'] });
    const def = buildGuidedDraft(a);
    expect(def.objectTypes.some((t) => t.key === 'risque')).toBe(true);
    expect(def.modules?.risks).toBeDefined();
    expect(problems(def)).toEqual([]);
    expect(describeAnswers(a).join('\n')).toContain('valeurs d’exemple à relire');
  });
});

/* ------------------------------------------------------------------------------------------------------- Mots */

const GLOSSARY_WORDS = /workflow|\btraits?\b|clé technique|opérande|dérogation|\bpack\b/i;

describe('le récapitulatif est écrit sans le jargon du glossaire', () => {
  it('aucun mot du glossaire dans les phrases, tous cas confondus', () => {
    const cases: GuidedAnswers[] = [
      answers({ genres: ['action', 'autre', 'decision', 'reunion', 'document', 'risque'], otherNames: ['Contrat'], documentNames: ['Rapport'], views: ['list', 'kanban', 'calendar', 'timeline'] }),
      answers({ views: ['kanban'], kinds: { action: { stages: FREE } } }),
      answers({ views: ['list'], kinds: { action: { stages: custom(true, ['A', 'todo'], ['B', 'blocked'], ['C', 'done'], ['D', 'cancelled']) } } }),
      answers({ genres: ['reunion'], views: [] }),
    ];
    for (const a of cases) {
      expect(validateAnswers(a)).toEqual([]);
      const text = describeAnswers(a).join('\n');
      expect(text).not.toMatch(GLOSSARY_WORDS);
      expect(text.length).toBeGreaterThan(40);
    }
  });
});
