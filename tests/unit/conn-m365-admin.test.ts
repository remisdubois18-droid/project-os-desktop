/**
 * Chantier CONN-M365-2, relance 1 — « ce compte administre-t-il les connecteurs de tout l'espace ? »
 * (`microsoft/handlers.ts`, `m365Administers`) : la réponse ouvre la liste de tous les comptes Microsoft 365 du poste,
 * la déconnexion et le retrait du compte d'un autre. Repli **fermé** : sans certitude, la réponse est non.
 */
import { describe, expect, it } from 'vitest';
import { M365_ADMIN_CAPABILITY, m365Administers, type M365AccessReads } from '../../src/backend/modules/connectors/microsoft/handlers';
import type { EffectiveCapability } from '../../src/core/contracts/api/access';

const capability = (decision: EffectiveCapability['decision'], method = M365_ADMIN_CAPABILITY) => ({ method, decision }) as EffectiveCapability;
const account = { id: 'c1', name: 'Camille', active: true };

function reads(p: { team: boolean; current?: boolean; account?: boolean; capabilities?: EffectiveCapability[] }): M365AccessReads & { asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    status: async () => (asked.push('status'), { team: p.team, currentAccount: p.current ? { id: account.id, name: account.name } : null }),
    permissions: async () => (asked.push('permissions'), { account: p.account ? account : null, capabilities: p.capabilities ?? [] }),
  };
}

describe('Microsoft 365 : qui administre les connecteurs (repli fermé)', () => {
  it('espace individuel : oui, sans calculer les permissions (une seule personne, aucun contrôle de droits)', async () => {
    const r = reads({ team: false });
    expect(await m365Administers(r)).toBe(true);
    expect(r.asked).toEqual(['status']);
  });

  it('espace en équipe sans compte choisi sur ce poste : non', async () => {
    expect(await m365Administers(reads({ team: true, current: false, account: false }))).toBe(false);
  });

  it('espace en équipe, compte choisi mais aperçu des permissions sans compte : non', async () => {
    expect(await m365Administers(reads({ team: true, current: true, account: false }))).toBe(false);
  });

  it('espace en équipe : oui seulement si la capacité est accordée sur tout l’espace', async () => {
    const answer = (capabilities: EffectiveCapability[]) => m365Administers(reads({ team: true, current: true, account: true, capabilities }));
    expect(await answer([capability('granted')])).toBe(true);
    expect(await answer([capability('always')])).toBe(true);
    expect(await answer([capability('partial')])).toBe(false);
    expect(await answer([capability('denied')])).toBe(false);
    expect(await answer([])).toBe(false);
    expect(await answer([capability('granted', 'connectors.m365Archive')])).toBe(false);
  });

  it('une lecture qui échoue : non (jamais oui par défaut)', async () => {
    const broken: M365AccessReads = { status: () => Promise.reject(new Error('illisible')), permissions: () => Promise.reject(new Error('illisible')) };
    expect(await m365Administers(broken)).toBe(false);
  });
});
