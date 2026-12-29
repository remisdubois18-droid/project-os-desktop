/**
 * Formes impossibles d'une adresse électronique (D-852), communes aux messages et aux invitations : signe invisible, point en trop,
 * partie de domaine vide ou bordée d'un tiret, longueur au-delà de RFC 5321. Chaque appelant garde sa propre liste de signes admis.
 */
import { hasInvisibleChar } from './text';

export function impossibleAddress(address: string): boolean {
  const at = address.lastIndexOf('@');
  const [name, domain] = [address.slice(0, at), address.slice(at + 1)];
  return (
    at < 1 ||
    address.length > 254 ||
    name.length > 64 ||
    hasInvisibleChar(address) ||
    /^\.|\.$|\.\./.test(name) ||
    domain.split('.').some((part) => part === '' || part.length > 63 || part.startsWith('-') || part.endsWith('-'))
  );
}

/** Destinataires sans répétition : une adresse déjà citée, même à une majuscule près, n'y est pas deux fois. */
export function onceEach(addresses: readonly string[]): string[] {
  const seen = new Set<string>();
  return addresses.filter((a) => !seen.has(a.toLowerCase()) && seen.add(a.toLowerCase()));
}
