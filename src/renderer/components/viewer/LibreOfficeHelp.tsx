/**
 * Aide « installer LibreOffice » (B1-VISIONNEUSE-DOCUMENTS ; UC-40 ; D-59) : montrée à la place d'un message technique quand
 * LibreOffice manque ou est incomplet, pour la visionneuse des documents et pour les diapositives de la séance. L'adresse de
 * téléchargement s'écrit en texte (sélectionnable d'un clic) : **aucun lien** ni ouverture de site par l'application.
 * « Vérifier de nouveau » refait la détection sans redémarrer ; trouvé, la main est rendue par `onFound`.
 */
import { useState } from 'react';
import type { ConverterFamily, ConverterStatus } from '../../../core/contracts/api/documents';
import { LIBREOFFICE_DOWNLOAD_URL, LIBREOFFICE_MISSING, OFFICE_CONVERTER_NAME, libreOfficeModuleMissing } from '../../../core/documents/view-formats';
import { ApiError, call } from '../../api/client';
import { Button } from '../ui';
import './viewer.css';

/** LibreOffice absent ou incomplet : l'aide remplace le message (`details` du refus `UNSUPPORTED` du backend). */
export interface HelpNeeded {
  state: 'absent' | 'incomplete';
  family: ConverterFamily;
}

export function helpNeeded(e: unknown): HelpNeeded | undefined {
  if (!(e instanceof ApiError) || e.code !== 'UNSUPPORTED') return undefined;
  const d = e.details as { converter?: unknown; family?: unknown } | undefined;
  const family = d?.family;
  if ((d?.converter !== 'absent' && d?.converter !== 'incomplete') || (family !== 'text' && family !== 'spreadsheet' && family !== 'presentation' && family !== 'drawing')) return undefined;
  return { state: d.converter, family };
}

export const LIBREOFFICE_STILL_ABSENT = 'LibreOffice n’est toujours pas trouvé sur ce poste. S’il vient d’être installé, vérifiez qu’il l’est dans le dossier habituel (Program Files).';

/**
 * Ce que dit l'aide après une nouvelle détection : `null` quand le poste sait traiter la famille (la visionneuse reprend).
 * Word, Excel et PowerPoint du poste (`Microsoft Office`) trouvés sans l'application voulue : LibreOffice est toujours absent.
 */
export function helpAfterRecheck(status: Pick<ConverterStatus, 'state' | 'name' | 'families'>, family: ConverterFamily): string | null {
  if (status.state !== 'absent' && status.families[family]) return null;
  return status.state === 'absent' || status.name === OFFICE_CONVERTER_NAME ? LIBREOFFICE_STILL_ABSENT : libreOfficeModuleMissing(family);
}

/** Explication et marche à suivre (quatre pas) ; `recheckLabel` : nom du bouton qui refait la détection à l'endroit où l'aide est montrée. */
export function LibreOfficeSteps({ recheckLabel = 'Vérifier de nouveau' }: { recheckLabel?: string }) {
  return (
    <div className="viewer-help-steps">
      <p>
        LibreOffice est un logiciel libre et gratuit, à installer à part. Une fois installé, Project OS s’en sert pour afficher vos fichiers. Rien ne quitte votre ordinateur. Vous n’en avez besoin que si Word, Excel ou PowerPoint manque, ou pour un dessin (Visio, Publisher, Draw). Les PDF et les images s’affichent sans lui.
      </p>
      <p>Pour l’installer :</p>
      <ol>
        <li>
          Dans votre navigateur, ouvrez cette adresse : <code className="viewer-url" data-libreoffice-url>{LIBREOFFICE_DOWNLOAD_URL}</code>
        </li>
        <li>Téléchargez LibreOffice (choisissez Windows, ou votre système), puis lancez le fichier téléchargé.</li>
        <li>Gardez les choix proposés par l’installation.</li>
        <li>Revenez ici et cliquez sur « {recheckLabel} ». Il n’est pas nécessaire de fermer Project OS.</li>
      </ol>
    </div>
  );
}

export function LibreOfficeHelp({
  state,
  family,
  onFound,
  onOpenInEditor,
}: {
  state: 'absent' | 'incomplete';
  family: ConverterFamily;
  /** LibreOffice sait maintenant traiter la famille : l'appelant reprend ce qu'il faisait. */
  onFound: () => void;
  /** Ouvre le fichier dans l'éditeur du poste (secours) ; absent : pas de bouton. */
  onOpenInEditor?: () => void;
}) {
  const [checking, setChecking] = useState(false);
  const [still, setStill] = useState<string | null>(null);
  const recheck = async () => {
    setChecking(true);
    setStill(null);
    try {
      const status = await call('documents.converterStatus', { refresh: true });
      const message = helpAfterRecheck(status, family);
      if (message === null) onFound();
      else setStill(message);
    } catch (e) {
      setStill(e instanceof Error ? e.message : String(e));
    } finally {
      setChecking(false);
    }
  };
  return (
    <section className="banner banner-warning viewer-help" aria-label="Installer LibreOffice" data-libreoffice-help data-libreoffice-state={state}>
      <h4>{state === 'incomplete' ? libreOfficeModuleMissing(family) : LIBREOFFICE_MISSING}</h4>
      <LibreOfficeSteps />
      {still && (
        <p role="status" data-libreoffice-still>
          {still}
        </p>
      )}
      <div className="viewer-help-actions">
        <Button size="sm" variant="primary" disabled={checking} onClick={() => void recheck()}>
          Vérifier de nouveau
        </Button>
        {onOpenInEditor && (
          <Button size="sm" onClick={onOpenInEditor}>
            Ouvrir dans l’éditeur du poste
          </Button>
        )}
      </div>
    </section>
  );
}
