/**
 * Signature d'une extension (R-29 ; ADR-N4 de la fiche du chantier N) : format du fichier `extension.sig` et règles
 * d'issue. Logique pure : la vérification cryptographique (Ed25519) est faite par le backend (`node:crypto`).
 *
 * Contenu signé : les octets exacts de `extension.json`, qui portent l'empreinte SHA-256 de chaque fichier ; le contrôle
 * de l'archive garantit que tout fichier est déclaré et conforme. La signature atteste l'identité (clé de l'éditeur) et
 * l'intégrité ; elle n'autorise rien : isolation et permissions restent vérifiées.
 */
import { z } from 'zod';

export const EXTENSION_SIGNATURE_FILE = 'extension.sig';
export const EXTENSION_SIGNATURE_FORMAT = 'project-os/extension-signature' as const;
export const EXTENSION_SIGNATURE_FORMAT_VERSION = 1 as const;
export const EXTENSION_SIGNATURE_ALGORITHM = 'ed25519' as const;
/** Taille maximale du fichier de signature. */
export const EXTENSION_SIGNATURE_MAX_BYTES = 16 * 1024;

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

const SignatureFileSchema = z.strictObject({
  format: z.literal(EXTENSION_SIGNATURE_FORMAT),
  formatVersion: z.literal(EXTENSION_SIGNATURE_FORMAT_VERSION),
  algorithm: z.literal(EXTENSION_SIGNATURE_ALGORITHM),
  publisher: z.string().trim().min(1).max(200),
  /** Clé publique de l'éditeur : SPKI DER en base64. */
  publicKey: z.string().min(16).max(1024).regex(BASE64),
  /** Signature Ed25519 des octets de `extension.json`, en base64. */
  signature: z.string().min(16).max(1024).regex(BASE64),
});

export type ExtensionSignatureFile = z.infer<typeof SignatureFileSchema>;

/** Lit le fichier de signature ; `{ error }` s'il est illisible ou d'un format inconnu (signature invalide : refus). */
export function parseSignatureFile(text: string): { file: ExtensionSignatureFile } | { error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    return { error: 'Le fichier de signature (extension.sig) n’est pas un JSON lisible.' };
  }
  const parsed = SignatureFileSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: 'Le fichier de signature (extension.sig) est mal formé ou d’un format inconnu (signature Ed25519 « project-os/extension-signature » v1 attendue).' };
  }
  return { file: parsed.data };
}

/** Texte du fichier de signature (JSON indenté). */
export function serializeSignatureFile(file: ExtensionSignatureFile): string {
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** Empreinte lisible d'une clé : 64 caractères hexadécimaux groupés par 4 (`AB12 CD34 …`). */
export function formatFingerprint(hex: string): string {
  return (hex.toUpperCase().match(/.{1,4}/g) ?? []).join(' ');
}

export const FINGERPRINT_PATTERN = /^[0-9a-f]{64}$/;

/**
 * Clés d'éditeur approuvées d'office dans tout espace (SEC-N16, D-378) : celles de l'éditeur du produit, et elles seules.
 * Une clé publique n'est pas un secret ; la clé privée correspondante ne doit jamais entrer dans le dépôt. Liste vide tant
 * que l'éditeur du produit n'a pas créé sa clé de signature d'extensions : toute autre clé s'approuve, empreinte
 * comparée, dans l'espace (à la première installation ou dans la politique de signature).
 */
export const PRODUCT_EXTENSION_PUBLISHERS: readonly { fingerprint: string; name: string }[] = [];
