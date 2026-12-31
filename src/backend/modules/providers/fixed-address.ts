/** Adresse imposée d'une connexion par compte (D-430). */
import { PosError } from '../../../core/contracts/errors';
import type { ProviderDescriptor } from '../../../core/providers';
import { CHATGPT_PROVIDER_ID, chatGptEndpoints } from './chatgpt-account';

export const FIXED_ADDRESS_CHANGED = 'L’adresse de cette connexion par compte a été modifiée : rien n’est envoyé. Supprimez la connexion puis rebranchez votre compte.';

/**
 * Adresse imposée (D-430) : une connexion par compte n'envoie qu'au service de ce compte (API ChatGPT ; Claude Code, qui
 * choisit seul sa destination), jamais à une adresse gardée dans l'espace, qui peut venir d'ailleurs.
 */
export function fixedBaseUrlOf(d: ProviderDescriptor): string | null {
  if (d.id === CHATGPT_PROVIDER_ID) return chatGptEndpoints().api;
  if (d.protocol === 'claude-code') return d.defaultBaseUrl;
  return null;
}

export function assertFixedAddress(r: { base_url: string | null }, d: ProviderDescriptor): void {
  const fixed = fixedBaseUrlOf(d);
  if (fixed && r.base_url !== fixed) throw new PosError('VALIDATION', FIXED_ADDRESS_CHANGED);
}
