/**
 * SEC-01 / CH-83, constat SEC-C-3 : `scrubSecrets` (`src/core/providers/transport.ts`) ne masque jamais un secret de
 * moins de 4 caractères (un si court fragment défigurerait les messages) ; un secret plus court accepté par le
 * contrat reviendrait donc en clair dans un message du serveur ou du fournisseur. Le contrat impose donc 4
 * caractères au moins sur les méthodes `*.setKey`/`*.setSecret`, avant toute écriture dans le coffre.
 * `connectors.mailSetSecret` : le plancher de 4 caractères est déjà exigé par le service de messagerie avec un motif
 * dédié « Mot de passe trop court : 4 caractères au moins … » (MC17-M-2, éprouvé par
 * `tests/integration/connectors-mail.test.ts`) — le contrat laisse ce refus précis remonter plutôt que le masquer
 * derrière « Paramètres invalides. ».
 */
import { describe, expect, it } from 'vitest';
import { providersParams } from '../../src/core/contracts/api/providers';
import { connectorsParams } from '../../src/core/contracts/api/connectors';

const id = 'c0a1b2c3';
const issuesOf = (r: { success: boolean; error?: { issues: { message: string }[] } }) => (r.success ? [] : (r.error?.issues ?? []).map((i) => i.message));

describe('SEC-C-3 — plancher de 4 caractères sur les secrets (masquage)', () => {
  it('providers.setKey : « a7 » refusé à la validation (rien n’est écrit) ; « a7x9 » accepté', () => {
    const s = providersParams['providers.setKey'];
    const bad = s.safeParse({ id, key: 'a7' });
    expect(bad.success).toBe(false);
    expect(issuesOf(bad).join(' '), 'motif lisible').toMatch(/4 caractères/);
    for (const k of ['', 'a', 'a7', 'a7x']) expect(s.safeParse({ id, key: k }).success, JSON.stringify(k)).toBe(false);
    expect(s.safeParse({ id, key: 'a7x9' }).success).toBe(true);
    expect(s.safeParse({ id, key: 'sk-' + 'a'.repeat(3997) }).success, 'borne haute conservée (4000)').toBe(true);
    expect(s.safeParse({ id, key: 'k'.repeat(4001) }).success).toBe(false);
  });

  it('connectors.setSecret : « x1y » refusé à la validation ; « x1yz » accepté', () => {
    const s = connectorsParams['connectors.setSecret'];
    const bad = s.safeParse({ id, secret: 'x1y' });
    expect(bad.success).toBe(false);
    expect(issuesOf(bad).join(' '), 'motif lisible').toMatch(/4 caractères/);
    for (const v of ['', 'x', 'x1', 'x1y']) expect(s.safeParse({ id, secret: v }).success, JSON.stringify(v)).toBe(false);
    expect(s.safeParse({ id, secret: 'x1yz' }).success).toBe(true);
    expect(s.safeParse({ id, secret: 's'.repeat(4000) }).success, 'borne haute conservée (4000)').toBe(true);
    expect(s.safeParse({ id, secret: 's'.repeat(4001) }).success).toBe(false);
  });

  it('connectors.mailSetSecret : le contrat reste permissif — le plancher est tenu par le service (MC17-M-2)', () => {
    // « Qz7 » (3 caractères) passe le contrat puis est refusé par le service avec son motif dédié
    // (« Mot de passe trop court : 4 caractères au moins … »), éprouvé par connectors-mail.test.ts.
    expect(connectorsParams['connectors.mailSetSecret'].safeParse({ id, secret: 'Qz7' }).success).toBe(true);
  });
});
