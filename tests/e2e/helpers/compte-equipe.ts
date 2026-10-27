/**
 * Obtention d'un compte sur un poste d'équipe sous l'exigence de code (UC-36, C3/C5, D-52/D-G), par les chemins du produit :
 * - titulaire du jeton du point confirmé : `access.claimAccount` sans invitation (D-G) ;
 * - autre compte du poste : invitation émise par un administrateur (`access.issueInvitation`), puis prise à l'écran
 *   (« J’ai une invitation ») ou par `access.claimAccount` avec la valeur d'invitation ;
 * - compte qui a déjà un code sur ce poste : épreuve du code à l'écran.
 * Aucune règle de sécurité n'est contournée : le coffre de test est garanti par `ensureTestVault`, comme `team-setup.spec.ts`.
 */
import { expect, type Page } from '@playwright/test';
import type { ProjectOsBridge } from '../../../src/core/contracts/bridge';
import type { AccessStatus, IssuedInvitation } from '../../../src/core/contracts/api/access';
import { ensureTestVault } from '../app';

/** Code personnel d'essai (6 caractères au moins, exigés à la prise d'un compte). */
export const CODE_ESSAI = 'code-essai-QA-36';

export async function appelPont<T = unknown>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const bridge = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await (bridge.invoke as (method: string, params: unknown) => Promise<{ ok: boolean; data?: unknown; error?: { message: string } }>)(m as string, p);
      if (!r.ok) throw new Error(`${m as string} : ${r.error?.message ?? 'refusé'}`);
      return r.data;
    },
    [method, params] as const,
  ) as Promise<T>;
}

/**
 * Poste d'équipe ouvert dans l'application avec **son** coffre : le nœud inscrit par le test (coffre en mémoire du harnais)
 * n'y est pas lisible (`sync.node` : « lu dans le coffre seulement »). Le poste est inscrit au point avec le jeton du compte,
 * comme un utilisateur qui ouvre cet espace sur ce poste (`sync.setToken` puis `sync.register`) ; le titulaire du jeton du
 * point confirmé prend alors son compte sans invitation (D-G) et pose son code personnel.
 */
export async function prendreCompteParJeton(page: Page, accountId: string, token: string, code: string = CODE_ESSAI): Promise<AccessStatus> {
  await ensureTestVault(page);
  await appelPont(page, 'sync.setToken', { token });
  await appelPont(page, 'sync.register', undefined);
  return appelPont<AccessStatus>(page, 'access.claimAccount', { accountId, secret: code });
}

/** Un administrateur (compte courant, code connu) émet l'invitation d'un compte ; renvoie la valeur remise (affichée une seule fois). */
export async function emettreInvitation(page: Page, accountId: string, codeAdmin: string = CODE_ESSAI): Promise<string> {
  const issued = await appelPont<IssuedInvitation>(page, 'access.issueInvitation', { accountId, secret: codeAdmin });
  return issued.invitation;
}

/** Prise d'un compte à l'écran « Membres et rôles » par invitation : « Utiliser ce compte » ouvre « Prendre le compte ». */
export async function prendreCompteALEcran(page: Page, name: string, invitation: string, code: string = CODE_ESSAI): Promise<void> {
  await page.getByLabel('Choisir mon compte').selectOption({ label: name });
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Code d’invitation').fill(invitation);
  await dialog.getByLabel('Choisissez votre code').fill(code);
  await dialog.getByLabel('Confirmez votre code').fill(code);
  await dialog.getByRole('button', { name: 'Prendre le compte' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('access-current-account')).toHaveText(name);
}

/** Choix à l'écran d'un compte qui a déjà un code sur ce poste : épreuve du code. */
export async function choisirCompteALEcran(page: Page, name: string, code: string = CODE_ESSAI): Promise<void> {
  // L'option d'un compte qui a un code porte le suffixe « — code » : on la retrouve par son nom, pas par son libellé exact.
  const value = await page.getByLabel('Choisir mon compte').locator('option', { hasText: name }).first().getAttribute('value');
  await page.getByLabel('Choisir mon compte').selectOption(value!);
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/^Code/).fill(code);
  await dialog.getByRole('button', { name: 'Choisir ce compte' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('access-current-account')).toHaveText(name);
}

/**
 * Opérations non envoyées de ce poste pour les méthodes données, renvoyées au point **depuis l'application** : une fois le poste
 * inscrit (`prendreCompteParJeton`), elle a son coffre et son nœud ; le compte pris dans l'application n'est pas rechoisi dans
 * un autre coffre (le code n'y est pas). Renvoie les opérations trouvées (état avant l'envoi) et le résultat de la synchronisation.
 */
export async function envoyerDepuisLePoste(page: Page, methods: string[]): Promise<{ ops: { id: string; method: string; state: string }[]; result: { ok: boolean; sent: number; refused: number } }> {
  const journal = await appelPont<{ entries: { id: string; method: string; state: string }[] }>(page, 'sync.journal', { limit: 1000 });
  const ops = journal.entries.filter((e) => methods.includes(e.method) && (e.state === 'pending' || e.state === 'local')).reverse();
  const local = ops.filter((o) => o.state === 'local').map((o) => o.id);
  const result = await appelPont<{ ok: boolean; sent: number; refused: number }>(page, 'sync.syncNow', local.length ? { resend: local } : undefined);
  return { ops, result };
}
