// La liste des prétirés (page /pretires/, demande du propriétaire, 2026-12-17 : « dissocier les pages de "mes personnages" de la page des prétirés », sans filtre
// ni colonne de niveau, « juste les tris par nom / race / magie / classe ») : les colonnes, le tri et la copie d'un prétiré (R320), sur les résumés que rend le service
// (GET /api/personnages/, client/serveur/fiches.mjs#listerFiches). Module pur, importé par le navigateur et seulement par `scripts/pretires.mjs` : deux scripts de page
// n'importent jamais le même module (skill site-version-portable), il recopie donc de `lib/personnages-liste.mjs` ce dont il a besoin ; `test/pretires-liste.test.mjs`
// vérifie l'accord.

/** Les niveaux qui copient un prétiré (R320 (2) : Joueur, MJ et Créateur) ; un Observateur, un visiteur et une clé de lecture, non. */
export const NIVEAUX_QUI_COPIENT = Object.freeze(['joueur', 'mj', 'createur']);

const LIBELLES_DE_NIVEAU = Object.freeze({ observateur: 'Observateur', joueur: 'Joueur', mj: 'MJ', createur: 'Créateur' });

/** La spécialité en casse « Épéiste » (même règle que la liste des personnages). */
export const casseDeSpecialite = (nom) => String(nom ?? '').toLocaleLowerCase('fr').replace(/^\p{L}/u, (l) => l.toLocaleUpperCase('fr'));

/** Les classes d'un prétiré dans une case, dans l'ordre de leur rang : « Guerrier (Épéiste), Mage » ; '' sans classe. */
export const classesDe = (p) => [...(p.classes ?? [])]
  .sort((a, b) => (a.rang ?? 0) - (b.rang ?? 0))
  .filter((c) => c.classe)
  .map((c) => (c.specialite ? `${c.classe} (${casseDeSpecialite(c.specialite)})` : c.classe))
  .join(', ');

/** Les magies d'un prétiré dans une case : l'innée, puis l'acquise, chacune suivie de sa spécialisation entre parenthèses ; '' sans magie. */
export const magiesDe = (p) => [[p.magie_innee, p.magie_innee_specialisation], [p.magie_acquise, p.magie_acquise_specialisation]]
  .filter(([magie]) => magie)
  .map(([magie, specialisation]) => (specialisation ? `${magie} (${casseDeSpecialite(specialisation)})` : magie))
  .join(', ');

/**
 * Colonnes de la liste, dans l'ordre : portrait, nom, race, magies, classes. Ni niveau, ni filtre (demande du propriétaire) ; chaque colonne sauf le portrait se
 * trie, dans les deux sens (`tri` : la valeur de tri, `texte` : la valeur affichée).
 */
export const COLONNES = Object.freeze([
  { cle: 'portrait', titre: 'Portrait' },
  { cle: 'nom', titre: 'Nom', texte: (p) => p.nom, tri: (p) => p.nom },
  { cle: 'race', titre: 'Race', texte: (p) => p.race ?? '', tri: (p) => p.race },
  { cle: 'magies', titre: 'Magies', texte: magiesDe, tri: (p) => magiesDe(p) || null },
  { cle: 'classes', titre: 'Classes', texte: classesDe, tri: (p) => classesDe(p) || null },
]);

const colonneTriable = (cle) => COLONNES.find((c) => c.cle === cle && c.tri);

/** Le tri par défaut : par nom, croissant. */
export const TRI_PAR_DEFAUT = Object.freeze({ tri: 'nom', sens: 'asc' });

/** Les prétirés d'une liste de personnages (la réponse du service rend aussi les fiches de joueur) : tout ce qui n'est pas une fiche de joueur (sans `nature`, le service d'avant n'avait que des prétirés). */
export const pretiresDe = (personnages) => (personnages ?? []).filter((p) => !p.nature || p.nature === 'pretire');

/** Tri stable par une colonne, dans un sens ('asc' ou 'desc') ; les cases vides vont à la fin dans les deux sens. Colonne inconnue ou portrait : le nom. */
export function trier(personnages, cle, sens = 'asc') {
  const colonne = colonneTriable(cle) ?? colonneTriable('nom');
  const signe = sens === 'desc' ? -1 : 1;
  return personnages
    .map((p, i) => ({ p, i, v: colonne.tri(p) }))
    .sort((a, b) => {
      const videA = a.v === null || a.v === undefined || a.v === '';
      const videB = b.v === null || b.v === undefined || b.v === '';
      if (videA || videB) return videA === videB ? a.i - b.i : videA ? 1 : -1;
      const ordre = String(a.v).localeCompare(String(b.v), 'fr', { sensitivity: 'base', numeric: true });
      return ordre * signe || a.i - b.i;
    })
    .map((x) => x.p);
}

/** Le tri ↔ l'adresse de la page (`?tri=race&sens=desc`, seulement ce qui diffère du défaut) ; une colonne qui n'existe pas redevient le nom. */
export function triDepuisAdresse(recherche) {
  const params = new URLSearchParams(recherche);
  const tri = params.get('tri');
  const sens = params.get('sens');
  return { tri: colonneTriable(tri) ? tri : TRI_PAR_DEFAUT.tri, sens: sens === 'desc' ? 'desc' : TRI_PAR_DEFAUT.sens };
}
export function adresseDuTri({ tri, sens }) {
  const params = new URLSearchParams();
  if (tri !== TRI_PAR_DEFAUT.tri) params.set('tri', tri);
  if (sens !== TRI_PAR_DEFAUT.sens) params.set('sens', sens);
  const texte = params.toString();
  return texte ? `?${texte}` : '';
}

/** Les deux classes de la bordure d'un prétiré (celle de sa magie innée, en dégradé vers l'acquise) d'après `couleurs` (magie → ses deux classes de la palette), ou null. */
export function classesDeBordure(p, couleurs) {
  const [premiere, seconde] = [p.magie_innee_id, p.magie_acquise_id].map((id) => (id ? couleurs[id] : undefined)).filter(Boolean);
  if (!premiere) return null;
  return [premiere[0], (seconde ?? premiere)[1]];
}

/** L'adresse de l'image du portrait (`api` : « …/api/ »), suivie de l'empreinte de l'image ; null sans portrait. */
export function adresseDuPortrait(api, p) {
  if (!p.portrait?.empreinte) return null;
  return `${api}personnages/${encodeURIComponent(p.id)}/portrait/?v=${encodeURIComponent(p.portrait.empreinte)}`;
}

/** Le niveau de la session d'après la réponse de `GET /api/moi/` : 'observateur', 'joueur', 'mj' ou 'createur' ; null sans session lisible. */
export function niveauDeLaSession(moi) {
  if (!moi || typeof moi !== 'object' || moi.connecte !== true) return null;
  const niveau = moi.utilisateur?.niveau;
  return typeof niveau === 'string' && Object.hasOwn(LIBELLES_DE_NIVEAU, niveau) ? niveau : null;
}

/** « Copier le prétiré » est-il proposé (R320 (1), (2)) ? Sur un prétiré, à une session Joueur, MJ ou Créateur. Le service reste juge (403 sinon). */
export const peutCopier = (niveau, fiche) => fiche?.nature === 'pretire' && NIVEAUX_QUI_COPIENT.includes(niveau);

/** L'adresse de la fiche qu'une copie vient de créer (`adresseFiche` : celle de `/fiche/`) ; null sans identifiant. */
export const adresseDeLaCopie = (adresseFiche, copie) => (typeof copie?.id === 'string' && copie.id ? `${adresseFiche}?id=${encodeURIComponent(copie.id)}` : null);

/** La porte du site de dev (403 `acces: 'niveau'`) : la phrase nomme le niveau demandé (`niveau_requis`) s'il est connu. */
export function phraseDeLaPorte(corps) {
  const requis = typeof corps?.niveau_requis === 'string' && Object.hasOwn(LIBELLES_DE_NIVEAU, corps.niveau_requis) ? corps.niveau_requis : null;
  if (requis === null) return 'votre niveau ne suffit pas pour cette action sur ce site.';
  return `votre niveau ne suffit pas sur ce site (niveau ${LIBELLES_DE_NIVEAU[requis]}${requis === 'createur' ? '' : ' au moins'} nécessaire).`;
}

/** Le message d'une copie qui n'a pas abouti (`statut` : le code HTTP, null si le service n'a pas répondu ; `corps` : la réponse JSON). Dit que rien n'a été copié. */
export function messageDeCopie(statut, corps = null) {
  const debut = 'Le prétiré n’a pas été copié';
  const service = typeof corps?.erreur === 'string' && corps.erreur ? ` (${corps.erreur})` : '';
  if (statut === null || statut === undefined) return `${debut} : le service ne répond pas.`;
  if (statut === 401) return `${debut} : votre session a expiré, reconnectez-vous.`;
  if (statut === 403) {
    return corps?.acces === 'niveau'
      ? `${debut} : ${phraseDeLaPorte(corps)}`
      : `${debut} : votre compte n’a pas le droit de faire ce changement${service}.`;
  }
  if (statut === 404) return `${debut} : la fiche n’existe plus ou n’est plus visible pour vous. La liste est rechargée.`;
  if (statut === 400) return `${debut} : demande refusée${service}.`;
  return `${debut} : le service a répondu ${statut}${service}.`;
}
