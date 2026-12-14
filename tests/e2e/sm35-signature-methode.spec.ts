/**
 * SM-35 — Signature facultative du fichier de méthode dans l'application assemblée (Electron réel, coffre applicatif de l'essai ; ni
 * deux ordinateurs, ni Windows, ni trousseau du système). Parcours : export signé par la fenêtre (case « Signer avec la clé de ce
 * poste »), aperçu « Signé par cet ordinateur » ; fichier signé par un autre ordinateur : « inconnu », importable ; fichier non
 * signé : l'aperçu le dit ; fichier retouché après signature : refus en français, aucune version de plus.
 */
import { expect, test, type Page } from '@playwright/test';
import { generateKeyPairSync, createHash, sign } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { PROJECT_SIGNATURE_ALGORITHM, PROJECT_SIGNATURE_VERSION, METHOD_PACK_SIGNATURE_DOMAIN } from '../../src/core/contracts/project-signature';
import { signedMessage } from '../../src/core/domain/project-signature';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { checksumOf } from '../../src/backend/util/hash';
import { buildPack, serializePack } from '../../src/core/studio/pack';
import { phasesMethod } from '../../src/core/methods/builtin';
import { ensureTestVault, launch, sandbox } from './app';
import { carte, cartesCompletes } from './helpers/studio-galerie';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

const META = { author: 'Poste d’à côté', exportedAt: '2026-11-12T08:00:00.000Z', software: { name: 'Project OS', version: '0.9.0' } };

test('fichier de méthode signé : export par la fenêtre, signataire montré, non signé dit, signature cassée refusée', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { page } = await launch(s, { depliages: false });
  await page.getByLabel('Nom de l’espace').fill('Signatures');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Signatures'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Signatures');
  await ensureTestVault(page);

  // Méthode au format 2 minimale (comme SM-18) : la méthode fournie « phases » déclarée au format 2.
  const def = { ...structuredClone(phasesMethod), key: 'user.atelier_sig', version: '1.0.0', name: 'Atelier signé', formatVersion: 2 } as never as Record<string, any>;
  def.deliverableCategories = [{ id: 'cat_etudes', label: 'Études' }];
  def.deliverables = [{ id: 'doc_note', label: 'Note de cadrage', phase: 'cadrage', category: 'cat_etudes', typeKey: 'document', obligation: 'optional' }];
  await api(page, 'methods.createDraft', { key: 'user.atelier_sig', version: '1.0.0', name: def.name, definition: def });
  await api(page, 'methods.publish', { key: 'user.atelier_sig', version: '1.0.0' });

  // Export signé par la fenêtre.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Méthodes', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await cartesCompletes(page);
  const c = carte(page, 'Atelier signé');
  await c.getByRole('button', { name: 'Plus d’actions pour « Atelier signé »' }).click();
  await c.getByRole('button', { name: /^Exporter la version 1\.0\.0 de « Atelier signé »/ }).click();
  await expect(dialog).toContainText('Facultatif');
  const signe = join(s.root, 'signe.json');
  await dialog.getByLabel('Fichier de destination').fill(signe);
  await dialog.getByLabel('Signer avec la clé de ce poste').check();
  await dialog.getByRole('button', { name: 'Exporter', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(existsSync(signe)).toBe(true);
  const json = JSON.parse(readFileSync(signe, 'utf8')) as { signature: Record<string, string>; checksum: string };
  expect(Object.keys(json.signature).sort()).toEqual(['alg', 'publicKey', 'signature', 'v']);

  const lire = async (fichier: string) => {
    const retour = page.getByRole('button', { name: 'Retour aux méthodes' });
    if (await retour.isVisible()) await retour.click();
    await page.getByRole('button', { name: 'Importer un fichier' }).click();
    await dialog.getByLabel('Fichier du pack').fill(fichier);
    await dialog.getByRole('button', { name: 'Lire le pack' }).click();
  };

  // Le fichier de ce poste : « Signé par cet ordinateur ».
  await lire(signe);
  await expect(dialog.getByTestId('pack-signature')).toContainText('Signé par cet ordinateur');
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  // Un fichier non signé : l'aperçu le dit.
  const nonSigne = join(s.root, 'non-signe.json');
  writeFileSync(nonSigne, serializePack(buildPack({ ...def, key: 'user.atelier_ext', name: 'Atelier venu d’ailleurs' } as unknown as MethodDefinition, META, checksumOf)));
  await lire(nonSigne);
  await expect(dialog.getByTestId('pack-signature')).toContainText('n’est pas signé');
  await dialog.getByRole('button', { name: 'Annuler' }).click();

  // Un fichier signé par un autre ordinateur (autre clé) : « inconnu », importable.
  const autre = generateKeyPairSync('ed25519');
  const base = buildPack({ ...def, key: 'user.atelier_autre', name: 'Atelier de l’autre poste' } as unknown as MethodDefinition, META, checksumOf);
  const texte = JSON.parse(serializePack(base)) as Record<string, unknown>;
  const der = autre.publicKey.export({ format: 'der', type: 'spki' });
  const membre = { v: PROJECT_SIGNATURE_VERSION, alg: PROJECT_SIGNATURE_ALGORITHM, publicKey: der.toString('base64'), signature: sign(null, Buffer.from(signedMessage(texte, METHOD_PACK_SIGNATURE_DOMAIN), 'utf8'), autre.privateKey).toString('base64') };
  const inconnu = join(s.root, 'inconnu.json');
  writeFileSync(inconnu, `${JSON.stringify({ ...texte, signature: membre }, null, 2)}\n`);
  await lire(inconnu);
  await expect(dialog.getByTestId('pack-signature')).toContainText('que ce poste ne connaît pas');
  await expect(dialog.getByTestId('pack-signature')).toContainText(createHash('sha256').update(der).digest('hex').slice(0, 4).toUpperCase());
  await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(dialog).toBeHidden();
  const avant = (await api<{ key: string }[]>(page, 'methods.list', {})).length;

  // Fichier retouché après signature (code de contrôle recalculé) : refus en français, rien d'écrit.
  const casse = JSON.parse(readFileSync(signe, 'utf8')) as Record<string, any>;
  casse.release.note = 'Note changée à la main';
  const { checksum: _c, signature, ...corps } = casse;
  void _c;
  const cassePath = join(s.root, 'casse.json');
  writeFileSync(cassePath, `${JSON.stringify({ ...corps, checksum: checksumOf(corps), signature }, null, 2)}\n`);
  await lire(cassePath);
  await expect(dialog).toContainText('La signature de ce fichier est fausse');
  await expect(dialog).toContainText('Rien n’a été modifié.');
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  expect(await api<unknown[]>(page, 'methods.list', {})).toHaveLength(avant);
});
