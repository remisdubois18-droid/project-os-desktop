/** Où créer le mot de passe d'application d'un agenda sur un serveur (D-1399). Libellés de Nextcloud 32 en français. */
import { MoreHelp } from '../../../components/MoreHelp';

export function AppPasswordHelp({ about }: { about?: string }) {
  return (
    <MoreHelp label="Où créer ce mot de passe ?" testId="app-password-help" {...(about ? { about } : {})}>
      <p>
        Il ne sert qu’à Project OS, à la place de votre mot de passe habituel. Vous pouvez le révoquer quand vous voulez, sans rien changer d’autre.
      </p>
      <p>Dans Nextcloud :</p>
      <ol>
        <li>
          Cliquez sur votre photo, en haut à droite, puis sur <strong>Paramètres personnels</strong> (ou <strong>Paramètres</strong>).
        </li>
        <li>
          Ouvrez <strong>Sécurité</strong>, dans le menu de gauche, et descendez jusqu’à <strong>Appareils &amp; sessions</strong>.
        </li>
        <li>
          Dans <strong>Nom de l’application</strong>, écrivez « Project OS », puis cliquez sur <strong>Créer un nouveau mot de passe d’application</strong>. Nextcloud peut vous redemander votre mot de passe habituel.
        </li>
        <li>Recopiez ici le « Login » (votre identifiant) et le mot de passe affichés. Nextcloud ne montre ce mot de passe qu’une fois.</li>
      </ol>
      <p>Sur un autre serveur, votre service informatique vous dira où le créer, ou si votre mot de passe habituel convient.</p>
    </MoreHelp>
  );
}
