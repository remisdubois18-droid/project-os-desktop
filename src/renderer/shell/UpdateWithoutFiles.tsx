/**
 * Mise à jour d'un Espace de travail refusée parce que des fichiers conservés manquent ou ont changé (D-619) : la personne peut les remettre
 * puis recommencer, ou faire la mise à jour sans eux. Le choix vaut pour les fichiers que le refus vient de nommer, pas pour d'autres.
 */
import { Button } from '../components/ui';

/** Fichiers sans lesquels la mise à jour peut se faire : leur nombre et l'empreinte de leur liste ; `null` : le refus n'est pas celui-là, ou il est sans recours ici. */
export function filesToLeave(e: { details?: unknown } | null | undefined): { count: number; list: string } | null {
  const d = (e?.details ?? {}) as { integrity?: unknown; canLeave?: unknown; count?: unknown; list?: unknown };
  return d.integrity === 'damaged_before_update' && d.canLeave === true && typeof d.count === 'number' && typeof d.list === 'string' ? { count: d.count, list: d.list } : null;
}

export function UpdateWithoutFiles({ count, busy, onUpdate }: { count: number; busy: boolean; onUpdate: () => void }) {
  const many = count > 1;
  return (
    <section className="card" aria-labelledby="update-without-title" data-update-without>
      <h2 id="update-without-title">{many ? `Mettre à jour sans ces ${count} fichiers ?` : 'Mettre à jour sans ce fichier ?'}</h2>
      <p>
        Si vous pouvez {many ? 'les' : 'le'} remettre à {many ? 'leur' : 'sa'} place, faites-le d’abord, puis ouvrez de nouveau l’Espace de travail.
        Sinon, la mise à jour peut se faire quand même.
      </p>
      <p className="muted">
        La copie de sécurité sera faite sans {many ? 'eux' : 'lui'}. Après la mise à jour, « Fichiers à vérifier » {many ? 'les montrera' : 'le montrera'} : vous
        pourrez encore {many ? 'les' : 'le'} remettre.
      </p>
      <Button onClick={onUpdate} disabled={busy}>
        {many ? 'Mettre à jour sans ces fichiers' : 'Mettre à jour sans ce fichier'}
      </Button>
    </section>
  );
}
