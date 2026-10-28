/**
 * A2-METHODES-DOCUMENT, étape 3 : enchaînement « Ajouter le modèle d'exemple » avec un `call` simulé : ordre exact, reprise
 * après un échec à chacune des quatre étapes sans recréer ce qui existe, jamais deux modèles d'exemple, droits lus avant
 * toute écriture. L'API réelle est exercée par `tests/integration/a2-modele-exemple.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { Binding, TemplateDetail } from '../../src/core/contracts/api/documents';
import { addExampleModel, exampleModelRights, EXAMPLE_WRITES } from '../../src/renderer/features/documents/example-model-steps';

const BINDINGS: Binding[] = [{ slot: 'projet', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' }];
const ENV = { methodKey: 'builtin.simple', docTypeKey: 'document', bindings: BINDINGS };
const NAME = 'Tableau de suivi (exemple)';

/** Espace simulé : un seul modèle possible, avancement visible, échec injecté à un appel donné. */
function fake(failAt: string | null = null) {
  const log: string[] = [];
  let t: TemplateDetail | null = null;
  let failed = false;
  const call = async (method: string, params: Record<string, unknown>): Promise<unknown> => {
    log.push(method);
    if (failAt === method && !failed) {
      failed = true;
      throw new Error(`échec simulé de ${method}`);
    }
    switch (method) {
      case 'documents.listTemplates':
        return t ? [t] : [];
      case 'documents.getTemplate':
        return t;
      case 'documents.addFromLibrary':
        t = { id: 'T1', name: String(params['name']), originRef: 'generique.suivi v1', origin: 'library', archived: false, methodKey: null, typeKey: null, publishedVersion: null, versions: [{ id: 'V1', status: 'draft', bindings: [] }] } as unknown as TemplateDetail;
        return t;
      case 'documents.associateTemplate':
        t = { ...t!, methodKey: String(params['methodKey']), typeKey: String(params['typeKey']) };
        return t;
      case 'documents.setBindings':
        t = { ...t!, versions: [{ ...t!.versions[0]!, bindings: params['bindings'] as Binding[] }] } as TemplateDetail;
        return t.versions[0];
      case 'documents.publishTemplateVersion':
        t = { ...t!, publishedVersion: 1, versions: [{ ...t!.versions[0]!, status: 'published' }] } as TemplateDetail;
        return t;
      default:
        throw new Error(`appel inattendu ${method}`);
    }
  };
  return { call: call as never, log, get template() { return t; } };
}

describe('enchaînement', () => {
  it('ordre exact : liste → ajout → association → liens → publication', async () => {
    const f = fake();
    const r = await addExampleModel(f.call, ENV);
    expect(r).toEqual({ ok: true, templateId: 'T1' });
    expect(f.log).toEqual(['documents.listTemplates', 'documents.addFromLibrary', 'documents.associateTemplate', 'documents.setBindings', 'documents.publishTemplateVersion']);
    expect(f.template).toMatchObject({ name: NAME, methodKey: 'builtin.simple', typeKey: 'document', publishedVersion: 1 });
  });

  it.each([
    ['documents.addFromLibrary', 'rien'],
    ['documents.associateTemplate', 'ajouté'],
    ['documents.setBindings', 'ajouté et associé'],
    ['documents.publishTemplateVersion', 'ajouté, associé et relié'],
  ])('échec à %s : message et état exact (« %s »), puis reprise sans recréer', async (failAt, done) => {
    const f = fake(failAt);
    const first = await addExampleModel(f.call, ENV);
    expect(first.ok).toBe(false);
    if (first.ok) return;
    expect(first.message).toContain(`échec simulé de ${failAt}`);
    expect(first.done.toLowerCase()).toContain(done);
    // Reprise : jamais deux modèles, aucun appel déjà fait n'est refait.
    const second = await addExampleModel(f.call, ENV);
    expect(second).toEqual({ ok: true, templateId: 'T1' });
    expect(f.template).toMatchObject({ name: NAME, publishedVersion: 1 });
    const counts = (m: string) => f.log.filter((x) => x === m).length;
    expect(counts('documents.addFromLibrary')).toBe(failAt === 'documents.addFromLibrary' ? 2 : 1);
    expect(counts('documents.associateTemplate')).toBe(failAt === 'documents.associateTemplate' ? 2 : 1);
    expect(counts('documents.setBindings')).toBe(failAt === 'documents.setBindings' ? 2 : 1);
    expect(counts('documents.publishTemplateVersion')).toBe(failAt === 'documents.publishTemplateVersion' ? 2 : 1);
  });

  it('un échec de la liste n’écrit rien', async () => {
    const f = fake('documents.listTemplates');
    const r = await addExampleModel(f.call, ENV);
    expect(r.ok).toBe(false);
    expect(f.log).toEqual(['documents.listTemplates']);
  });
});

describe('droits lus avant toute écriture', () => {
  const perm = (answers: Record<string, 'yes' | 'no' | 'partial'>) => async (method: string) => answers[method] ?? 'yes';
  it('les quatre écritures sont lues, dans l’ordre', () => {
    expect(EXAMPLE_WRITES).toEqual(['documents.addFromLibrary', 'documents.associateTemplate', 'documents.setBindings', 'documents.publishTemplateVersion']);
  });
  it('tout permis : rien à dire', async () => {
    expect(await exampleModelRights(perm({}))).toBeNull();
  });
  it.each(['no', 'partial'] as const)('un droit « %s » : la carte n’est pas offerte et la raison est dite', async (p) => {
    const reason = await exampleModelRights(perm({ 'documents.publishTemplateVersion': p }));
    expect(reason).toMatch(/droit/);
    expect(reason).not.toMatch(/trait|type d['’]usage|workflow|rattachement|association|\(s\)/i);
  });
  it('un droit refusé : aucun appel d’écriture n’est jamais fait', async () => {
    const f = fake();
    const reason = await exampleModelRights(perm({ 'documents.setBindings': 'no' }));
    expect(reason).not.toBeNull();
    expect(f.log).toEqual([]);
  });
});
