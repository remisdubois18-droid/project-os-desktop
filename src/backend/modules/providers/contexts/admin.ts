/**
 * Contexte de l'assistant « Administration — configuration » (fiche `assistants-projet-admin` v14.2, §2.3 ; tranche
 * T2). Le serveur lit les seules **versions publiées** des méthodes (`methods.list`, puis `methods.get` de chacune), par
 * le dispatcher : mêmes contrôles et mêmes filtres que pour l'appelant. Aucune autre lecture : ni objet de projet, ni
 * `access.*`, ni `history.list`, ni brouillon de méthode. La liste blanche des champs envoyés est dans
 * `admin-context.ts`. Chaque lecture réussie est notée sans contenu (`{ method, params }`) pour être rejouée après la
 * réponse et à la relecture des réponses gardées. Aucun projet : la demande vise l'espace.
 */
import { PosError } from '../../../../core/contracts/errors';
import type { MethodVersionRecord, MethodVersionSummary } from '../../../../core/contracts/entities';
import type { AskInput } from '../../../../core/contracts/api/providers';
import { buildAdminPack } from '../admin-context';
import type { AskContext, ContextBuilder, ContextCall, ContextRead } from './types';

/** Consigne système fixe, montrée à l'aperçu avec le reste de la requête. */
export const ADMIN_SYSTEM =
  'Tu es l’assistant « Administration — configuration » de Project OS. Tu réponds en français, de façon brève, uniquement à partir des méthodes publiées fournies par l’utilisateur. Tu ne modifies rien et tu ne proposes aucune modification.';

export const adminContext: ContextBuilder = {
  assistant: 'administration',
  async build(input: AskInput, call: ContextCall, options?: { token?: string }): Promise<AskContext> {
    if (input.assistant !== 'administration') throw new PosError('VALIDATION', 'Ce constructeur de contexte est celui de l’assistant Administration.');
    const reads: ContextRead[] = [];
    const read = async <T>(method: string, params: unknown): Promise<T> => {
      const result = (await call(method, params)) as T;
      reads.push({ method, params });
      return result;
    };

    // Versions publiées seules : `methods.list` sans brouillons, puis filtre sur le statut (les dépréciées sont écartées).
    const listed = await read<MethodVersionSummary[]>('methods.list', {});
    const published = listed.filter((m) => m.status === 'published');
    const versions: MethodVersionRecord[] = [];
    for (const m of published) versions.push(await read<MethodVersionRecord>('methods.get', { key: m.key, version: m.version }));

    const pack = buildAdminPack({ versions, question: input.question, ...(options?.token ? { token: options.token } : {}) });
    return {
      assistant: 'administration',
      projectId: null,
      kinds: pack.kinds,
      entries: pack.entries,
      text: pack.text,
      notices: pack.notices,
      partialNotice: pack.partialNotice,
      sent: pack.sent,
      notSent: pack.notSent,
      reads,
    };
  },
};
