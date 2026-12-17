/**
 * Avis « dossier synchronisé » (SAV-6b, REV-DE-3 e ; UC-02, UC-03 ; chantier SAV-FINALISATION, tranche T-B) : le dossier
 * choisi pour un espace, à l'accueil ou à la restauration, est sous OneDrive, Dropbox ou un service semblable. L'écran le
 * **dit** et propose un dossier du PC par un bouton « Utiliser <dossier> » ; jamais un refus (la personne garde son choix).
 * La vérification (`backup.checkDirectory`) est toujours permise et ne lit qu'un chemin du poste : aucun droit à lire avant
 * l'appel, aucun refus possible au Journal.
 */
import { useEffect, useState } from 'react';
import type { DirectoryCheck } from '../../../core/contracts/api/backup';
import { call } from '../../api/client';
import { Button } from '../../components/ui';

/** Délai après la dernière frappe avant de vérifier le dossier saisi. */
const CHECK_DELAY_MS = 300;

/**
 * Vérification du dossier saisi, après un court délai ; `null` tant que la réponse ne porte pas sur le texte actuel du champ
 * (frappe en cours, dossier remplacé par le bouton), si le champ est vide ou si la vérification a échoué (rien n'est dit).
 */
export function useSyncedFolderCheck(path: string): DirectoryCheck | null {
  const wanted = path.trim();
  const [check, setCheck] = useState<{ path: string; result: DirectoryCheck } | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let active = true;
    const timer = setTimeout(() => {
      void call('backup.checkDirectory', { path: wanted }).then(
        (result) => active && setCheck({ path: wanted, result }),
        () => active && setCheck(null),
      );
    }, CHECK_DELAY_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [wanted]);
  return check && check.path === wanted ? check.result : null;
}

/**
 * Avis affiché sous le champ du dossier d'un espace : dossier synchronisé (SAV-6b), dossier profond sous Windows (D-395,
 * DATA-N14 : chemin de plus de 90 signes, des pièces pourraient ne pas s'ouvrir dans Word) ; rien sinon. Jamais un refus.
 */
export function SyncedFolderNotice({ check, onUse, disabled }: { check: DirectoryCheck | null; onUse: (directory: string) => void; disabled?: boolean }) {
  const deep = check?.deepFolder ? (
    <div className="banner banner-warning" role="status" data-testid="deep-folder-notice">
      <p>{check.deepFolder}</p>
    </div>
  ) : null;
  if (!check?.synced) return deep;
  const { alternative } = check;
  return (
    <>
      {deep}
      <div className="banner banner-warning" role="status" data-testid="synced-folder-notice">
        <p>
          {`Ce dossier est synchronisé par ${check.synced.service}. Un espace de travail n’y est pas à sa place : le service copie ses fichiers pendant que le logiciel les modifie, ce qui peut créer des conflits ou abîmer l’espace. Choisissez plutôt un dossier du PC ; pour garder une copie hors du PC, faites une sauvegarde chiffrée.`}
        </p>
        {alternative && (
          <Button size="sm" onClick={() => onUse(alternative)} {...(disabled ? { disabled } : {})}>
            {`Utiliser ${alternative}`}
          </Button>
        )}
      </div>
    </>
  );
}
