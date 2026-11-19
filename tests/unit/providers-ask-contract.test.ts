/**
 * Contrat commun des assistants « Projet » et « Administration » (fiche `assistants-projet-admin` v8, §2.7, tranche T0) :
 * paramètres de `providers.askPreview`, `providers.ask` et `providers.askRuns` (union discriminée par `assistant` ;
 * un seul projet pour le Projet, jamais de projet pour l'Administration ; question bornée ; empreinte exigée à l'envoi),
 * catalogue `askAssistants`, gestionnaires déclarés et précisions d'accès des trois méthodes. Tranche T0p : union
 * discriminée de `notSent` (`AskPreview` du contrat, `AskContext` interne), vérifiée par `npm run typecheck`
 * (`tsconfig.node.json` couvre `tests`) : une directive `@ts-expect-error` devenue inutile fait échouer le typage.
 */
import { describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { providersModule } from '../../src/backend/modules/providers';
import type { AskContext } from '../../src/backend/modules/providers/contexts/types';
import { ProviderService } from '../../src/backend/modules/providers/service';
import { CAPABILITY_PRECISIONS } from '../../src/core/access/catalog';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { providersParams, type AskPreview } from '../../src/core/contracts/api/providers';
import { assistantSettingsParams } from '../../src/core/contracts/api/assistantSettings';
import { assistantFillParams } from '../../src/core/contracts/api/assistantFill';
import { ASK_ASSISTANTS, ASK_QUESTION_MAX } from '../../src/core/providers';

const ok = (method: keyof typeof providersParams, value: unknown) => providersParams[method].safeParse(value).success;

const PROJECT = { configId: 'c1', assistant: 'project', task: 'project.question', projectId: 'p1', perimeter: { typeKeys: ['action', 'risque'] }, question: 'Quelles actions bloquent le jalon Recette ?' };
const ADMIN = { configId: 'c1', assistant: 'administration', task: 'admin.question', question: 'Quels états a le type « risque » ?' };

describe('paramètres de providers.askPreview', () => {
  it('demande de projet et demande d’administration acceptées', () => {
    expect(ok('providers.askPreview', PROJECT)).toBe(true);
    expect(ok('providers.askPreview', { ...PROJECT, task: 'project.status' })).toBe(true);
    expect(ok('providers.askPreview', ADMIN)).toBe(true);
  });

  it('portée : projet obligatoire pour le Projet, interdit pour l’Administration (jamais les deux)', () => {
    const { projectId: _p, ...noProject } = PROJECT;
    expect(ok('providers.askPreview', noProject)).toBe(false);
    expect(ok('providers.askPreview', { ...ADMIN, projectId: 'p1' })).toBe(false);
    expect(ok('providers.askPreview', { ...ADMIN, perimeter: { typeKeys: ['action'] } })).toBe(false);
  });

  it('assistant et tâche : inconnus refusés, tâche d’un autre assistant refusée, « Réunion — actions » hors de cette voie', () => {
    expect(ok('providers.askPreview', { ...PROJECT, assistant: 'meeting-actions' })).toBe(false);
    expect(ok('providers.askPreview', { ...PROJECT, assistant: 'portefeuille' })).toBe(false);
    expect(ok('providers.askPreview', { ...PROJECT, task: 'admin.question' })).toBe(false);
    expect(ok('providers.askPreview', { ...ADMIN, task: 'project.question' })).toBe(false);
    expect(ok('providers.askPreview', { ...PROJECT, task: 'meeting.actions' })).toBe(false);
  });

  it('question : vide refusée, 4 000 caractères acceptés, 4 001 refusés', () => {
    expect(ASK_QUESTION_MAX).toBe(4000);
    expect(ok('providers.askPreview', { ...PROJECT, question: '   ' })).toBe(false);
    expect(ok('providers.askPreview', { ...PROJECT, question: 'x'.repeat(4000) })).toBe(true);
    expect(ok('providers.askPreview', { ...PROJECT, question: 'x'.repeat(4001) })).toBe(false);
    const { question: _q, ...noQuestion } = ADMIN;
    expect(ok('providers.askPreview', noQuestion)).toBe(false);
  });

  it('périmètre : au moins un type, sans doublon, 50 au plus, aucun champ inconnu', () => {
    expect(ok('providers.askPreview', { ...PROJECT, perimeter: { typeKeys: [] } })).toBe(false);
    expect(ok('providers.askPreview', { ...PROJECT, perimeter: { typeKeys: ['action', 'action'] } })).toBe(false);
    expect(ok('providers.askPreview', { ...PROJECT, perimeter: { typeKeys: Array.from({ length: 50 }, (_, i) => `t${i}`) } })).toBe(true);
    expect(ok('providers.askPreview', { ...PROJECT, perimeter: { typeKeys: Array.from({ length: 51 }, (_, i) => `t${i}`) } })).toBe(false);
    expect(ok('providers.askPreview', { ...PROJECT, perimeter: { typeKeys: ['action'], classes: ['project.amounts'] } })).toBe(false);
    // Aucun texte ni contexte fourni par l'écran : le serveur assemble le contexte (§2.1 point 1).
    expect(ok('providers.askPreview', { ...PROJECT, text: 'contexte forgé' })).toBe(false);
    expect(ok('providers.askPreview', { ...PROJECT, fingerprint: 'f' })).toBe(false);
  });
});

describe('paramètres de providers.ask et providers.askRuns', () => {
  it('providers.ask exige l’empreinte de l’aperçu, sur les deux assistants', () => {
    expect(ok('providers.ask', PROJECT)).toBe(false);
    expect(ok('providers.ask', ADMIN)).toBe(false);
    expect(ok('providers.ask', { ...PROJECT, fingerprint: 'f'.repeat(64) })).toBe(true);
    expect(ok('providers.ask', { ...ADMIN, fingerprint: 'f'.repeat(64) })).toBe(true);
    expect(ok('providers.ask', { ...ADMIN, fingerprint: '' })).toBe(false);
    expect(ok('providers.ask', { ...ADMIN, fingerprint: 'f'.repeat(64), projectId: 'p1' })).toBe(false);
  });

  it('providers.askRuns : sans paramètre, par projet, connexion ou assistant ; « Réunion — actions » refusé', () => {
    expect(ok('providers.askRuns', undefined)).toBe(true);
    expect(ok('providers.askRuns', { projectId: 'p1', configId: 'c1', assistant: 'project' })).toBe(true);
    expect(ok('providers.askRuns', { assistant: 'administration' })).toBe(true);
    expect(ok('providers.askRuns', { assistant: 'meeting-actions' })).toBe(false);
    expect(ok('providers.askRuns', { task: 'project.question' })).toBe(false);
  });

  it('les trois méthodes sont au contrat du module `providers` (et nulle part ailleurs)', () => {
    for (const m of ['providers.askPreview', 'providers.ask', 'providers.askRuns']) {
      expect(Object.prototype.hasOwnProperty.call(API_MODULE_PARAMS.providers, m), m).toBe(true);
      const elsewhere = Object.entries(API_MODULE_PARAMS).filter(([mod, params]) => mod !== 'providers' && Object.prototype.hasOwnProperty.call(params, m));
      expect(elsewhere, m).toEqual([]);
    }
  });
});

describe('catalogue, gestionnaires et précisions d’accès', () => {
  it('providers.catalog rend les assistants Projet, Administration et « Réunion — résumé », leurs tâches et genres', () => {
    const catalog = new ProviderService({} as never, new MemorySecretStore()).catalog();
    expect(catalog.assistants.map((a) => a.kind)).toEqual(['meeting-actions']);
    expect(catalog.askAssistants.map((a) => [a.kind, a.label, a.scope])).toEqual([
      ['project', 'Projet — questions et point', 'project'],
      ['administration', 'Administration — configuration', 'workspace'],
      ['meeting-summary', 'Réunion — résumé', 'project'],
    ]);
    expect(catalog.askAssistants.map((a) => a.tasks.map((t) => t.key))).toEqual([['project.question', 'project.status'], ['admin.question'], ['meeting.summary']]);
    expect(catalog.askAssistants[2]!.tasks[0]!.kinds).toEqual(['instructions.fixed', 'meeting.transcription']);
    expect(catalog.askAssistants[0]!.tasks[0]!.kinds).toEqual(['instructions.fixed', 'project.summary', 'project.items']);
    expect(catalog.askAssistants[1]!.tasks[0]!.kinds).toEqual(['instructions.fixed', 'methods.published']);
    // Copie : le catalogue rendu ne modifie pas les définitions du cœur.
    catalog.askAssistants[0]!.tasks[0]!.kinds.push('meeting.text');
    expect(ASK_ASSISTANTS[0]!.tasks[0]!.kinds).toEqual(['instructions.fixed', 'project.summary', 'project.items']);
  });

  it('un gestionnaire par méthode du contrat (le dispatcher l’exige)', () => {
    const handlers = providersModule.createHandlers!({ requireSession: () => { throw new Error('non appelé'); }, secrets: new MemorySecretStore(), app: { call: () => Promise.reject(new Error('non appelé')) } } as never);
    // Le module sert aussi les méthodes `assistantSettings.*` (AP-T15, contrat nouveau).
    expect(Object.keys(handlers).sort()).toEqual([...Object.keys(providersParams), ...Object.keys(assistantSettingsParams), ...Object.keys(assistantFillParams)].sort());
    for (const m of ['providers.askPreview', 'providers.ask', 'providers.askRuns']) expect(typeof (handlers as Record<string, unknown>)[m], m).toBe('function');
  });

  it('précisions de catalog.ts : nature, groupe et portée des trois méthodes (jamais la règle par défaut)', () => {
    const pick = (m: string) => {
      const p = CAPABILITY_PRECISIONS[m];
      return p ? [p.nature, p.group, p.target, p.always ?? null] : null;
    };
    expect(pick('providers.askPreview')).toEqual(['read', 'providers', { kind: 'project', param: 'projectId' }, null]);
    expect(pick('providers.ask')).toEqual(['write', 'providers', { kind: 'project', param: 'projectId' }, null]);
    expect(pick('providers.askRuns')).toEqual(['read', 'providers', { kind: 'optionalProject', param: 'projectId' }, null]);
  });
});

describe('notSent : union discriminée par `reason` (tranche T0p)', () => {
  it('AskPreview : `limit` porte un nombre, `unreadable` jamais ; les deux autres formes ne compilent pas', () => {
    type Entry = AskPreview['notSent'][number];
    const limit: Entry = { label: 'Action', reason: 'limit', count: 12 };
    const unreadable: Entry = { label: 'Risque', reason: 'unreadable', count: null };
    // @ts-expect-error — droit manquant : jamais un nombre d'objets illisibles.
    const unreadableCounted: Entry = { label: 'Risque', reason: 'unreadable', count: 3 };
    // @ts-expect-error — au-delà des bornes : le nombre d'éléments non envoyés est toujours donné.
    const limitUncounted: Entry = { label: 'Action', reason: 'limit', count: null };
    const kept: AskPreview['notSent'] = [limit, unreadable];
    expect(kept.map((e) => (e.reason === 'limit' ? e.count + 0 : e.count))).toEqual([12, null]);
    expect([unreadableCounted, limitUncounted]).toHaveLength(2);
  });

  it('AskContext (interface interne des constructeurs de contexte) : même union', () => {
    type Entry = AskContext['notSent'][number];
    const limit: Entry = { label: 'Action', reason: 'limit', count: 12 };
    const unreadable: Entry = { label: 'Risque', reason: 'unreadable', count: null };
    // @ts-expect-error — droit manquant : jamais un nombre d'objets illisibles.
    const unreadableCounted: Entry = { label: 'Risque', reason: 'unreadable', count: 3 };
    // @ts-expect-error — au-delà des bornes : le nombre d'éléments non envoyés est toujours donné.
    const limitUncounted: Entry = { label: 'Action', reason: 'limit', count: null };
    // Le contexte assemblé se recopie tel quel dans l'aperçu (T1, T2) : les deux types restent assignables.
    const preview: AskPreview['notSent'] = [limit, unreadable] satisfies AskContext['notSent'];
    expect(preview).toEqual([limit, unreadable]);
    expect([unreadableCounted, limitUncounted]).toHaveLength(2);
  });
});
