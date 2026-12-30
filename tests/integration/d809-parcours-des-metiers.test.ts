/**
 * D-809 : un projet ordinaire traverse chaque méthode par type de projet, étape par étape et sans exception, jusqu'à la clôture, avec ses
 * éléments dans l'état où on les trouve en vrai à ce moment-là (un lot décrit, pas encore réceptionné ; un résultat à mesurer plus tard).
 * Chaque étape est d'abord refusée tant que rien n'est fait : un contrôle ne peut être ni impossible, ni rempli d'avance.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

type Fields = Record<string, unknown>;
interface Kit {
  /** Crée un élément, puis le mène par les statuts donnés. */
  add: (typeKey: string, states?: string[], fields?: Fields) => Promise<string>;
  /** Fait avancer un élément déjà créé. */
  go: (id: string, states: string[], fields?: Fields) => Promise<void>;
}
type Scenario = { fields?: Fields; steps: ((k: Kit) => Promise<void>)[]; close?: (k: Kit) => Promise<void> };

async function walk(key: string, scenario: Scenario, version?: string): Promise<void> {
  env = testEnv();
  const app = env.makeApp({ settingsDir: join(env.root, 'reglages') });
  // Les appels sont faits par leur nom, sur des types connus seulement à l'exécution.
  const call = (method: string, params: object): Promise<any> => app.call(method as never, params as never) as Promise<any>;
  await call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'ws' });
  const def: MethodDefinition = METHOD_LIBRARY.filter((e) => e.definition.key === key && (!version || e.definition.version === version)).at(-1)!.definition;
  await call('methods.importDefinition', { definition: def });
  const projectId = (await call('projects.create', { name: 'Essai', methodKey: key, methodVersion: def.version, fields: { date_debut: '2027-01-04', ...scenario.fields } })).id as string;
  const rev = async () => (await call('projects.get', { id: projectId })).project.rev as number;
  const kit: Kit = {
    add: async (typeKey, states = [], fields = {}) => {
      const item = await call('items.create', { projectId, typeKey, title: `Essai ${typeKey}`, fields });
      await kit.go(item.id, states);
      return item.id;
    },
    go: async (id, states, fields) => {
      let item = await call('items.get', { id });
      if (fields) item = await call('items.update', { id, rev: item.rev, fields });
      for (const to of states) item = await call('items.transition', { id, rev: item.rev, to, comment: 'essai' });
    },
  };
  const meeting = def.objectTypes.find((t) => t.traits.includes('meeting'))!;
  const finish = async (id: string, typeKey: string) => {
    const flow = def.workflows.find((w) => w.key === def.objectTypes.find((t) => t.key === typeKey)!.workflow)!;
    const done = flow.states.find((s) => s.category === 'done')!.key;
    const direct = !flow.transitions?.length || flow.transitions.some((t) => t.to === done && (t.from === '*' || t.from.includes(flow.initial)));
    const via = flow.transitions?.find((t) => t.to === done)?.from;
    await kit.go(id, direct ? [done] : [(via as string[])[0]!, done]);
  };

  for (const [i, phase] of def.phases.entries()) {
    const decide = async () => call('phases.decide', { projectId, rev: await rev(), phaseKey: phase.key, kind: 'approved' });
    await expect(decide(), `${phase.label} : refusée tant que rien n'est fait`).rejects.toThrow();
    // Documents et réunions obligatoires, créés comme par « Créer ce document » et « Créer cette réunion ».
    for (const d of (def.deliverables ?? []).filter((x) => x.phase === phase.key && x.obligation === 'required'))
      await finish((await call('items.create', { projectId, typeKey: d.typeKey, title: d.label, fields: {}, methodElement: d.id })).id, d.typeKey!);
    for (const m of (def.expectedMeetings ?? []).filter((x) => x.phase === phase.key && x.obligation === 'required'))
      await finish((await call('items.create', { projectId, typeKey: meeting.key, title: m.label, fields: { date_reunion: '2027-01-18' }, methodElement: m.id })).id, meeting.key);
    if (phase.exit!.checks.some((c) => c.kind === 'min_items' || c.kind === 'project')) await expect(decide(), `${phase.label} : les documents seuls ne suffisent pas`).rejects.toThrow();
    await scenario.steps[i]!(kit);
    const view = await call('phases.overview', { projectId });
    expect(view.checks.filter((c: { ok: boolean }) => !c.ok).map((c: { message: string }) => c.message), phase.label).toEqual([]);
    await decide();
  }
  await scenario.close?.(kit);
  const closure = await call('projects.closureOverview', { id: projectId });
  expect(closure.checks.filter((c: { ok: boolean }) => !c.ok).map((c: { message: string }) => c.message), 'clôture').toEqual([]);
  await call('projects.close', { id: projectId, rev: await rev(), kind: 'approved', comment: 'Bilan' });
  expect((await call('projects.get', { id: projectId })).project.status).toBe('closed');
}

/** La première version et la plus récente : un projet déjà ouvert avec la première doit encore aller au bout. */
const VERSIONS = ['1.0.0', '1.1.0'] as const;
const VERSIONS_D1110 = [...VERSIONS, '1.2.0'] as const;
const nothing = async () => {};

describe('D-809 — un projet ordinaire va jusqu’à la clôture', () => {
  it.each(VERSIONS)('Achat de matériel (%s)', async (version) => {
    let demande = '';
    let commande = '';
    await walk('pret.achat_materiel', {
      steps: [
        async (k) => {
          demande = await k.add('demande_materiel', ['retenue']);
          await k.add('ligne_budgetaire', [], { montant_prevu: 5000 });
        },
        async (k) => {
          await k.add('devis', [], { montant: 4800 });
          await k.add('decision', ['prise'], { decideur: 'Camille', date_decision: '2027-02-01' });
        },
        async (k) => {
          commande = await k.add('commande', ['accord_demande', 'accordee', 'en_cours'], { montant: 4800 });
          await k.add('reception', ['controlee'], { commande, date_reception: '2027-03-01' });
        },
        async (k) => {
          // Depuis la 1.1.0, la remise se confirme (D-873) ; passer droit à « Servie » reste permis.
          await k.go(demande, version === '1.0.0' ? ['servie'] : ['remise', 'servie']);
        },
      ],
      close: (k) => k.go(commande, ['close']),
    }, version);
  }, 60_000);

  it.each(VERSIONS_D1110)('Déploiement sur plusieurs sites (%s)', async (version) => {
    let sites: string[] = [];
    let probleme = '';
    await walk('pret.deploiement', {
      steps: [
        async (k) => {
          sites = [await k.add('site_a_deployer'), await k.add('site_a_deployer')];
        },
        async (k) => {
          await k.go(sites[0]!, ['termine']);
        },
        async (k) => {
          await k.go(sites[1]!, ['termine']);
        },
        async (k) => {
          probleme = await k.add('probleme');
          await k.go(probleme, ['resolu']);
        },
      ],
    }, version);
  }, 60_000);

  it.each([...VERSIONS_D1110, '1.3.0'])('Travaux et aménagement : un lot décrit, puis attribué, fini, et réceptionné à la dernière étape (%s)', async (version) => {
    let lot = '';
    await walk('pret.travaux', {
      steps: [
        async (k) => {
          lot = await k.add('lot_travaux');
        },
        async (k) => {
          await k.go(lot, ['attribue'], { entreprise: await k.add('fournisseur') });
          await k.add('decision', ['prise'], { decideur: 'Camille', date_decision: '2027-02-01' });
        },
        async (k) => {
          await k.go(lot, ['en_travaux', 'fini']);
          await k.add('visite', ['faite'], { date_visite: '2027-03-01' });
          // Une journée notée n'a pas de statut : elle ne retient pas la clôture.
          if (version === '1.3.0') await k.add('journee_chantier', [], { jour: '2027-03-01' });
        },
        async (k) => {
          await k.go(lot, ['receptionne']);
          await k.add('reserve', ['levee']);
        },
      ],
    }, version);
  }, 60_000);

  it.each(VERSIONS)('Événement (%s)', async (version) => {
    let temps = '';
    await walk('pret.evenement', {
      steps: [
        async (k) => {
          await k.add('ligne_budgetaire', [], { montant_prevu: 3000 });
        },
        async (k) => {
          temps = await k.add('temps_fort', [], { date_temps: '2027-05-20' });
          // Un invité qui n'a jamais répondu ne retient pas la clôture : il est seulement montré.
          if (version !== '1.0.0') await k.add('invite', [], { nom: 'Personne invitée' });
          await k.go(temps, ['confirme']);
        },
        async (k) => {
          await k.go(temps, ['tenu']);
        },
        nothing,
      ],
      fields: { date_fin: '2027-05-20' },
    }, version);
  }, 60_000);

  it.each(VERSIONS_D1110)('Accompagnement d’un changement : un groupe passé reste suivi, le résultat se mesure après la clôture (%s)', async (version) => {
    let groupe = '';
    await walk('pret.accompagnement', {
      steps: [
        async (k) => {
          groupe = await k.add('groupe_a_accompagner');
        },
        async (k) => {
          await k.add('communication_prevue', ['faite']);
          await k.add('session_formation', ['faite'], { formation: await k.add('formation'), date_session: '2027-03-10' });
        },
        async (k) => {
          await k.go(groupe, [], { passage_fait: '2027-04-01' });
        },
        async (k) => {
          await k.add('suite', [], { nature: 'resultat', echeance: '2027-09-01' });
        },
      ],
      close: (k) => k.go(groupe, ['termine']),
    }, version);
  }, 60_000);
});
