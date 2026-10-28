/** Visionneuse de l'onglet Documents (B1-VISIONNEUSE-DOCUMENTS) : octets à afficher d'une version. */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';

export async function viewVersion(_p: ApiParams<'documents.viewVersion'>): Promise<ApiResult<'documents.viewVersion'>> {
  throw new PosError('INTERNAL', 'Visionneuse : pas encore construite.');
}
