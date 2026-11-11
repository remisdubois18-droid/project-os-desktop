/**
 * SM-26 (D4 de SM-22, reçu de D-201) — l’écran « Documents à fournir » / « Réunions à tenir » et le passage d’étape disent la même chose.
 * `phases.overview.expected` (contrat additif) rend l’obligation effective, calculée par le même code que le passage ; l’écran l’affiche.
 * Essai de parité : ce que l’attendu déclare obligatoire à la sortie d’une étape est exactement ce que le refus de passage énumère.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';
import { atelier } from '../helpers/sm22-atelier';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const rev = async (id: string) => (await app.call('projects.get', { id })).project.rev as number;
const vue = async (id: string): Promise<Json> => (await app.call('phases.overview', { projectId: id })) as Json;
const noms = (detail: string): string[] => [...detail.matchAll(/« ([^»]+) »/g)].map((m) => m[1]!);

async function projetEnEtude(fields: Json): Promise<string> {
  await app.call('methods.importDefinition', { definition: atelier('user.atelier_sm26') });
  const id = (await app.call('projects.create', { name: 'Projet', methodKey: 'user.atelier_sm26', fields })).id as string;
  await app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey: 'demande', kind: 'approved' } as never); // « Demande » n’a ni sortie ni exigence
  return id;
}

describe('SM-26 D4 — parité entre l’obligation montrée et celle du passage', () => {
  it('une règle de la méthode qui rend un document obligatoire : l’écran le dit « Obligatoire », le passage le réclame', async () => {
    const id = await projetEnEtude({ criticite: 'standard', donnees_perso: 'oui', fournisseur: 'non' });
    const o = await vue(id);
    const docs = o.expected.documents as Json[];
    const analyse = docs.find((d) => d.id === 'doc_dp')!;
    expect(analyse).toMatchObject({ required: true, checkpoint: { phaseKey: 'etude' } });
    const requisAuPassage = docs.filter((d) => d.required && d.checkpoint.phaseKey === 'etude' && d.checkpoint.kind !== 'reminder').map((d) => d.label);
    const refus = (await app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey: 'etude', kind: 'approved' } as never).then(
      () => ({ details: [] as Json[] }),
      (e: { details: Json[] }) => e,
    )) as { details: Json[] };
    expect(refus.details.map((x) => x.message)).toContain('Documents obligatoires fournis'); // le passage réclame des documents…
    const detail = o.checks.find((c: Json) => c.message === 'Documents obligatoires fournis')?.detail ?? ''; // …et le dit par ce prérequis
    expect(noms(detail).sort()).toEqual([...requisAuPassage].sort());
    expect(requisAuPassage).toContain('Analyse des données personnelles');
  });

  it('sans la réponse qui déclenche la règle, le même document est « Facultatif » à l’écran et absent du passage', async () => {
    const id = await projetEnEtude({ criticite: 'standard', donnees_perso: 'non', fournisseur: 'non' });
    const o = await vue(id);
    expect(o.expected.documents.find((d: Json) => d.id === 'doc_dp')).toMatchObject({ required: false });
    expect(JSON.stringify(o.checks)).not.toContain('Analyse des données personnelles');
  });

  it('une réunion rendue obligatoire par une règle de la méthode : même obligation à l’écran qu’au passage', async () => {
    const id = await projetEnEtude({ criticite: 'elevee', donnees_perso: 'non', fournisseur: 'non' });
    const o = await vue(id);
    const bilan = o.expected.meetings.find((m: Json) => m.id === 'reu_bilan')!;
    expect(bilan).toMatchObject({ required: true, checkpoint: { phaseKey: 'bilan' } });
  });

  it('une obligation née d’un changement de version est datée de ce changement', async () => {
    const id = await projetEnEtude({ criticite: 'standard', donnees_perso: 'oui', fournisseur: 'non' });
    const draft = await app.call('methods.createDraft', { from: { key: 'user.atelier_sm26', version: '1.0.0' } });
    const def = structuredClone(draft.definition) as Json;
    def.deliverables.push({ id: 'doc_neuf', label: 'Annexe technique', phase: 'etude', typeKey: 'livrable', obligation: 'required' });
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    await app.call('projects.migrate', { id, rev: await rev(id), toVersion: draft.version } as never);
    const neuf = (await vue(id)).expected.documents.find((d: Json) => d.id === 'doc_neuf') as Json;
    expect(neuf.required).toBe(true);
    expect(neuf.becameRequiredOn).toMatch(/^\d{4}-\d{2}-\d{2}/);
  });
});
