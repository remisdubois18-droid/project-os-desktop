/**
 * Formule proposée par l'assistant (chantier IA-ANON, étape 5 ; UC-41 ; D-255, D-256) — côté serveur.
 *
 * La demande ne porte que ce que l'écran a donné : libellé du type, **clé, libellé et type** de chaque champ, champ à
 * calculer, consigne (`core/providers/formula-request.ts`). Ce service **ne lit aucun élément, aucun projet, aucune
 * méthode** : il ne peut donc joindre aucune valeur. Pour une connexion hors du poste, le texte passe en plus par le
 * masquage d'IA-ANON (un nom ou un montant écrit dans la consigne part sous étiquette).
 * Accord exigé : celui de l'assistant « Administration » de la connexion (il couvre la configuration des méthodes).
 * Envoi par le registre des envois ; corps envoyé = aperçu (jeton repris une fois, empreinte). La réponse est lue par le
 * schéma des expressions ; **rien n'est écrit ni publié** : l'écran valide la formule, montre son résultat calculé sur
 * le poste et l'applique au brouillon du Studio, que seule une personne publie.
 */
import { randomBytes } from 'node:crypto';
import type { FormulaPreview, FormulaProposal } from '../../../core/contracts/api/assistantFill';
import { PosError } from '../../../core/contracts/errors';
import { checkConsent, checkPreviewConsent } from '../../../core/providers';
import { buildFormulaRequest, FORMULA_SYSTEM, readFormulaReply, type FormulaStructureField } from '../../../core/providers/formula-request';
import { retentionNotice } from '../../../core/providers/retention';
import { checksumOf } from '../../util/hash';
import type { WorkspaceSession } from '../../workspace/session';
import { maskIfOutside, type AnonymizeCall, type MaskedForSend } from './anonymize';
import type { LedgerConnection, LedgerRequest, RunLedger } from './service';

export const FORMULA_STRUCTURE_NOTICE = 'Seule la structure part : la clé, le libellé et le type de chaque champ du type choisi, le champ à calculer et votre consigne. Aucune valeur, aucun élément, aucun titre.';
export const FORMULA_LOCAL_NOTICE = 'La formule rendue est vérifiée et calculée sur ce poste ; rien n’est publié sans vous.';
export const FORMULA_CHANGED = 'La connexion ou la demande a changé depuis l’aperçu : rien n’a été envoyé. Revoyez l’aperçu puis confirmez.';
const FORMULA_FAILED = 'L’envoi à l’assistant a échoué : aucune formule proposée.';
const PREVIEW_TTL_MS = 15 * 60 * 1000;
const PREVIEW_MAX = 50;
const CONSENT = { assistant: 'administration', task: 'admin.question' } as const;

interface FormulaInput {
  configId: string;
  typeLabel: string;
  fields: FormulaStructureField[];
  targetKey: string;
  instruction: string;
}

export class FormulaService {
  readonly #previews = new Map<string, { token: string; at: number }>();

  constructor(
    readonly session: WorkspaceSession,
    readonly ledger: RunLedger,
    readonly call: AnonymizeCall,
  ) {}

  async #prepare(p: FormulaInput, moment: 'preview' | 'run', token: string): Promise<{ preview: FormulaPreview; conn: LedgerConnection; built: LedgerRequest; masked: MaskedForSend | null }> {
    const conn = this.ledger.connection(p.configId);
    if (moment === 'run') checkConsent(conn.consent, CONSENT);
    else checkPreviewConsent(conn.consent, CONSENT);
    if (!p.fields.some((f) => f.key === p.targetKey)) throw new PosError('VALIDATION', 'Le champ à calculer ne fait pas partie des champs du type.');
    const { text } = buildFormulaRequest({ ...p, token });
    const masked = await maskIfOutside(this.session, this.call, { sendsOutside: conn.sendsOutside, projectId: null }, text);
    const built = this.ledger.chatRequest(conn, { system: FORMULA_SYSTEM, messages: [{ role: 'user', content: masked ? masked.text : text }], maxTokens: conn.maxTokens });
    const retention = retentionNotice(built.shown.body, conn.sendsOutside);
    const preview: FormulaPreview = {
      config: { id: conn.configId, label: conn.label, providerLabel: conn.providerLabel, model: conn.model, destination: conn.destination, sendsOutside: conn.sendsOutside },
      request: built.shown,
      notices: [FORMULA_STRUCTURE_NOTICE, FORMULA_LOCAL_NOTICE, ...(masked ? masked.notices : []), ...(retention ? [retention] : [])],
      size: built.shown.body.length,
      fingerprint: checksumOf({ config: [conn.configId, conn.rev], url: built.shown.url, body: built.shown.body }),
    };
    return { preview, conn, built, masked };
  }

  async preview(p: FormulaInput): Promise<FormulaPreview> {
    const token = randomBytes(16).toString('hex');
    const { preview } = await this.#prepare(p, 'preview', token);
    const now = Date.now();
    for (const [k, v] of this.#previews) if (now - v.at > PREVIEW_TTL_MS) this.#previews.delete(k);
    while (this.#previews.size >= PREVIEW_MAX) this.#previews.delete(this.#previews.keys().next().value!);
    this.#previews.set(preview.fingerprint, { token, at: now });
    return preview;
  }

  async propose(p: FormulaInput & { fingerprint: string }): Promise<FormulaProposal> {
    const kept = this.#previews.get(p.fingerprint);
    this.#previews.delete(p.fingerprint);
    if (!kept || Date.now() - kept.at > PREVIEW_TTL_MS) throw new PosError('CONFLICT', FORMULA_CHANGED);
    const { preview, conn, built, masked } = await this.#prepare(p, 'run', kept.token);
    if (preview.fingerprint !== p.fingerprint) throw new PosError('CONFLICT', FORMULA_CHANGED);
    let text: string;
    try {
      text = (await this.ledger.send(conn, built.spec)).text;
    } catch {
      return { expression: null, error: FORMULA_FAILED };
    }
    try {
      if (!this.ledger.unchanged(conn)) return { expression: null, error: FORMULA_CHANGED };
      checkConsent(this.ledger.connection(conn.configId).consent, CONSENT);
    } catch {
      return { expression: null, error: FORMULA_CHANGED };
    }
    const read = readFormulaReply(masked ? masked.restore(text) : text);
    return read.ok ? { expression: read.expression, error: null } : { expression: null, error: read.message };
  }
}
