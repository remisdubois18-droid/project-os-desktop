/**
 * Dessins de l'apparence « Frise » (D-519) : des barres posées dans le temps, comme sur le tableau de bord. Ils accompagnent un
 * texte qui dit tout : cachés aux lecteurs d'écran, sans mot ni chiffre. Le jaune et le rouge, réservés au retard et au blocage
 * (charte §2), n'y servent jamais. Couleurs : `.drawing-…` (apparence.css), donc celles du thème.
 */

/** Accueil : les étapes d'un projet et quelques tâches, jusqu'au trait du jour. */
export function WelcomeDrawing() {
  return (
    <svg className="drawing drawing-welcome" viewBox="0 0 320 208" aria-hidden="true" focusable="false">
      {/* Étapes : une piste par étape, un jalon au bout. */}
      <rect className="drawing-line" x="0" y="8" width="128" height="6" rx="3" />
      <rect className="drawing-done" x="0" y="8" width="84" height="6" rx="3" />
      <rect className="drawing-line" x="158" y="8" width="56" height="6" rx="3" />
      <rect className="drawing-line" x="244" y="8" width="50" height="6" rx="3" />
      {[141, 227, 307].map((x, i) => (
        <rect key={x} className={i === 0 ? 'drawing-next' : 'drawing-later'} x={x - 5} y="6" width="10" height="10" rx="2" transform={`rotate(45 ${x} 11)`} />
      ))}
      {/* Tâches : une personne, une barre ; la part faite, puis la part prévue. */}
      {[
        [30, 96, 96],
        [58, 74, 74],
        [104, 118, 80],
        [150, 92, 34],
        [196, 88, 0],
      ].map(([x, width, done], i) => {
        const y = 52 + i * 34;
        return (
          <g key={x}>
            <circle className="drawing-person" cx="9" cy={y + 6} r="9" />
            <rect className="drawing-planned" x={x} y={y} width={width} height="12" rx="6" />
            {done! > 0 && <rect className="drawing-done" x={x} y={y} width={done} height="12" rx="6" />}
          </g>
        );
      })}
      <rect className="drawing-today" x="183" y="38" width="2" height="170" rx="1" />
    </svg>
  );
}

/** Écran vide : trois lignes en attente de contenu. */
export function EmptyDrawing() {
  return (
    <svg className="drawing drawing-empty" viewBox="0 0 120 60" aria-hidden="true" focusable="false">
      {[
        [22, 58],
        [40, 66],
        [70, 50],
      ].map(([x, width], i) => (
        <g key={x}>
          <circle className="drawing-person" cx="7" cy={10 + i * 20} r="7" />
          <rect className={i === 0 ? 'drawing-planned' : 'drawing-person'} x={x} y={5 + i * 20} width={width} height="10" rx="5" />
        </g>
      ))}
    </svg>
  );
}
