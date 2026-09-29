/**
 * Autorité du point de synchronisation (chantier K, mission 3 ; C3, ADR-K6 point 1, réponse K-11 (a)) : le point
 * embarque **le même backend** (même noyau, mêmes services, mêmes migrations) et rejoue chaque opération reçue par le
 * **même dispatcher**, sous son compte auteur (contrôles d'accès, workflow, validation), par le port de rejeu du module
 * `sync` (`syncCapturePort`). Il attribue les nœuds, fournit l'état initial (archive de sauvegarde), distribue les
 * opérations appliquées dans l'ordre de leur numéro.
 *
 * Jetons par compte : émis ou révoqués par le premier administrateur (jeton d'amorçage) ; gardés **hors de l'espace**,
 * dans le dossier du point, par leur empreinte seulement (jamais dans l'espace, la sauvegarde ni l'export).
 *
 * Limites (C3) : créations concurrentes et modifications croisées d'un même objet refusées par le rejeu (conflit de
 * révision, collision de référence), conservées et présentées au poste émetteur (C4, ADR-0013) ; seul le jeton
 * d'amorçage émet des jetons ; opérations d'un compte envoyées seulement avec le jeton de ce compte.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { BackendApp } from '../app/backend-app';
import { PosError } from '../../core/contracts/errors';
import { newId } from '../../core/domain/ids';
import { pushRequestSchema, tokenRequestSchema, type PullResponse, type PushOutcome, type PushResponse, type RegisterResponse, type SyncOperation } from '../../core/sync';
import { syncCapturePort } from '../modules/sync';

export interface AuthorityAccount {
  accountId: string;
  accountName: string;
}

interface TokenEntry {
  hash: string;
  accountId: string;
  accountName: string;
  issuedAt: string;
  revokedAt: string | null;
}

interface TokenFile {
  tokens: TokenEntry[];
  nodes: { node: string; accountId: string; registeredAt: string }[];
}

const digest = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');

/** Interface vue par le serveur HTTP (`server.ts`). */
export interface SyncAuthority {
  accountOfToken(token: string): AuthorityAccount | null;
  register(account: AuthorityAccount): Promise<RegisterResponse>;
  snapshot(): Promise<{ bytes: Buffer; seq: number }>;
  push(account: AuthorityAccount, body: unknown): Promise<PushResponse>;
  pull(after: number): Promise<PullResponse>;
  issueToken(body: unknown): Promise<{ accountId: string; accountName: string; token: string }>;
  revokeToken(body: unknown): Promise<{ accountId: string; revoked: boolean }>;
}

export class PointAuthority implements SyncAuthority {
  private chain: Promise<unknown> = Promise.resolve();
  private readonly tokensPath: string;

  /**
   * @param app backend du point, espace d'équipe ouvert, compte d'administration choisi (sauvegardes de l'état initial)
   * @param dataDir dossier du point (hors de l'espace) : jetons par empreinte, nœuds attribués
   */
  constructor(
    private readonly app: BackendApp,
    dataDir: string,
  ) {
    this.tokensPath = join(dataDir, 'jetons-des-comptes.json');
  }

  /** Une opération à la fois (rejeu, état initial, émission de jeton) : ordre total du point. */
  private exclusive<T>(fn: () => Promise<T> | T): Promise<T> {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => undefined);
    return run;
  }

  private readTokens(): TokenFile {
    if (!existsSync(this.tokensPath)) return { tokens: [], nodes: [] };
    return JSON.parse(readFileSync(this.tokensPath, 'utf8')) as TokenFile;
  }

  private writeTokens(f: TokenFile): void {
    const tmp = `${this.tokensPath}.tmp`;
    writeFileSync(tmp, JSON.stringify(f, null, 2), { mode: 0o600 });
    renameSync(tmp, this.tokensPath);
  }

  private get db() {
    return this.app.requireSession().db;
  }

  private account(accountId: string): AuthorityAccount & { active: boolean } {
    const r = this.db.get<{ id: string; name: string; active: number }>('SELECT id, name, active FROM access_accounts WHERE id = ?', accountId);
    if (!r) throw new PosError('NOT_FOUND', 'Compte inconnu de l’espace du point.');
    return { accountId: r.id, accountName: r.name, active: !!r.active };
  }

  accountOfToken(token: string): AuthorityAccount | null {
    const h = Buffer.from(digest(token), 'hex');
    for (const t of this.readTokens().tokens) {
      if (t.revokedAt) continue;
      const other = Buffer.from(t.hash, 'hex');
      if (other.length === h.length && timingSafeEqual(other, h)) return { accountId: t.accountId, accountName: t.accountName };
    }
    return null;
  }

  private lastSeq(): number {
    return this.db.get<{ n: number | null }>(`SELECT MAX(seq) AS n FROM sync_authority_log WHERE status = 'applied'`)?.n ?? 0;
  }

  register(account: AuthorityAccount): Promise<RegisterResponse> {
    return this.exclusive(() => {
      const a = this.account(account.accountId);
      if (!a.active) throw new PosError('FORBIDDEN', 'Compte désactivé : inscription refusée.');
      const node = newId();
      const f = this.readTokens();
      f.nodes.push({ node, accountId: a.accountId, registeredAt: new Date().toISOString() });
      this.writeTokens(f);
      return { node, seq: this.lastSeq(), accountId: a.accountId, accountName: a.accountName };
    });
  }

  /** État initial d'un poste : archive de sauvegarde de l'espace du point (mêmes contrôles que `backup.restore`). */
  snapshot(): Promise<{ bytes: Buffer; seq: number }> {
    return this.exclusive(async () => {
      const seq = this.lastSeq();
      const dir = mkdtempSync(join(tmpdir(), 'pos-point-etat-'));
      try {
        const file = join(dir, 'etat.zip');
        await this.app.call('backup.create', { destination: file });
        return { bytes: readFileSync(file), seq };
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
  }

  push(account: AuthorityAccount, body: unknown): Promise<PushResponse> {
    return this.exclusive(async () => {
      const req = pushRequestSchema.parse(body);
      const port = syncCapturePort(this.app);
      if (!port) throw new PosError('INTERNAL', 'Rejeu indisponible sur le point.');
      const results: PushOutcome[] = [];
      for (const op of req.ops as SyncOperation[]) {
        // Idempotence (revue P31-10) : une opération déjà reçue n'est jamais rejouée ; son résultat d'origine est rendu.
        const seen = this.db.get<{ seq: number; status: 'applied' | 'refused' }>('SELECT seq, status FROM sync_authority_log WHERE id = ?', op.id);
        if (seen) {
          results.push({ id: op.id, status: 'duplicate', seq: seen.status === 'applied' ? seen.seq : null, original: seen.status });
          continue;
        }
        let outcome: { ok: true } | { ok: false; code: string; message: string };
        if (op.accountId !== account.accountId) {
          outcome = { ok: false, code: 'FORBIDDEN', message: `Opération du compte « ${op.accountName} » envoyée avec le jeton du compte « ${account.accountName} » : refusée.` };
        } else if (op.node !== req.node) {
          outcome = { ok: false, code: 'FORBIDDEN', message: 'Opération d’un autre nœud : refusée.' };
        } else {
          const r = await port.replay({ id: op.id, method: op.method, params: op.params, createdIds: op.createdIds, accountId: op.accountId, accountName: op.accountName, at: op.at });
          outcome = r.ok ? { ok: true } : { ok: false, code: r.error.code, message: r.error.message };
        }
        const now = new Date().toISOString();
        const ins = this.db.run(
          'INSERT INTO sync_authority_log (id, node, op, status, code, message, received_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          op.id,
          req.node,
          JSON.stringify(op),
          outcome.ok ? 'applied' : 'refused',
          outcome.ok ? null : outcome.code,
          outcome.ok ? null : outcome.message,
          now,
        );
        const seq = Number(ins.lastInsertRowid);
        results.push(outcome.ok ? { id: op.id, status: 'applied', seq } : { id: op.id, status: 'refused', code: outcome.code, message: outcome.message });
      }
      return { results };
    });
  }

  pull(after: number): Promise<PullResponse> {
    return Promise.resolve().then(() => {
      const rows = this.db.all<{ seq: number; op: string }>(`SELECT seq, op FROM sync_authority_log WHERE status = 'applied' AND seq > ? ORDER BY seq LIMIT 500`, after);
      return { ops: rows.map((r) => ({ ...(JSON.parse(r.op) as SyncOperation), seq: r.seq })), last: this.lastSeq() };
    });
  }

  issueToken(body: unknown): Promise<{ accountId: string; accountName: string; token: string }> {
    return this.exclusive(() => {
      const { accountId } = tokenRequestSchema.parse(body);
      const a = this.account(accountId);
      if (!a.active) throw new PosError('FORBIDDEN', 'Compte désactivé : aucun jeton émis.');
      const token = randomBytes(32).toString('base64url');
      const f = this.readTokens();
      const now = new Date().toISOString();
      // Un seul jeton actif par compte : l'ancien est révoqué.
      for (const t of f.tokens) if (t.accountId === accountId && !t.revokedAt) t.revokedAt = now;
      f.tokens.push({ hash: digest(token), accountId, accountName: a.accountName, issuedAt: now, revokedAt: null });
      this.writeTokens(f);
      return { accountId, accountName: a.accountName, token };
    });
  }

  revokeToken(body: unknown): Promise<{ accountId: string; revoked: boolean }> {
    return this.exclusive(() => {
      const { accountId } = tokenRequestSchema.parse(body);
      const f = this.readTokens();
      let revoked = false;
      const now = new Date().toISOString();
      for (const t of f.tokens) {
        if (t.accountId === accountId && !t.revokedAt) {
          t.revokedAt = now;
          revoked = true;
        }
      }
      this.writeTokens(f);
      return { accountId, revoked };
    });
  }
}

/**
 * Ouvre (ou crée depuis l'archive de l'espace du propriétaire, au premier démarrage) l'espace du point dans
 * `dataDir/espace`, puis choisit le premier compte d'équipe (propriétaire, administrateur) pour les sauvegardes de
 * l'état initial. Le rejeu, lui, se fait toujours sous le compte auteur de chaque opération.
 */
export async function openPointWorkspace(app: BackendApp, dataDir: string, archive: string | undefined): Promise<void> {
  const directory = join(dataDir, 'espace');
  if (!existsSync(directory)) {
    if (!archive) throw new PosError('VALIDATION', 'Premier démarrage du point : l’archive de sauvegarde de l’espace d’équipe est exigée (état initial).');
    await app.call('backup.restore', { path: archive, directory });
  }
  await app.call('workspace.open', { directory });
  const db = app.requireSession().db;
  const team = db.get<{ value: string }>(`SELECT value FROM access_settings WHERE key = 'team'`)?.value === '1';
  if (!team) throw new PosError('VALIDATION', 'L’espace du point n’est pas un espace d’équipe : passez l’espace en équipe avant de créer son archive.');
  const owner = db.get<{ id: string }>('SELECT id FROM access_accounts WHERE active = 1 ORDER BY created_at, id LIMIT 1');
  if (!owner) throw new PosError('VALIDATION', 'Aucun compte actif dans l’espace du point.');
  await app.call('access.selectAccount', { accountId: owner.id });
}
