/** Module d'une source que la version ne traite pas encore : capacités toutes fausses, lecture et test refusés. */
import { PosError } from '../../../../core/contracts/errors';
import type { SourceModule } from './index';

export function notTestedSource(kind: string): SourceModule {
  const refuse = (): never => {
    throw new PosError('VALIDATION', `Le connecteur « ${kind} » n’est pas encore testé : il ne peut pas être utilisé. Rien n’est lu ni écrit.`);
  };
  return {
    capabilities: { implemented: false, writes: false },
    read: async () => refuse(),
    probe: async () => refuse(),
  };
}
