/**
 * Décision d'accès des écritures de service (chantier K, mission 3, point 4 ; D3-3, EC-44, pré-câblage P3-2). Logique
 * pure : une écriture faite au nom d'un connecteur, d'un import, d'une extension ou d'un assistant est décidée pour le
 * **compte de l'opération** (celui qui l'a configurée ou lancée), par la même règle qu'un appel direct de la méthode
 * équivalente (`items.create`, `proposals.accept`…), sur la cible résolue par le noyau.
 */
import type { AccessAccount } from '../contracts/api/access';
import type { CapabilityRule } from './catalog';
import { decide, type AccessState } from './decision';
import type { CallTarget } from './targets';

/** Libellés des opérations de service, pour les messages. */
export const SERVICE_OPERATION_LABELS: Record<string, string> = {
  connector: 'la synchronisation d’un connecteur',
  import: 'l’import',
  extension: 'l’exécution d’une extension',
  assistant: 'la demande à un assistant',
};

export type ServiceWriteVerdict = { allowed: true } | { allowed: false; message: string; details: { capability: string; account: { id: string; name: string } | null; operation: string } };

/**
 * Décision pour une écriture de service. `rule` : règle de la méthode équivalente (absente : refus prudent) ;
 * `account` : compte de l'opération (absent ou inconnu de l'espace : refus prudent).
 */
export function decideServiceWrite(p: {
  rule: CapabilityRule | undefined;
  method: string;
  operationKind: string;
  operationAccountName: string;
  account: AccessAccount | null;
  target: CallTarget;
  state: AccessState;
  projectName: (id: string) => string;
}): ServiceWriteVerdict {
  const what = SERVICE_OPERATION_LABELS[p.operationKind] ?? `l’opération « ${p.operationKind} »`;
  const refuse = (message: string): ServiceWriteVerdict => ({
    allowed: false,
    message,
    details: { capability: p.method, account: p.account ? { id: p.account.id, name: p.account.name } : null, operation: p.operationKind },
  });
  if (!p.rule) return refuse(`Écriture refusée pendant ${what} : « ${p.method} » est absente du catalogue des capacités.`);
  if (p.rule.status === 'always') return { allowed: true };
  if (!p.account) {
    return refuse(`Écriture refusée pendant ${what} : le compte de l’opération (« ${p.operationAccountName} ») n’existe pas dans cet espace d’équipe.`);
  }
  const decision = decide({ rule: p.rule, target: p.target, account: p.account, state: p.state, projectName: p.projectName });
  if (decision.allowed) return { allowed: true };
  return refuse(`Écriture refusée pendant ${what} : ${decision.message.replace(/^Opération refusée : /, '')}`);
}
