// La galerie de l'accueil (R455) : quelle image vient après, ou avant. Module pur, sans import.

/** L'indice de l'image voisine (`sens` : 1 ou -1), en boucle, sans les images en échec ; null s'il n'en reste pas d'autre que `i`. */
export function voisine(i, sens, n, enEchec = new Set()) {
  for (let pas = 1; pas < n; pas += 1) {
    const j = (((i + sens * pas) % n) + n) % n;
    if (!enEchec.has(j)) return j;
  }
  return null;
}
