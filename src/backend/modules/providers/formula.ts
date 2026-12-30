/**
 * Formule proposée par l'assistant (chantier IA-ANON, étape 5 ; UC-41 ; D-255, D-256) — côté serveur.
 *
 * La demande ne porte que ce que l'écran a donné : libellé du type, **clé, libellé et type** de chaque champ, champ à
 * calculer, consigne (`core/providers/formula-request.ts`). Ce service **ne lit aucun élément, aucun projet, aucune
 * méthode** : il ne peut donc joindre aucune valeur. Pour une connexion hors du poste, **la consigne de la personne**
 * passe en plus par le masquage d'IA-ANON (un nom ou un montant qu'elle y écrit part sous étiquette) ; les clés, les
 * libellés et les types — la structure — ne sont jamais masqués : la formule rendue doit citer les clés exactes.
 * Trace (relance 1, D6) : une ligne par envoi dans `provider_formula_runs`, sans aucun contenu ; `runs` la rend lisible
 * (chantier IA-REF, suite de D12), toujours sans contenu et sans l'empreinte du corps.
 * Accord exigé : celui de l'assistant « Administration » de la connexion (il couvre la configuration des méthodes).
 * Envoi par le registre des envois ; corps envoyé = aperçu (jeton repris une fois, empreinte). La réponse est lue par le
 * schéma des expressions ; **rien n'est écrit ni publié** : l'écran valide la formule, montre son résultat calculé sur
 * le poste et l'applique au brouillon du Studio, que seule une personne publie.
 */
import { randomBytes } from 'node:crypto';
import type { FormulaPreview, FormulaProposal, FormulaRun } from '../../../core/contracts/api/assistantFill';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { AssistantError, checkConsent, checkPreviewConsent } from '../../../core/providers';
import { buildFormulaRequest, FORMULA_SYSTEM, readFormulaReply, type FormulaStructureField } from '../../../core/providers/formula-request';
import { retentionNotice } from '../../../core/providers/retention';
import { checksumOf, sha256 } from '../../util/hash';
import type { WorkspaceSession } from '../../workspace/session';
import { REPLY_CUT } from './answer';
import { assertNoListedWord, assertRulesUnchanged, rulesInForce } from './project-rules';
import { maskIfOutside, type AnonymizeCall, type MaskedForSend } from './anonymize';
import { PreviewMemory } from './preview-memory';
import type { LedgerConnection, LedgerRequest, RunLedger } from './service-support';

export const FORMULA_STRUCTURE_NOTICE = 'Seule la structure part : la clé, le libellé et le type de chaque champ du type choisi, le champ à calculer et votre consigne. Aucune valeur, aucun élément, aucun titre.';
export const FORMULA_LOCAL_NOTICE = 'La formule rendue est vérifiée et calculée sur ce poste ; rien n’est publié sans vous.';
export const FORMULA_CHANGED = 'La connexion ou la demande a changé depuis l’aperçu : rien n’a été envoyé. Revoyez l’aperçu puis confirmez.';
const FORMULA_FAILED = 'L’envoi à l’assistant a échoué : aucune formule proposée.';
const CONSENT = { assistant: 'administration', task: 'admin.question' } as const;
/** Traces rendues par `runs` : au plus ce nombre, les plus récentes (comme les envois des assistants). */
const RUNS_MAX = 200;

interface FormulaRunRow {
  id: string;
  config_id: string;
  config_label: string;
  destination: string;
  model: string;
  sent_chars: number;
  outcome: FormulaRun['outcome'];
  error_kind: string | null;
  at: string;
  by_name: string;
}

interface FormulaInput {
  configId: string;
  typeLabel: string;
  fields: FormulaStructureField[];
  targetKey: string;
  instruction: string;
}

export class FormulaService {
  readonly #previews = new PreviewMemory<string>();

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
    // Seule la consigne de la personne est masquée : une clé ou un libellé de la structure ne doit jamais être altéré.
    const masked = await maskIfOutside(this.session, this.call, { sendsOutside: conn.sendsOutside, projectId: null }, p.instruction);
    assertNoListedWord(this.session, conn.sendsOutside, [p.typeLabel, ...p.fields.flatMap((f) => [f.key, f.label])]);
    const { text } = buildFormulaRequest({ ...p, instruction: masked ? masked.text : p.instruction, token });
    const built = this.ledger.chatRequest(conn, { system: FORMULA_SYSTEM, messages: [{ role: 'user', content: text }], maxTokens: conn.maxTokens });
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

  /**
   * Traces des demandes de formule faites depuis ce poste, de la plus récente à la plus ancienne : colonnes sans contenu
   * seulement (l'empreinte du corps n'est pas lue). Aucune autre table, aucune écriture.
   */
  runs(p: { configId?: string | undefined } = {}): FormulaRun[] {
    const rows = this.session.db.all<FormulaRunRow>(
      `SELECT id, config_id, config_label, destination, model, sent_chars, outcome, error_kind, at, by_name FROM provider_formula_runs
       WHERE kind = 'formula' ${p.configId ? 'AND config_id = ?' : ''} ORDER BY at DESC, rowid DESC LIMIT ${RUNS_MAX}`,
      ...(p.configId ? [p.configId] : []),
    );
    return rows.map((r) => ({ id: r.id, configId: r.config_id, configLabel: r.config_label, model: r.model, destination: r.destination, at: r.at, byName: r.by_name, sentChars: r.sent_chars, outcome: r.outcome, errorKind: r.error_kind }));
  }

  async preview(p: FormulaInput): Promise<FormulaPreview> {
    const token = randomBytes(16).toString('hex');
    const { preview } = await this.#prepare(p, 'preview', token);
    this.#previews.remember(preview.fingerprint, token);
    return preview;
  }

  async propose(p: FormulaInput & { fingerprint: string }): Promise<FormulaProposal> {
    const token = this.#previews.peek(p.fingerprint);
    if (token === null) throw new PosError('CONFLICT', FORMULA_CHANGED);
    const rules = rulesInForce(this.session);
    const { preview, conn, built, masked } = await this.#prepare(p, 'run', token);
    if (preview.fingerprint !== p.fingerprint) throw new PosError('CONFLICT', FORMULA_CHANGED);
    if (this.#previews.take(p.fingerprint) !== token) throw new PosError('CONFLICT', FORMULA_CHANGED);
    // Trace de l'envoi, sans contenu : connexion, destination, taille et empreinte du corps, issue.
    const body = built.shown.body;
    const trace = (outcome: 'proposed' | 'unreadable' | 'failed', errorKind: string | null) =>
      this.session.db.run(
        `INSERT INTO provider_formula_runs (id, config_id, config_label, destination, model, sent_chars, sent_sha256, outcome, error_kind, at, by_name)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        newId(), conn.configId, conn.label, conn.destination, conn.model, body.length, sha256(body), outcome, errorKind, this.session.now(), this.session.actor.name,
      );
    let text: string;
    try {
      const reply = await this.ledger.send(conn, built.spec, undefined, conn.sendsOutside ? () => assertRulesUnchanged(this.session, rules) : undefined);
      // Une formule coupée peut rester lisible et ne plus dire la même chose : jamais proposée (D-848).
      if (reply.truncated) {
        trace('unreadable', 'too_large');
        return { expression: null, error: REPLY_CUT };
      }
      text = reply.text;
    } catch (e) {
      trace('failed', e instanceof AssistantError ? e.kind : 'network');
      return { expression: null, error: FORMULA_FAILED };
    }
    try {
      if (!this.ledger.unchanged(conn)) throw new PosError('CONFLICT', FORMULA_CHANGED);
      checkConsent(this.ledger.connection(conn.configId).consent, CONSENT);
    } catch {
      trace('failed', 'bad_request');
      return { expression: null, error: FORMULA_CHANGED };
    }
    const read = readFormulaReply(masked ? masked.restore(text) : text);
    trace(read.ok ? 'proposed' : 'unreadable', read.ok ? null : 'invalid_response');
    return read.ok ? { expression: read.expression, error: null } : { expression: null, error: read.message };
  }
}
