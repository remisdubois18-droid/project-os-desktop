/**
 * Mandat D-288, tranche studio-suites (Demande D1 de s05 ; UC-11, UC-12) — une règle de la méthode qui compare un nombre, écrite par le
 * Studio (`fromFlat`, « 40 000 » saisi à la française), enregistrée en brouillon puis publiée par l'API réelle (backend sur un dossier
 * temporaire, sans écran). Les projets à 39 999, 40 000 et sans réponse ; la version précédente garde son empreinte. Le type « Réunion »
 * ajouté d'un clic (D2) et le pluriel proposé (D3) passent aussi l'enregistrement et la publication. Données fictives.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { newObjectType } from '../../src/core/studio/editing';
import { addMeeting, addMeetingKind, updateMeeting } from '../../src/core/studio/meeting-editing';
import { addRule, fromFlat, toFlat, updateRule } from '../../src/core/studio/rule-editing';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const KEY = 'user.amenagement_quartier';
const DELIB = 'doc_delib';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Quartiers' });
});
afterEach(() => env.cleanup());

/** Version 1.0.0 : quatre étapes, « Montant estimé » (nombre), la délibération obligatoire au cadrage ; aucune règle. */
function v100(): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  Object.assign(d, { key: KEY, version: '1.0.0', name: 'Aménagement de quartier', formatVersion: 2 });
  d.projectFields = [...d.projectFields, { key: 'montant', label: 'Montant estimé', type: 'number' }];
  d.phases = [
    { key: 'cadrage', label: 'Cadrage', exit: { id: 'sortie_cadrage', label: 'Fin du cadrage', checks: [] } },
    { key: 'etudes', label: 'Études', exit: { id: 'sortie_etudes', label: 'Fin des études', checks: [] } },
  ];
  d.closure = { checks: [] };
  d.deliverables = [{ id: DELIB, label: 'Délibération budgétaire', phase: 'cadrage', typeKey: 'document', obligation: 'required' }];
  return d as MethodDefinition;
}

const ok = <T extends object>(r: T | { refused: string }): T => {
  expect(r, JSON.stringify(r)).not.toHaveProperty('refused');
  return r as T;
};

/** Ce que fait le Studio pour la 1.1.0 : la règle « Petit montant » composée à plat, « est inférieur à » « 40 000 ». */
function v110Studio(base: MethodDefinition): MethodDefinition {
  let def: MethodDefinition = { ...structuredClone(base), version: '1.1.0' };
  const { def: avecRegle, ruleId } = ok(addRule(def, 'Petit montant'));
  def = avecRegle;
  const when = fromFlat({ combinator: 'all', conditions: [{ kind: 'answer', field: 'montant', op: 'lt', value: '40 000' }] }, def);
  def = ok(updateRule(def, ruleId, { when, then: [{ do: 'exclude', target: { kind: 'deliverable', id: DELIB } }] })).def;
  return def;
}

const delib = async (projectId: string): Promise<Json | undefined> =>
  (((await app.call('phases.overview', { projectId })) as Json).expected.documents as Json[]).find((d) => d.label === 'Délibération budgétaire');
const creer = async (name: string, version: string, fields: Json): Promise<string> =>
  ((await app.call('projects.create', { name, methodKey: KEY, methodVersion: version, fields } as never)) as Json).id as string;

describe('studio-suites D1 — « Montant estimé » est inférieur à 40 000, du Studio à la publication', () => {
  it('brouillon enregistré puis relu : `lt`, la valeur est un nombre ; publication ; 39 999 retire, 40 000 et sans réponse gardent', async () => {
    await app.call('methods.createDraft', { key: KEY, version: '1.0.0', name: 'Aménagement de quartier', definition: v100() } as never);
    const v10 = (await app.call('methods.publish', { key: KEY, version: '1.0.0' })) as Json;
    const empreinte10 = ((await app.call('methods.get', { key: KEY, version: '1.0.0' })) as Json).checksum as string;
    expect(empreinte10).toBeTruthy();
    expect(v10).toBeTruthy();

    const draft = (await app.call('methods.createDraft', { from: { key: KEY, version: '1.0.0' } } as never)) as Json;
    expect(draft.version).toBe('1.1.0');
    const lu0 = ((await app.call('methods.get', { key: KEY, version: '1.1.0' })) as Json).definition as MethodDefinition;
    await app.call('methods.updateDraft', { key: KEY, version: '1.1.0', definition: v110Studio(lu0) } as never);

    const relu = ((await app.call('methods.get', { key: KEY, version: '1.1.0' })) as Json).definition as Json;
    const regle = (relu.conditionalRules as Json[]).find((r) => r.label === 'Petit montant')!;
    expect(regle.when).toEqual({ op: 'lt', field: 'montant', value: 40000 });
    expect(typeof regle.when.value).toBe('number');
    // Relue par le Studio : modifiable, « est inférieur à », « 40000 » dans le champ.
    expect(toFlat(regle.when)).toEqual({ combinator: 'all', conditions: [{ kind: 'answer', field: 'montant', op: 'lt', value: '40000' }] });

    await app.call('methods.publish', { key: KEY, version: '1.1.0' });
    expect(((await app.call('methods.get', { key: KEY, version: '1.0.0' })) as Json).checksum).toBe(empreinte10);

    const petit = await creer('Rue des Écoles', '1.1.0', { montant: 39999 });
    const borne = await creer('Place du Marché', '1.1.0', { montant: 40000 });
    const vide = await creer('Square des Tilleuls', '1.1.0', {});
    expect(await delib(petit)).toBeUndefined();
    expect(await delib(borne)).toMatchObject({ required: true });
    expect(await delib(vide)).toMatchObject({ required: true });
    // La 1.0.0 n'a pas de règle : 39 999 y garde la délibération.
    expect(await delib(await creer('Allée des Peupliers', '1.0.0', { montant: 39999 }))).toMatchObject({ required: true });
  });
});

describe('studio-suites D2, D3 — le type « Réunion » d’un clic et le pluriel proposé passent l’enregistrement et la publication', () => {
  it('brouillon sans sorte « réunion » : type ajouté, réunion obligatoire, « Contribution » au pluriel proposé ; publié, rien de bloquant', async () => {
    const base: Souple = v100();
    const parties = new Set(base.objectTypes.filter((t: Souple) => t.traits.includes('meeting')).map((t: Souple) => t.key));
    base.objectTypes = base.objectTypes.filter((t: Souple) => !parties.has(t.key));
    base.views = base.views.filter((v: Souple) => !(v.typeKeys ?? []).some((k: string) => parties.has(k)));
    await app.call('methods.createDraft', { key: KEY, version: '1.0.0', name: 'Aménagement de quartier', definition: base } as never);

    let def = ok(addMeetingKind(base)).def;
    const m = ok(addMeeting(def, 'cadrage'));
    def = ok(updateMeeting(m.def, m.meetingId, { label: 'Réunion publique', obligation: 'required' })).def;
    def = { ...def, objectTypes: [...def.objectTypes, newObjectType(def, 'Contribution')] };
    expect(((await app.call('methods.validate', { definition: def } as never)) as Json).issues).toEqual([]);
    await app.call('methods.updateDraft', { key: KEY, version: '1.0.0', definition: def } as never);
    await app.call('methods.publish', { key: KEY, version: '1.0.0' });

    const publie = ((await app.call('methods.get', { key: KEY, version: '1.0.0' })) as Json).definition as Json;
    const reunions = (publie.objectTypes as Json[]).filter((t) => (t.traits as string[]).includes('meeting'));
    expect(reunions.map((t) => [t.label, t.pluralLabel])).toEqual([['Réunion', 'Réunions']]);
    expect((publie.objectTypes as Json[]).find((t) => t.label === 'Contribution')!.pluralLabel).toBe('Contributions');
    expect(publie.expectedMeetings).toEqual([expect.objectContaining({ label: 'Réunion publique', phase: 'cadrage', obligation: 'required' })]);
  });
});
