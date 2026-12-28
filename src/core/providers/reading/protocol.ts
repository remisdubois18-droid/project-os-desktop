/**
 * Protocole MCP (Model Context Protocol) de la lecture par une application (D-740), réduit à ce qu'elle emploie : se présenter, dire ses lectures,
 * en faire une. Deux époques sont parlées : la version 2026-07-28, sans état, et les versions d'avant, qui commencent par `initialize`.
 * Fonctions pures, partagées par la partie locale et par le programme joint au fichier pour Claude.
 */
import { READ_TOOLS, READING_INSTRUCTIONS } from './tools';

export const MODERN_VERSIONS = ['2026-07-28'] as const;
/** De la plus récente à la plus ancienne. */
export const EARLIER_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'] as const;

export const RPC = { parse: -32700, invalid: -32600, unknownMethod: -32601, params: -32602, internal: -32603, headers: -32020, version: -32022 } as const;

const META_VERSION = 'io.modelcontextprotocol/protocolVersion';
const META_SERVER = 'io.modelcontextprotocol/serverInfo';
const LIST_TTL_MS = 3_600_000;

export type RpcId = string | number;
export interface RpcMessage {
  /** `null` : notification, sans réponse. */
  id: RpcId | null;
  method: string;
  params: Readonly<Record<string, unknown>>;
  /** Version portée par la demande elle-même ; `null` : application d'une version d'avant. */
  version: string | null;
}
export interface RpcReply {
  jsonrpc: '2.0';
  id: RpcId | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}
/** Texte rendu par une lecture. */
export interface ReadAnswer {
  text: string;
  isError: boolean;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isModern = (v: string | null): boolean => (MODERN_VERSIONS as readonly string[]).includes(v ?? '');
export const isKnownVersion = (v: string): boolean => isModern(v) || (EARLIER_VERSIONS as readonly string[]).includes(v);

export const rpcError = (id: RpcId | null, code: number, message: string, data?: unknown): RpcReply => ({ jsonrpc: '2.0', id, error: { code, message, ...(data === undefined ? {} : { data }) } });

/** Une demande bien formée, ou la réponse qui la refuse. Un lot de demandes (liste) est refusé. */
export function readMessage(raw: unknown): { message: RpcMessage } | { refusal: RpcReply } {
  if (!isObject(raw) || raw.jsonrpc !== '2.0' || typeof raw.method !== 'string' || raw.method.length > 200) return { refusal: rpcError(null, RPC.invalid, 'Demande illisible.') };
  const hasId = 'id' in raw;
  const id = raw.id;
  if (hasId && !(typeof id === 'string' && id.length <= 200) && !(typeof id === 'number' && Number.isFinite(id))) return { refusal: rpcError(null, RPC.invalid, 'Identifiant de demande illisible.') };
  if (raw.params !== undefined && !isObject(raw.params)) return { refusal: rpcError(hasId ? (id as RpcId) : null, RPC.params, 'Paramètres illisibles.') };
  const params = (raw.params ?? {}) as Record<string, unknown>;
  const version = isObject(params._meta) && typeof params._meta[META_VERSION] === 'string' ? (params._meta[META_VERSION] as string) : null;
  return { message: { id: hasId ? (id as RpcId) : null, method: raw.method, params, version } };
}

/** Réponse complète, avec ce que la version de la demande exige. */
export function rpcResult(m: RpcMessage, appVersion: string, result: Record<string, unknown>): RpcReply {
  const modern = isModern(m.version) || m.method === 'server/discover';
  return { jsonrpc: '2.0', id: m.id, result: modern ? { resultType: 'complete', ...result, _meta: { [META_SERVER]: serverInfo(appVersion) } } : result };
}
const serverInfo = (version: string) => ({ name: 'project-os', title: 'Project OS', version });

export const answered = (m: RpcMessage, appVersion: string, a: ReadAnswer): RpcReply => rpcResult(m, appVersion, { content: [{ type: 'text', text: a.text }], isError: a.isError });

/**
 * Réponse aux demandes qui ne lisent aucune donnée. `'call'` : une lecture est demandée, à l'appelant de la faire ; `null` : notification.
 */
export function answerWithoutData(m: RpcMessage, appVersion: string): RpcReply | 'call' | null {
  if (m.id === null) return null;
  if (m.version !== null && !isModern(m.version)) return rpcError(m.id, RPC.version, 'Version du protocole non prise en charge.', { supported: [...MODERN_VERSIONS], requested: m.version.slice(0, 40) });
  switch (m.method) {
    case 'initialize': {
      const wanted = m.params.protocolVersion;
      const protocolVersion = (EARLIER_VERSIONS as readonly unknown[]).includes(wanted) ? wanted : EARLIER_VERSIONS[0];
      return rpcResult(m, appVersion, { protocolVersion, capabilities: { tools: {} }, serverInfo: serverInfo(appVersion), instructions: READING_INSTRUCTIONS });
    }
    case 'server/discover':
      return rpcResult(m, appVersion, { supportedVersions: [...MODERN_VERSIONS], capabilities: { tools: {} }, instructions: READING_INSTRUCTIONS, ttlMs: LIST_TTL_MS, cacheScope: 'private' });
    case 'ping':
      return rpcResult(m, appVersion, {});
    case 'tools/list':
      return rpcResult(m, appVersion, { tools: READ_TOOLS, ...(isModern(m.version) ? { ttlMs: LIST_TTL_MS, cacheScope: 'private' } : {}) });
    case 'tools/call':
      return 'call';
    default:
      return rpcError(m.id, RPC.unknownMethod, 'Demande inconnue.');
  }
}

/** En-têtes HTTP attendus d'une application moderne : ils répètent la demande. Rend le refus, ou `null`. */
export function headerRefusal(m: RpcMessage, header: (name: string) => string | undefined): RpcReply | null {
  const version = header('mcp-protocol-version');
  if (version !== undefined && !isKnownVersion(version)) return rpcError(m.id, RPC.version, 'Version du protocole non prise en charge.', { supported: [...MODERN_VERSIONS], requested: version.slice(0, 40) });
  if (!isModern(m.version) && !isModern(version ?? null)) return null;
  const mismatch = (what: string) => rpcError(m.id, RPC.headers, `L’en-tête « ${what} » ne correspond pas à la demande.`);
  if (version !== m.version) return mismatch('MCP-Protocol-Version');
  if (header('mcp-method') !== m.method) return mismatch('Mcp-Method');
  if (m.method === 'tools/call' && decoded(header('mcp-name')) !== m.params.name) return mismatch('Mcp-Name');
  return null;
}

/** Un en-tête qui ne tient pas en caractères simples est écrit « =?base64?…?= ». */
function decoded(value: string | undefined): string | undefined {
  if (value === undefined || !value.startsWith('=?base64?') || !value.endsWith('?=')) return value;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(value.slice(9, -2)), (c) => c.charCodeAt(0)));
  } catch {
    return undefined;
  }
}
