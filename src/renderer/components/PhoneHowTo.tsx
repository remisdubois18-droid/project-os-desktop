import { PHONE_ERASE } from './phone-erase';

/** Comment ouvrir sur un téléphone une page à emporter (D-1131, D-1560), et ce qu'elle laisse lire. */
export function PhoneHowTo({ shows }: { /** Ce que la page montre : « nom du projet, entreprises ». */ shows: string }) {
  return (
    <details>
      <summary>Comment l’ouvrir sur le téléphone</summary>
      <p>Copiez le fichier sur le téléphone, par câble ou par message.</p>
      <ul>
        <li>Android : dans « Fichiers », touchez longuement le fichier, puis « Ouvrir avec » et « Chrome ».</li>
        <li>iPhone : partagez le fichier, puis choisissez « Microsoft Edge » (application gratuite). Safari ne sait pas ouvrir ce genre de page.</li>
      </ul>
      <p>Ouvrez-la une fois avant de partir. La page n’est pas protégée : toute personne qui l’a peut lire ce qu’elle montre ({shows}).</p>
      <p>Une fois les notes ajoutées ici : {PHONE_ERASE.charAt(0).toLowerCase() + PHONE_ERASE.slice(1)}</p>
    </details>
  );
}
