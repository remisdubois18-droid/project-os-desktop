/** Où passent les échanges et où ils en sont : lots « dossier partagé » (D-534) puis « petit serveur » (D-541). */
import type { TeamApi } from '../../../../core/contracts/api/team';
import type { Handlers, ModuleContext } from '../../types';

type TransportMethod = 'team.checkPlace' | 'team.exchange' | 'team.exchangeNow' | 'team.movePlace';

export function createTransportHandlers(_ctx: ModuleContext): Partial<Handlers<TransportMethod & keyof TeamApi>> {
  return {};
}
