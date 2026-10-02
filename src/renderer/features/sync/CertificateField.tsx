/**
 * Champ facultatif « Empreinte du certificat du point » (épinglage O-3, revues MC35-K-E5 et MC35-K-E6) : écrans de
 * configuration du point et de déménagement. Saisie normalisée par la fonction partagée du contrat
 * (`normalizeCertificateSha256`, aussi employée par le module `sync` et l'assistant « Rejoindre une équipe ») : 64
 * caractères hexadécimaux, avec ou sans deux-points ni espaces ; sinon message exact sous le champ, rien n'est envoyé.
 */
import { CERTIFICATE_SHA256_INVALID_MESSAGE, normalizeCertificateSha256 } from '../../../core/sync/fingerprint';
import { FormField } from '../../components/ui';

/** Paramètre à envoyer : `undefined` si le champ est vide, l'empreinte normalisée sinon ; `ok: false` si illisible. */
export function certificateParam(input: string): { ok: true; value: string | undefined } | { ok: false } {
  if (!input.trim()) return { ok: true, value: undefined };
  const pin = normalizeCertificateSha256(input);
  return pin ? { ok: true, value: pin } : { ok: false };
}

/** Empreinte groupée par deux caractères pour la lecture (forme gardée inchangée). */
export function displayPin(pin: string): string {
  return (pin.match(/.{2}/g) ?? [pin]).join(':').toUpperCase();
}

interface Props {
  id: string;
  value: string;
  onChange: (v: string) => void;
  /** Ce que vaut un champ vide (texte de l'aide). */
  emptyMeans: string;
}

export function CertificateField({ id, value, onChange, emptyMeans }: Props) {
  const invalid = !certificateParam(value).ok;
  return (
    <FormField
      label="Empreinte du certificat du point (facultatif)"
      htmlFor={id}
      hint={`Pour un certificat autosigné ou d’une autorité interne : empreinte SHA-256 donnée par l’administrateur du point (64 caractères hexadécimaux, deux-points et espaces admis). Le jeton n’est envoyé qu’à un point qui présente ce certificat ; ni l’autorité, ni le nom, ni les dates du certificat ne sont alors contrôlés. ${emptyMeans}`}
      error={invalid ? CERTIFICATE_SHA256_INVALID_MESSAGE : undefined}
    >
      <input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder="AB:CD:… ou abcd…" spellCheck={false} autoComplete="off" aria-invalid={invalid || undefined} />
    </FormField>
  );
}
