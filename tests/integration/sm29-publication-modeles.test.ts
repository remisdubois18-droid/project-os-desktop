/**
 * SM-29 (Demande DC de SM-24) — « corruption de modèle » à la publication : une nouvelle version dérivée d’une version dont des documents
 * attendus ont un modèle ne se publie pas si le fichier de ce modèle manque ou ne correspond plus à son code de contrôle (bloquant, en
 * français, au document attendu). Le lien modèle ↔ document attendu est tenu par le module Documents (SM-19) : le contrôle est au service
 * des méthodes, jamais dans la définition. Vrais espaces ; aucun modèle copié ni effacé.
 */
import { appendFileSync, chmodSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';
import { appel, comptes, methodeV2, modelePublie, NOTE_METHOD_KEY } from '../helpers/sm19-modeles';
import { versionSurDisque } from '../helpers/magasin';

let env: TestEnv;
let app: BackendApp;
let dossier: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  dossier = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dossier, name: 'WS' });
  await app.call('methods.importDefinition', { definition: methodeV2() });
});
afterEach(() => env.cleanup());

const fichierDuModele = (templateId: string): string => {
  const r = app.requireSession().db.get<{ relative_path: string }>('SELECT v.relative_path FROM document_template_versions v WHERE v.template_id = ? ORDER BY v.version DESC', templateId)!;
  return versionSurDisque(app, r.relative_path);
};
/**
 * Une version publiée est protégée en écriture (0o444). Windows : cela pose l'attribut « lecture seule » et `appendFileSync` échoue
 * alors en EPERM (rmSync aussi, selon l'implémentation) ; chmod 0o644 retire l'attribut. Sans effet sur l'assertion testée.
 */
const modifiable = (chemin: string): string => {
  chmodSync(chemin, 0o644);
  return chemin;
};
const nouvelleVersion = async () => (await app.call('methods.createDraft', { from: { key: NOTE_METHOD_KEY, version: '1.0.0' } })).version as string;
const publier = (version: string) => app.call('methods.publish', { key: NOTE_METHOD_KEY, version });
async function modeleLie() {
  const t = await modelePublie(app, env.root);
  await appel(app, 'documents.setDeliverableTemplate', { methodKey: NOTE_METHOD_KEY, deliverableId: 'doc_note', templateId: t.id });
  return t;
}
const statut = async (version: string) => (await app.call('methods.get', { key: NOTE_METHOD_KEY, version })).status;

describe('SM-29 / SM-24 DC — corruption de modèle à la publication', () => {
  it('témoin : le modèle est intact, la nouvelle version se publie', async () => {
    await modeleLie();
    const v = await nouvelleVersion();
    await expect(publier(v)).resolves.toMatchObject({ version: v, status: 'published' });
  });

  it('D-753 : un modèle ne se publie pas contre une méthode encore en préparation ; la méthode publiée, il se publie', async () => {
    const draft = await app.call('methods.createDraft', { from: { key: NOTE_METHOD_KEY, version: '1.0.0' }, key: 'note.neuve', name: 'Note neuve' });
    await expect(modelePublie(app, env.root, { methodKey: 'note.neuve' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('encore en préparation') });
    const [t] = (await app.call('documents.listTemplates', {})).filter((x) => x.methodKey === 'note.neuve');
    const last = (await app.call('documents.getTemplate', { templateId: t!.id })).versions.at(-1)!;
    expect(last.status).toBe('draft');
    await app.call('methods.publish', { key: 'note.neuve', version: draft.version });
    const done = await app.call('documents.publishTemplateVersion', { versionId: last.id, methodVersion: draft.version });
    expect(done.versions.at(-1)!.status).toBe('published');
  });

  it('le fichier du modèle a changé : refus bloquant, qui nomme le document attendu et mène à lui ; la version reste un brouillon', async () => {
    const t = await modeleLie();
    appendFileSync(modifiable(fichierDuModele(t.id)), 'octets ajoutés');
    const v = await nouvelleVersion();
    const avant = comptes(app);
    const erreur = await publier(v).then(
      () => null,
      (e) => e as { code: string; message: string; details?: { path?: string; message: string }[] },
    );
    expect(erreur?.code).toBe('VALIDATION');
    const issue = (erreur?.details ?? []).find((i) => /modèle/i.test(i.message));
    expect(issue?.message).toContain('Note de lancement');
    expect(issue?.message).toMatch(/code de contrôle/);
    expect(issue?.message).not.toMatch(/sha|empreinte|checksum/i);
    expect(issue?.path).toBe('deliverables[0]');
    expect(await statut(v)).toBe('draft');
    expect(comptes(app)).toEqual(avant);
  });

  it('le fichier du modèle manque : refus bloquant', async () => {
    const t = await modeleLie();
    rmSync(modifiable(fichierDuModele(t.id)), { force: true });
    const v = await nouvelleVersion();
    const erreur = await publier(v).then(
      () => null,
      (e) => e as { code: string; details?: { path?: string; message: string }[] },
    );
    expect(erreur?.code).toBe('VALIDATION');
    expect((erreur?.details ?? []).some((i) => /introuvable/.test(i.message) && i.path === 'deliverables[0]')).toBe(true);
    expect(await statut(v)).toBe('draft');
  });

  it('un modèle abîmé qui n’est plus lié à un document attendu de la nouvelle version, ou archivé, n’empêche pas la publication', async () => {
    const t = await modeleLie();
    appendFileSync(modifiable(fichierDuModele(t.id)), 'octets ajoutés');
    const v = await nouvelleVersion();
    const brouillon = await app.call('methods.get', { key: NOTE_METHOD_KEY, version: v });
    const definition = { ...brouillon.definition, deliverables: brouillon.definition.deliverables!.filter((d: { id: string }) => d.id !== 'doc_note') };
    await app.call('methods.updateDraft', { key: NOTE_METHOD_KEY, version: v, definition, baseChecksum: brouillon.checksum });
    await expect(publier(v)).resolves.toMatchObject({ status: 'published' });
    // Archivé : ignoré, même lié.
    const w = await nouvelleVersion();
    await app.call('documents.updateTemplate', { templateId: t.id, archived: true });
    await expect(publier(w)).resolves.toMatchObject({ status: 'published' });
  });
});
