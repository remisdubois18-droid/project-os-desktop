/**
 * Avertissement durable « disque non chiffré » (D-466, constat DON-02 de l'audit du 18/12/2026) : le mot de passe de
 * l'espace chiffre la base, pas les fichiers (D-368) ; quand Windows dit que le disque de l'espace n'est pas chiffré
 * (`workspace.diskEncryption`), une pastille flottante (même forme que l'avertissement « dossier profond », D-455) le
 * rappelle sur chaque écran de l'espace. « Ne plus afficher » retient le choix pour ce dossier sur ce poste ; l'écran
 * « Chiffrement de l'espace » continue de le dire. Rien n'est affiché quand l'état est chiffré ou inconnu.
 */
import { useState } from 'react';
import { call } from '../api/client';
import { useQuery } from '../api/hooks';
import { Button } from '../components/ui';
import { diskNotEncryptedText } from '../components/protection-scope';

const HIDDEN_KEY_PREFIX = 'pos.disk-encryption-hidden:';

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function DiskEncryptionNotice({ directory }: { directory: string }) {
  const disk = useQuery(() => call('workspace.diskEncryption').catch(() => null), [directory]);
  const [hidden, setHidden] = useState(() => storage()?.getItem(HIDDEN_KEY_PREFIX + directory) === '1');
  if (hidden || disk.data?.state !== 'not-encrypted') return null;
  const hide = () => {
    try {
      storage()?.setItem(HIDDEN_KEY_PREFIX + directory, '1');
    } catch {
      /* réglage non retenu : masqué pour cette fois */
    }
    setHidden(true);
  };
  return (
    <details className="deep-folder-chip" data-disk-encryption="not-encrypted">
      <summary>
        <span aria-hidden="true">⚠</span> Disque non chiffré
      </summary>
      <div className="deep-folder-chip-body" role="note">
        <p>{diskNotEncryptedText(disk.data.volume)}</p>
        <Button size="sm" variant="ghost" onClick={hide}>
          Ne plus afficher
        </Button>
      </div>
    </details>
  );
}
