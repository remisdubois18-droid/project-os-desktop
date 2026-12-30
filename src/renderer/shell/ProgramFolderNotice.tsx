/**
 * Avertissement non bloquant pour un Espace de travail rangé dans le dossier où Project OS est installé (D-1300) : le désinstallateur des
 * versions 0.10.10 et précédentes vidait ce dossier en entier. Masquable pour la session.
 */
import { useState } from 'react';
import { Button } from '../components/ui';

export function ProgramFolderNotice() {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <div className="banner banner-warning" role="note" data-program-folder="true">
      <strong>Espace de travail rangé avec le programme.</strong> Il se trouve dans le dossier où Project OS est installé, et désinstaller une ancienne
      version pourrait l’effacer. Faites une sauvegarde, fermez l’Espace de travail, déplacez son dossier ailleurs, par exemple dans vos Documents, puis
      ouvrez-le à sa nouvelle place.{' '}
      <Button size="sm" variant="ghost" onClick={() => setHidden(true)}>
        Masquer
      </Button>
    </div>
  );
}
