// Composants (page /ressources/composants/, demande du propriétaire, 2026-10-14) : ce que la base tire des cellules qu'on modifie sur le site de dev,
// avec les règles de l'importeur, rejouées sur toute la base par test/corps-composants.test.mjs (un changement ici doit redonner la base, sinon migration).
//   - le prix d'une ressource ou d'une gemme en RF (« 1 000 RF / 10 RO » → 1000 ; « 0,6 Ro » → 60 ; deux écritures qui ne disent pas la même valeur →
//     null, comme « 800 RF / 80 RO » de l'Os) ;
//   - la ligne du CONVERTISSEUR d'une monnaie (« 1 PP : 100 000 RF ») d'après sa valeur en RF.
// Un prix se lit sans les balises du glossaire des mots-clés (lib/mots-cles-balises.mjs : « {{id|texte}} » se lit « texte »).
// Fonctions pures, sans dépendance (sauf lib/mots-cles-balises.mjs).
import { texteSansBalises } from './mots-cles-balises.mjs';

/** Un nombre écrit à la française : espaces des milliers (espace, insécable ou fine insécable), virgule décimale (« 1 000 », « 1,5 »). */
const nombre = (t) => Number(String(t).replace(/\s+/g, '').replace(',', '.'));

/**
 * Le premier montant écrit dans une monnaie (`abreviation` : « RF », « RO », casse indifférente), lu à la française : « 1 000 RF » → 1000 (espace des
 * milliers, insécable ou fine insécable comprises), « 0,6 Ro » → 0.6 ; null s'il n'est pas écrit. Le texte se lit sans les balises du glossaire. Partagé
 * avec lib/arme-champs.mjs (prix d'un matériau d'arme), pour que les deux lisent un prix de la même façon.
 */
export function montantEcrit(texte, abreviation) {
  const m = new RegExp(String.raw`(\d[\d\s]*(?:[.,]\d+)?)\s*${abreviation}\b`, 'i').exec(String(texteSansBalises(String(texte ?? ''))));
  if (!m) return null;
  const v = nombre(m[1]);
  return Number.isFinite(v) ? v : null;
}

/**
 * Le prix en RF d'une écriture de prix (ressource.prix_rf, gemme.prix_*_rf) : « 100 RF » → 100, « 2 RO » / « 2 Ro » → 200 (1 RO =
 * 100 RF, CONVERTISSEUR de l'onglet « Équipement inventaire »), « 1 000 RF / 10 RO » → 1000 ; les deux écritures en désaccord → null ; rien de lisible → null.
 */
export function prixEnRf(prixBrut) {
  if (prixBrut === null || prixBrut === undefined) return null;
  const enRf = montantEcrit(prixBrut, 'RF');
  const ro = montantEcrit(prixBrut, 'RO');
  const deRo = ro === null ? null : Math.round(ro * 100);
  if (enRf !== null && deRo !== null) return enRf === deRo ? enRf : null;
  const v = enRf ?? deRo;
  return v === null || !Number.isFinite(v) ? null : v;
}

/**
 * Le prix écrit se contredit-il ? Vrai quand une écriture en RF et une en RO sont toutes deux lisibles et ne s'accordent pas (« 800 RF / 80 RO » : 1 RO = 100 RF) :
 * c'est le seul cas où `prixEnRf` rend null alors que le prix est écrit des deux façons ; l'écart `prix_incoherent` de la ressource le signale (serveur/ecart-de-prix.mjs).
 */
export function prixContradictoire(prixBrut) {
  if (prixBrut === null || prixBrut === undefined) return false;
  const enRf = montantEcrit(prixBrut, 'RF');
  const ro = montantEcrit(prixBrut, 'RO');
  return enRf !== null && ro !== null && enRf !== Math.round(ro * 100);
}

/** Un entier écrit avec l'espace des milliers de l'onglet (« 100 000 »). */
export const milliers = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/**
 * Le total d'un tableau d'améliorations d'arme, d'armure ou de bouclier, en une écriture unique, prix d'abord (décision R397) : « 1 550 RO + 2 matériaux »
 * (espace des milliers, « RO » en majuscules, « matériaux » en minuscules, « 1 matériau » au singulier) ; sans matériau, le prix seul (« 1 300 RO »).
 * Une somme sans valeur compte pour 0.
 */
export function totalDeCoutMateriel(ro, materiaux) {
  const r = ro ?? 0;
  const m = materiaux ?? 0;
  if (!m) return `${milliers(r)} RO`;
  const matieres = `${milliers(m)} matériau${m > 1 ? 'x' : ''}`;
  return r ? `${milliers(r)} RO + ${matieres}` : matieres;
}

/**
 * La ligne du CONVERTISSEUR d'une monnaie (monnaie.convertisseur_brut) : « 1 RO : 100 RF », « 1 PP : 100 000 RF » ; null pour l'unité (la monnaie qui
 * vaut 1, le RF : « aucune ligne »). `unite` : l'abréviation de l'unité.
 */
export const convertisseurDeMonnaie = (monnaie, unite) =>
  Number(monnaie.valeur_rf) === 1 ? null : `1 ${monnaie.abreviation} : ${milliers(monnaie.valeur_rf)} ${unite}`;

/**
 * Les conversions d'une monnaie vers les plus petites (l'onglet : « 1 PP : 1 000 RO », « 1 PP : 100 000 RF »), de la plus grande à l'unité, celles qui
 * tombent juste : [{ vers, valeur }]. `monnaies` : toutes les lignes monnaie.
 */
export function conversionsDe(monnaie, monnaies) {
  return monnaies
    .filter((m) => m.valeur_rf < monnaie.valeur_rf && monnaie.valeur_rf % m.valeur_rf === 0)
    .sort((a, b) => b.valeur_rf - a.valeur_rf)
    .map((m) => ({ vers: m, valeur: monnaie.valeur_rf / m.valeur_rf }));
}

/** Les colonnes de prix d'une gemme : la gemme entière (onglet Bâton magique) et le quart (onglet Accessoires), par qualité. */
export const PRIX_DE_GEMME = ['prix_commune', 'prix_raffinee', 'prix_parfaite', 'quart_commune', 'quart_raffinee', 'quart_parfaite'];

/** Les colonnes `_rf` d'une gemme, tirées de ses écritures `_brut`. */
export const prixDeGemmeEnRf = (ligne) => Object.fromEntries(PRIX_DE_GEMME.map((p) => [`${p}_rf`, prixEnRf(ligne[`${p}_brut`])]));

/** Libellés des tables qui citent un composant, pour l'infobulle d'un composant qui ne se supprime pas. */
const LIBELLES_DES_CITATIONS = {
  armure: 'armures', bouclier: 'boucliers', materiau_arme: 'matériaux d’arme', materiau_armure: 'matériaux d’armure', materiau_bouclier: 'matériaux de bouclier',
  recette_ingredient: 'recettes', recette_produit: 'recettes', accessoire_effet_gemme: 'effets d’accessoire', accessoire_monture: 'montures d’accessoire',
  potion_etat: 'potions', kit_alchimie: 'kits d’alchimie',
};
/** « cité par : armures, recettes » d'après les citations (« armure (21) »). */
export const pourquoiPasSupprimable = (citations) =>
  citations.length ? `Cité par : ${[...new Set(citations.map((c) => LIBELLES_DES_CITATIONS[c.replace(/ \(\d+\)$/, '')] ?? c.replace(/ \(\d+\)$/, '')))].join(', ')}` : '';
