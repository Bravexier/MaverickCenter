// Édition du bestiaire depuis le site de dev (demande du propriétaire, 2026-10-11 : « Exactement comme pour les pages des règles les pages du codex
// doivent pouvoir être modifiées aussi. Cela inclut donc le Bestiaire, ainsi que la possibilité de créer / modifier / supprimer un monstre ») :
//   - les domaines des tables monstre_espece, monstre, monstre_rubrique et monstre_caracteristique pour serveur/edition.mjs (DOMAINES) : ce que la base tire du
//     texte (échelles, catégorie, lieux de rencontre, valeurs typées d'une carte et ses tables de détail) est recalculé par les fonctions de l'extraction du doc
//     (lib/monstre-champs.mjs, comme tools/bestiaire/extraire.mjs), jamais saisi ; création et suppression d'une espèce et d'une carte ;
//   - R421 (R366 appliqué au bestiaire, prudemment) : pour santé/chakra/barrière, vitesse et caractéristiques, les valeurs typées font foi quand la carte en
//     a (lib/monstre-rubriques-valeurs.mjs) : elles se modifient (monstre.sante…, monstre_caracteristique.valeur) et le texte de leur rubrique en est refait ;
//     un texte modifié qui ne porte que l'écriture de ses valeurs y est ramené, et un texte qui porte une note (ou une balise) est gardé tel quel, source de ce monstre (aucune note ne se perd) ; une carte qui écrit ces rubriques par échelle (valeurs NULL) reste du texte ;
//   - les lignes du tableau et les cartes que la page n'a pas (monstre créé depuis la construction du site : POST /api/edition/bestiaire/), rendues
//     par lib/bestiaire-rendu.mjs comme la page construite ;
//   - les capacités (décisions R66 à R69) : une capacité commune (nom, description à emplacements « {N} ») se modifie pour toutes ses cartes, se crée et
//     se supprime quand plus aucune carte ne l'a ; sur une carte, une capacité s'ajoute (à la fin), se retire (son rang reste libre), change de préfixe
//     (« [EP3] » : ep_min recalculé) ou de liste de sorts ; la valeur d'un emplacement pour une carte se règle au curseur (opération valeurs_de_capacite :
//     seule une valeur qui n'est pas la valeur commune s'écrit) ;
//   - le portrait d'une carte, ou d'une espèce sans carte (« il sera possible d'enregistrer le portrait de la même manière que dans la feuille de
//     personnage », migration 0033) : l'image et son cadrage vont ensemble (suiviDuPortrait) ; l'image entière ne sort que par POST /api/edition/portrait/.
//     Le portrait suit la tuile : la première carte d'une espèce prend celui de l'espèce, et une espèce qui perd sa dernière carte reprend le sien (sans
//     quoi l'image resterait dans la base sans tuile pour la montrer, la recadrer ou la retirer).
// Chaque écriture passe par le journal (`ctx.w`), suppressions de détail comprises : les tables des monstres n'ont pas de ON DELETE CASCADE.
// Les outils communs du service (refus, synchroniser, provenance…) sont donnés par serveur/edition.mjs (domainesDuBestiaire), sans import en retour.
import { jsonOuNull } from './partage.mjs';
import { chargerMonstres } from '../src/lib/bestiaire-db.mjs';
import { htmlDeFiche, htmlDeLigneFiche, htmlDesCapacitesDeLaCarte } from '../src/lib/bestiaire-rendu.mjs';
import { empreinteDeFiche } from '../src/lib/bestiaire-fiches.mjs';
import { bornes, echelleDuPrefixe, EMPLACEMENT, emplacements, GABARIT_DE_CARTE, lieux, RUBRIQUES, suiteDesEmplacements, valeursDeLaCarte } from '../src/lib/monstre-champs.mjs';
import { lireBalises } from '../src/lib/mots-cles-balises.mjs';
import { porteUneNote, RUBRIQUES_DEPUIS_LES_VALEURS, texteDepuisLesValeurs } from '../src/lib/monstre-rubriques-valeurs.mjs';
import { bornerCadrage, CADRAGE_PAR_DEFAUT, cadrageDe, dimensionsDuPortrait, empreinte, ZOOM_MAX, ZOOM_MIN } from '../src/lib/portrait.mjs';
import { normalize } from '../src/lib/text.mjs';
import { colonnesDeLEcriture, estUneCleDeVocabulaire, VOCABULAIRES_DU_BESTIAIRE } from '../src/lib/vocabulaires-du-bestiaire.mjs';
import { nomDuVocabulaire } from '../src/lib/lignes-d-avant-0170.mjs';
import { lireLigne } from './edition-journal.mjs';
import { idDeSousLigneDeMonstre } from '../src/lib/lignes-d-avant-0154.mjs';

const ORIGINE = 'monstres';
/**
 * Colonnes de `monstre` tirées du texte des rubriques (valeursDeLaCarte). Santé, chakra, barrière et vitesses sont aussi des valeurs modifiables (R421) : leur
 * rubrique est alors refaite depuis elles (`monstre-rubriques-valeurs.mjs`), sauf quand la carte les écrit par échelle (texte).
 */
const VALEURS_TYPEES = ['sante', 'chakra', 'barriere', 'armure_physique', 'armure_magique', 'vitesse_sol', 'vitesse_nage'];
/** Tables de détail d'une carte, puis d'une espèce : vidées (au journal) avant de supprimer la ligne qu'elles citent. */
const DETAILS_D_UNE_CARTE = ['monstre_defense', 'monstre_capacite_valeur', 'monstre_capacite', 'monstre_attaque_type', 'monstre_attaque', 'monstre_caracteristique', 'monstre_rubrique'];
const DETAILS_D_UNE_ESPECE = ['monstre_butin', 'monstre_espece_bloc', 'monstre_espece_lieu'];
/** Le portrait et son cadrage (lib/portrait.mjs), comme personnage.portrait : mêmes colonnes dans monstre et monstre_espece. */
export const COLONNES_DU_PORTRAIT = ['portrait', 'portrait_x', 'portrait_y', 'portrait_zoom'];
const portraitDe = (ligne) => Object.fromEntries(COLONNES_DU_PORTRAIT.map((c) => [c, ligne?.[c] ?? null]));

/**
 * Ce qu'une description de capacité commune peut écrire (décision R69) : des accolades seulement autour d'un entier, « {10} » (un emplacement de valeur
 * commune 10), ou d'une balise du glossaire des mots-clés (« {{clé|texte}} », lib/mots-cles-balises.mjs, que le service a déjà contrôlée) ; renvoie le
 * message du refus, ou null.
 */
function refusDeDescription(description) {
  const texte = String(description ?? '');
  let reste = '';
  let fin = 0;
  for (const b of lireBalises(texte)) {
    reste += texte.slice(fin, b.debut);
    fin = b.fin;
  }
  reste = (reste + texte.slice(fin)).replace(EMPLACEMENT, '');
  if (/[{}]/.test(reste)) return 'une accolade ne s’écrit qu’autour d’un nombre entier : « {10} » est une valeur que chaque carte peut changer (curseur).';
  if (emplacements(description).length > 20) return 'au plus 20 valeurs « {N} » par description.';
  // au-delà de 2^53, un nombre ne s'écrit plus tel quel (« 1e+21 ») : comme une valeur propre (valeurs_de_capacite)
  if (emplacements(description).some((n) => !Number.isSafeInteger(n))) return 'une valeur « {N} » est un nombre trop grand.';
  return null;
}

/** L'identifiant d'une capacité commune : normalize(nom), « + » écrit « plus » (« Science du critique+ » -> science-du-critique-plus). */
const cleDeCapacite = (nom) => normalize(String(nom ?? '').replace(/\+/g, ' plus '));
const SANS_PORTRAIT = portraitDe(null);

/**
 * Le cadrage qui suit l'image (colonnes du portrait modifiées) : sans image, pas de cadrage ; avec une image, un cadrage absent est centré sans zoom, et
 * le carré reste dans l'image (lib/portrait.mjs#bornerCadrage, la règle de la page qui recadre) — une image dont l'en-tête ne se lit pas garde le
 * cadrage reçu (ses bornes sont celles des colonnes).
 */
function suiviDuPortrait(ligne, valeurs) {
  if (!COLONNES_DU_PORTRAIT.some((c) => c in valeurs)) return {};
  if (ligne.portrait === null || ligne.portrait === undefined) return { portrait_x: null, portrait_y: null, portrait_zoom: null };
  const cadrage = {
    x: ligne.portrait_x ?? CADRAGE_PAR_DEFAUT.x,
    y: ligne.portrait_y ?? CADRAGE_PAR_DEFAUT.y,
    zoom: Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, ligne.portrait_zoom ?? CADRAGE_PAR_DEFAUT.zoom)),
  };
  const dimensions = dimensionsDuPortrait(ligne.portrait);
  const c = dimensions ? bornerCadrage(cadrage, dimensions) : cadrage;
  return { portrait_x: c.x, portrait_y: c.y, portrait_zoom: c.zoom };
}

/**
 * Les domaines du bestiaire ({ table: { colonnes?, deriver?, creer?, supprimer? } }, voir serveur/edition.mjs#DOMAINES).
 * @param {{ refus: Function, ErreurEdition: Function, synchroniser: Function, provenance: Function, idDejaEmploye: Function, ordreSuivant: Function, reference: Function }} outils
 */
export function domainesDuBestiaire({ refus, ErreurEdition, synchroniser, provenance, idDejaEmploye, ordreSuivant, reference }) {
  /** Échelles de puissance d'une écriture (« EP1 - 10 », « 2 ») : [min, max] ; aucun nombre : NULL (le texte fait foi) ; hors de 1 à 10 : refus. */
  function echelles(texte, quoi) {
    const [ep_min, ep_max] = bornes(texte);
    if (ep_min !== null && (ep_min < 1 || ep_max > 10)) throw refus(`${quoi} « ${texte} » : les échelles de puissance vont de 1 à 10.`);
    return { ep_min, ep_max };
  }
  const sourceDuSite = (ctx, quoi) => `${provenance(ctx.instant)} › ${quoi}`;
  const vider = (ctx, tables, filtre) => {
    for (const table of tables) {
      // une valeur de capacité et un type d'attaque citent leur parent par son id (migration 0154), pas par la carte : une passe par capacité ou attaque de la carte
      const parent = { monstre_capacite_valeur: ['capacite_id', 'monstre_capacite'], monstre_attaque_type: ['attaque_id', 'monstre_attaque'] }[table];
      if (parent && filtre.monstre_id !== undefined) {
        for (const l of ctx.db.prepare(`SELECT id FROM "${parent[1]}" WHERE monstre_id = ? ORDER BY rang`).all(filtre.monstre_id)) synchroniser(ctx, table, { [parent[0]]: l.id }, []);
      } else synchroniser(ctx, table, filtre, []);
    }
  };

  /**
   * Les types de dégâts des attaques d'une carte (monstre_attaque_type, migration 0130, R299) quand ses attaques sont refaites depuis le texte (`attaques` : le
   * résultat de lib/monstre-champs.mjs#attaques) : la clé étrangère n'a pas de cascade, ils partent donc avant l'attaque qu'ils citent, au journal. Les types d'une
   * attaque ne restent que si chacun de ses libellés est encore écrit dans le texte de l'attaque du même rang, dans l'ordre (R295 : un type n'est posé que si le
   * texte le nomme ; l'invariant de db-0130) ; sinon tous ceux de l'attaque sont retirés, rien n'est deviné d'un texte réécrit. Une attaque retirée perd les siens.
   */
  function suivreLesTypesDesAttaques(ctx, monstreId, attaques) {
    // les types de l'attaque de chaque rang (migration 0154 : attaque_id = `<monstre>#attaque:<rang>`), dans l'ordre de leur rang
    const enPlace = ctx.db.prepare(`SELECT a.rang AS attaque_rang, t.attaque_id, t.rang, t.type, t.libelle_ecriture, coalesce(t.libelle_ecriture, t.type) AS libelle FROM monstre_attaque_type t JOIN monstre_attaque a ON a.id = t.attaque_id
      WHERE a.monstre_id = ? ORDER BY a.rang, t.rang`).all(monstreId);
    if (!enPlace.length) return;
    const textes = new Map(attaques.map((a) => [a.rang, a.texte]));
    const gardes = new Map(); // attaque_id -> les types gardés
    for (const [rang, types] of Map.groupBy(enPlace, (t) => t.attaque_rang)) {
      let depuis = 0;
      const texte = textes.get(rang);
      const ecrits = texte !== undefined && types.every((t) => {
        const place = texte.indexOf(t.libelle, depuis);
        depuis = place + t.libelle.length;
        return place >= 0;
      });
      gardes.set(types[0].attaque_id, ecrits ? types.map(({ attaque_rang, libelle, ...t }) => t) : []);
    }
    for (const [attaqueId, types] of gardes) synchroniser(ctx, 'monstre_attaque_type', { attaque_id: attaqueId }, types);
  }

  /**
   * Le texte de la rubrique `rubrique` (la première de la carte, comme valeursDeLaCarte) réécrit depuis les valeurs de `carte` (R421), s'il en diffère. Rien
   * n'est écrit quand les valeurs manquent (la rubrique reste du texte, par échelle) ou que la carte n'a pas cette rubrique.
   */
  function refaireLeTexte(ctx, monstreId, rubrique, carte) {
    const texte = texteDepuisLesValeurs(rubrique, carte);
    const ligne = ctx.db.prepare('SELECT rang, texte FROM monstre_rubrique WHERE monstre_id = ? AND rubrique = ? ORDER BY rang LIMIT 1').get(monstreId, rubrique);
    // une note écrite à la main (ou une balise) est gardée : le texte est la source, il n'est jamais réécrit (R421)
    if (texte === null || !ligne || ligne.texte === texte || porteUneNote(rubrique, ligne.texte)) return;
    ctx.w.modifier('monstre_rubrique', { monstre_id: monstreId, rang: ligne.rang }, { texte });
  }
  /** Les six valeurs F P V S I A d'une carte telles que la base les tient ([] quand elle les écrit par échelle). */
  const caracteristiquesEnPlace = (db, monstreId) => db.prepare('SELECT caracteristique_id, valeur FROM monstre_caracteristique WHERE monstre_id = ?').all(monstreId);
  /**
   * Refuse l'écriture d'une valeur dont la rubrique reste du texte (R421) : la carte n'a pas toutes les valeurs de `rubrique` (écrites par échelle), ou n'a pas
   * cette rubrique. `carte` : les valeurs en place.
   */
  function exigerLesValeurs(ctx, monstreId, rubrique, carte) {
    const titre = RUBRIQUES[rubrique];
    if (texteDepuisLesValeurs(rubrique, carte) === null) {
      throw refus(`Rubrique « ${titre} » : cette carte l’écrit par échelle, elle reste du texte (R421) : la valeur ne se modifie pas seule, modifiez le texte de la rubrique.`);
    }
    const ligne = ctx.db.prepare('SELECT texte FROM monstre_rubrique WHERE monstre_id = ? AND rubrique = ? ORDER BY rang LIMIT 1').get(monstreId, rubrique);
    if (!ligne) throw refus(`Rubrique « ${titre} » : cette carte n’a pas cette rubrique, ses valeurs ne s’écrivent pas.`);
    if (porteUneNote(rubrique, ligne.texte)) {
      throw refus(`Rubrique « ${titre} » : son texte porte une note ou une balise (R421), il reste la source : la valeur ne se modifie pas seule, modifiez le texte de la rubrique.`);
    }
  }

  /** Les valeurs typées d'une carte et ses tables de détail, refaites depuis le texte de toutes ses rubriques (comme l'extraction du doc). */
  function suivreLaCarte(ctx, monstreId) {
    const { db, w } = ctx;
    const rubriques = db.prepare('SELECT rubrique, texte FROM monstre_rubrique WHERE monstre_id = ? ORDER BY rang').all(monstreId);
    const v = valeursDeLaCarte(rubriques);
    w.modifier('monstre', { id: monstreId }, Object.fromEntries(VALEURS_TYPEES.map((c) => [c, v[c]])));
    const filtre = { monstre_id: monstreId };
    const communes = (quoi) => ({ origine: ORIGINE, source_ref: sourceDuSite(ctx, quoi) });
    synchroniser(ctx, 'monstre_caracteristique', filtre, v.caracteristiques, communes(RUBRIQUES.caracteristiques));
    suivreLesTypesDesAttaques(ctx, monstreId, v.attaques);
    synchroniser(ctx, 'monstre_attaque', filtre, v.attaques.map((a) => ({ id: idDeSousLigneDeMonstre(monstreId, 'attaque', a.rang), ...a })), communes(RUBRIQUES.degats));
    // pas les capacités : elles ne sont plus le texte d'une rubrique (décision R66 : monstre_capacite, monstre_capacite_commune)
    synchroniser(ctx, 'monstre_defense', filtre, v.defenses, communes('Vulnérabilités, résistances, immunités'));
    // R421 : santé/chakra/barrière, vitesse et caractéristiques s'écrivent depuis leurs valeurs (un texte qui ne se lit pas en valeurs reste tel quel)
    for (const rubrique of Object.keys(RUBRIQUES_DEPUIS_LES_VALEURS)) refaireLeTexte(ctx, monstreId, rubrique, v);
  }

  /**
   * Les lieux de rencontre d'une espèce (`monstre_espece_lieu`), refaits depuis sa ligne « Lieu de rencontre » (0171, D7) : chaque lieu cite le vocabulaire `lieu` par sa clé
   * (une clé nouvelle l'y ajoute d'abord, au journal), l'écriture d'origine n'est gardée à part que si elle diffère du nom ; une clé vide (« ??? », R389) n'a que son écriture.
   */
  const suivreLesLieux = (ctx, espece) => {
    const { db, w } = ctx;
    const lignes = lieux(espece.lieu_brut).map((l) => {
      if (l.lieu_cle === '') return { rang: l.rang, lieu_id: null, lieu_ecriture: l.lieu };
      let nom = db.prepare('SELECT nom FROM lieu WHERE id = ?').get(l.lieu_cle)?.nom ?? null;
      if (nom === null) {
        w.inserer('lieu', { id: l.lieu_cle, nom: l.lieu });
        nom = l.lieu;
      }
      return { rang: l.rang, lieu_id: l.lieu_cle, lieu_ecriture: nom === l.lieu ? null : l.lieu };
    });
    synchroniser(ctx, 'monstre_espece_lieu', { espece_id: espece.id }, lignes, { origine: ORIGINE, source_ref: sourceDuSite(ctx, 'Lieu de rencontre') });
  };

  /**
   * Le type ou l'alignement écrit d'une espèce (0170, R377), traduit en colonnes stockées : sa clé (`type_id`), et l'écriture d'origine à part seulement si elle diffère
   * du nom du vocabulaire. Une écriture dont la clé n'est pas encore au vocabulaire l'ajoute (au journal, avant l'espèce) ; une écriture que la clé ne peut pas porter
   * (apostrophe, signe) est refusée.
   */
  const vocabulaire = (ctx, genre, ecriture) => {
    const { db, w } = ctx;
    const v = VOCABULAIRES_DU_BESTIAIRE[genre];
    const colonnes = colonnesDeLEcriture(genre, ecriture, (cle) => nomDuVocabulaire(db, genre, cle));
    const cle = colonnes[v.id];
    if (cle === null || nomDuVocabulaire(db, genre, cle) !== null) return colonnes;
    if (!estUneCleDeVocabulaire(cle)) throw refus(`${v.libelle} « ${ecriture} » : l’écriture ne s’écrit qu’avec des lettres, des chiffres, des espaces et des tirets.`);
    w.inserer(v.table, { id: cle, nom: String(ecriture).trim() });
    return colonnes;
  };
  /** Les colonnes stockées du type et de l'alignement d'une espèce, pour ceux que l'écriture change (`ligne` : la ligne avec ses valeurs écrites, `avant` : celle d'avant). */
  const vocabulairesChanges = (ctx, ligne, avant) => Object.fromEntries(Object.keys(VOCABULAIRES_DU_BESTIAIRE)
    .filter((genre) => (ligne[VOCABULAIRES_DU_BESTIAIRE[genre].brut] ?? null) !== (avant?.[VOCABULAIRES_DU_BESTIAIRE[genre].brut] ?? null))
    .flatMap((genre) => Object.entries(vocabulaire(ctx, genre, ligne[VOCABULAIRES_DU_BESTIAIRE[genre].brut]))));

  const MONSTRE_ESPECE = {
    colonnes(ctx, ligne, valeurs, avant) {
      // `variable` (R377) : « 0 » / « 1 » à l'écriture, NULL quand rien n'est précisé
      const variable = 'variable' in valeurs ? { variable: ligne.variable === null || ligne.variable === undefined ? null : Number(ligne.variable) } : {};
      return { ...('ep_brut' in valeurs ? echelles(ligne.ep_brut, 'Échelle de l’espèce') : {}), ...variable, ...vocabulairesChanges(ctx, ligne, avant), ...suiviDuPortrait(ligne, valeurs) };
    },
    deriver(ctx, avant, apres) {
      if (avant.lieu_brut !== apres.lieu_brut) suivreLesLieux(ctx, apres);
    },
    /** Une espèce : id tiré du nom une fois (« monstres/<nom> », suffixe -2… si l'id est pris ou a déjà servi), puis figé ; rangée à la fin du doc. */
    creer(ctx, valeurs) {
      const { db, w } = ctx;
      const cle = normalize(valeurs.nom);
      if (!cle) throw refus(`« ${valeurs.nom} » : le nom doit contenir au moins une lettre ou un chiffre.`);
      const meme = db.prepare('SELECT id FROM monstre_espece WHERE nom_cle = ?').get(cle);
      if (meme) throw new ErreurEdition(409, `L’espèce « ${valeurs.nom} » existe déjà (${meme.id}).`);
      let id = `monstres/${cle}`;
      // ni l'identifiant d'une espèce (même supprimée), ni celui d'un groupe (« monstres/ottar ») : comme l'extracteur
      for (let n = 2; lireLigne(db, 'monstre_espece', { id }) || lireLigne(db, 'monstre_groupe', { id }) || idDejaEmploye(db, ['monstre_espece'], id); n += 1) id = `monstres/${cle}-${n}`;
      const groupe = valeurs.groupe_id ? lireLigne(db, 'monstre_groupe', { id: valeurs.groupe_id }) : null;
      if (valeurs.groupe_id && !groupe) throw new ErreurEdition(404, `Groupe d’espèces introuvable : ${valeurs.groupe_id}`);
      const espece = {
        id, nom: valeurs.nom, nom_cle: cle, ordre: ordreSuivant(db, 'monstre_espece'), lettre: cle[0].toUpperCase(), ep_brut: valeurs.ep_brut,
        ...echelles(valeurs.ep_brut, 'Échelle de l’espèce'), ...vocabulairesChanges(ctx, { type_brut: valeurs.type_brut ?? null, alignement_brut: valeurs.alignement_brut ?? null }, null), variable: null, description: valeurs.description ?? null, lieu_brut: valeurs.lieu_brut ?? null, complement: null,
        origine: ORIGINE, source_ref: provenance(ctx.instant), groupe_id: groupe?.id ?? null,
      };
      w.inserer('monstre_espece', espece);
      suivreLesLieux(ctx, espece);
      return { id, resume: `Espèce créée : ${valeurs.nom}` };
    },
    /** Une espèce sans carte (ses cartes se suppriment d'abord) : ses lieux, ses blocs et son butin avec elle. */
    supprimer(ctx, cle) {
      const { db, w } = ctx;
      const espece = typeof cle.id === 'string' ? lireLigne(db, 'monstre_espece', { id: cle.id }) : null;
      if (!espece) throw new ErreurEdition(404, `Espèce introuvable : ${cle.id}`);
      const cartes = db.prepare('SELECT count(*) AS n FROM monstre WHERE espece_id = ?').get(espece.id).n;
      if (cartes) throw new ErreurEdition(409, `L’espèce « ${espece.nom} » a encore ${cartes} carte${cartes > 1 ? 's' : ''} de monstre : supprimez-les d’abord.`);
      vider(ctx, DETAILS_D_UNE_ESPECE, { espece_id: espece.id });
      w.supprimer('monstre_espece', { id: espece.id });
      return { resume: `Espèce supprimée : ${espece.nom}` };
    },
  };

  const MONSTRE = {
    colonnes(ctx, ligne, valeurs, avant) {
      const sortie = {};
      // R421 : une valeur ne s'écrit que si sa rubrique est rendue depuis les valeurs ; santé, chakra et barrière se tiennent ensemble (CHECK du schéma)
      for (const [rubrique, { colonnes }] of Object.entries(RUBRIQUES_DEPUIS_LES_VALEURS)) {
        if (colonnes.some((c) => c in valeurs)) exigerLesValeurs(ctx, avant.id, rubrique, avant);
      }
      // une autre catégorie : l'écriture du doc (« Mini boss ») ne la dit plus, le libellé la remplace
      if ('categorie' in valeurs && valeurs.categorie !== avant.categorie) sortie.categorie_ecriture = null; // R366 (0192) : la référence (CATEGORIES) remplace l'écriture d'origine
      return { ...sortie, ...suiviDuPortrait(ligne, valeurs) };
    },
    /** R421 : une valeur écrite (santé, chakra, barrière, vitesses) refait le texte de sa rubrique. */
    deriver(ctx, avant, apres) {
      for (const [rubrique, { colonnes }] of Object.entries(RUBRIQUES_DEPUIS_LES_VALEURS)) {
        if (colonnes.some((c) => avant[c] !== apres[c])) refaireLeTexte(ctx, apres.id, rubrique, apres);
      }
    },
    /**
     * Une carte dans une espèce : id « <espèce>#carte:<nom> » tiré une fois (suffixe -2… si l'id est pris ou a déjà servi), puis figé ; rangée après
     * les cartes de l'espèce ; ses rubriques sont celles de la plupart des cartes du doc, vides (GABARIT_DE_CARTE), avec leur titre habituel.
     */
    creer(ctx, valeurs) {
      const { db, w } = ctx;
      const espece = lireLigne(db, 'monstre_espece', { id: valeurs.espece_id });
      if (!espece) throw new ErreurEdition(404, `Espèce introuvable : ${valeurs.espece_id}`);
      const cle = normalize(valeurs.nom);
      if (!cle) throw refus(`« ${valeurs.nom} » : le nom doit contenir au moins une lettre ou un chiffre.`);
      if (db.prepare('SELECT 1 FROM monstre WHERE espece_id = ? AND nom_cle = ?').get(espece.id, cle)) {
        throw new ErreurEdition(409, `L’espèce « ${espece.nom} » a déjà un monstre « ${valeurs.nom} ».`);
      }
      let id = `${espece.id}#carte:${cle}`;
      for (let n = 2; lireLigne(db, 'monstre', { id }) || idDejaEmploye(db, ['monstre'], id); n += 1) id = `${espece.id}#carte:${cle}-${n}`;
      const rang = (db.prepare('SELECT max(rang) AS m FROM monstre WHERE espece_id = ?').get(espece.id).m ?? 0) + 1;
      const source_ref = provenance(ctx.instant);
      // la première carte d'une espèce prend le portrait de sa tuile (l'espèce n'a plus de ligne à elle)
      const tuile = rang === 1 && espece.portrait !== null;
      w.inserer('monstre', {
        id, espece_id: espece.id, rang, nom: valeurs.nom, nom_cle: cle,
        categorie_ecriture: null, categorie: valeurs.categorie, ...Object.fromEntries(VALEURS_TYPEES.map((c) => [c, null])),
        origine: ORIGINE, source_ref, ...(tuile ? portraitDe(espece) : {}),
      });
      if (tuile) w.modifier('monstre_espece', { id: espece.id }, SANS_PORTRAIT);
      GABARIT_DE_CARTE.forEach((rubrique, k) => {
        w.inserer('monstre_rubrique', { monstre_id: id, rang: k + 1, rubrique, titre: rubrique === 'attributs' ? null : RUBRIQUES[rubrique], texte: '', origine: ORIGINE, source_ref });
      });
      return { id, resume: `Monstre créé : ${valeurs.nom} (${espece.nom})` };
    },
    /** Une carte et tout ce qui en vient (rubriques, valeurs typées) ; son espèce reste, avec une ligne à elle si c'était sa dernière carte. */
    supprimer(ctx, cle) {
      const { db, w } = ctx;
      const monstre = typeof cle.id === 'string' ? lireLigne(db, 'monstre', { id: cle.id }) : null;
      if (!monstre) throw new ErreurEdition(404, `Monstre introuvable : ${cle.id}`);
      vider(ctx, DETAILS_D_UNE_CARTE, { monstre_id: monstre.id });
      w.supprimer('monstre', { id: monstre.id });
      // sa dernière carte supprimée, l'espèce reprend une ligne à elle, et le portrait de la carte si elle n'en a pas
      const espece = lireLigne(db, 'monstre_espece', { id: monstre.espece_id });
      if (monstre.portrait !== null && espece?.portrait === null && !db.prepare('SELECT 1 FROM monstre WHERE espece_id = ?').get(espece.id)) {
        w.modifier('monstre_espece', { id: espece.id }, portraitDe(monstre));
      }
      return { resume: `Monstre supprimé : ${monstre.nom}` };
    },
  };

  /** Une des six caractéristiques d'une carte (R421) : seule `valeur` s'écrit, et le texte de la rubrique en est refait. La ligne n'existe que si la carte les écrit toutes. */
  const MONSTRE_CARACTERISTIQUE = {
    colonnes(ctx, _ligne, _valeurs, avant) {
      exigerLesValeurs(ctx, avant.monstre_id, 'caracteristiques', { caracteristiques: caracteristiquesEnPlace(ctx.db, avant.monstre_id) });
      return {};
    },
    deriver(ctx, avant) {
      refaireLeTexte(ctx, avant.monstre_id, 'caracteristiques', { caracteristiques: caracteristiquesEnPlace(ctx.db, avant.monstre_id) });
    },
  };

  const MONSTRE_RUBRIQUE = {
    colonnes(_ctx, ligne, valeurs, avant) {
      // la rubrique « Capacité(s) » n'est qu'un repère : ses capacités se modifient tuile par tuile (décision R66)
      if (avant.rubrique === 'capacites' && 'texte' in valeurs && ligne.texte !== '') {
        throw refus('La rubrique « Capacité(s) » n’a pas de texte : ses capacités se modifient une à une (capacités communes, décision R66).');
      }
      return {};
    },
    deriver(ctx, avant, apres) {
      if (avant.texte !== apres.texte) suivreLaCarte(ctx, apres.monstre_id);
    },
  };

  /** Les valeurs propres d'un placement (monstre_capacite_valeur), dans l'ordre de leurs emplacements. */
  const communeDe = (db, id) => {
    const c = typeof id === 'string' && id ? lireLigne(db, 'monstre_capacite_commune', { id }) : null;
    if (!c) throw new ErreurEdition(404, `Capacité de monstre introuvable : ${id}`);
    return c;
  };
  /** La capacité d'une carte (clé `{ id }`, migration 0154 : `<monstre_id>#capacite:<rang>`), ou une erreur 404. */
  const placementDe = (db, cle) => {
    const p = typeof cle?.id === 'string' && cle.id ? lireLigne(db, 'monstre_capacite', { id: cle.id }) : null;
    if (!p) throw new ErreurEdition(404, `Capacité de la carte introuvable : ${JSON.stringify(cle)}`);
    return p;
  };
  /** Les cartes qui ont une capacité commune (leurs noms), pour un refus. */
  const cartesDe = (db, id) => db.prepare('SELECT m.nom FROM monstre m WHERE m.id IN (SELECT monstre_id FROM monstre_capacite WHERE capacite_commune_id = ?) ORDER BY m.nom, m.id').all(id).map((r) => r.nom);
  /** Le préfixe d'une capacité -> son échelle (décision R56) ; « [EP12] » : refus. */
  const echelleDe = (prefixe) => {
    const n = echelleDuPrefixe(prefixe);
    if (n !== null && (n < 1 || n > 10)) throw refus(`Préfixe « ${prefixe} » : les échelles de puissance vont de 1 à 10.`);
    return n;
  };
  /** Un rang libre à la fin des capacités d'une carte : jamais un rang déjà employé (l'historique et le journal comptent, comme les identifiants). */
  function rangSuivant(db, monstreId) {
    const enPlace = db.prepare('SELECT max(rang) AS m FROM monstre_capacite WHERE monstre_id = ?').get(monstreId).m ?? 0;
    // le rang d'une ligne citée au journal et à l'historique : sa clé d'avant la 0154 { monstre_id, rang, … }, ou d'aujourd'hui { id } / { capacite_id, numero }
    const prefixe = idDeSousLigneDeMonstre(monstreId, 'capacite', '');
    const rangDe = (texte) => {
      const cle = JSON.parse(texte);
      if (cle.monstre_id === monstreId) return Number.isInteger(cle.rang) ? cle.rang : 0;
      const id = cle.id ?? cle.capacite_id;
      return typeof id === 'string' && id.startsWith(prefixe) ? Number(id.slice(prefixe.length)) || 0 : 0;
    };
    const employes = ['historique_modification', 'modification']
      .filter((t) => db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t))
      .map((t) => Math.max(0, ...db.prepare(`SELECT cle FROM "${t}" WHERE table_nom IN ('monstre_capacite', 'monstre_capacite_valeur') AND instr(cle, ?) > 0`).all(monstreId).map((l) => rangDe(l.cle))));
    return Math.max(enPlace, ...employes) + 1;
  }

  const MONSTRE_CAPACITE_COMMUNE = {
    colonnes(_ctx, ligne, valeurs) {
      if ('nom' in valeurs && !cleDeCapacite(ligne.nom)) throw refus(`« ${ligne.nom} » : le nom doit contenir au moins une lettre ou un chiffre.`);
      if ('description' in valeurs) {
        const r = refusDeDescription(ligne.description);
        if (r) throw refus(`Capacité « ${ligne.nom} » : ${r}`);
      }
      return {};
    },
    /**
     * Une description changée : les valeurs propres des cartes suivent leurs emplacements (lib/monstre-champs.mjs#suiteDesEmplacements : un emplacement
     * retiré, ou qu'on ne reconnaît plus, emporte les siennes ; un emplacement qui change de numéro les garde) ; une valeur devenue la valeur commune ne
     * s'écrit plus.
     */
    deriver(ctx, avant, apres) {
      if (avant.description === apres.description) return;
      const communes = emplacements(apres.description);
      const suite = suiteDesEmplacements(avant.description, apres.description);
      const propres = ctx.db.prepare(`SELECT v.* FROM monstre_capacite_valeur v
        JOIN monstre_capacite c ON c.id = v.capacite_id WHERE c.capacite_commune_id = ? ORDER BY c.monstre_id, c.rang, v.numero`).all(apres.id);
      const reecrire = [];
      for (const v of propres) {
        const numero = suite.get(v.numero);
        if (numero === v.numero && v.valeur !== communes[numero - 1]) continue;
        ctx.w.supprimer('monstre_capacite_valeur', { capacite_id: v.capacite_id, numero: v.numero });
        if (numero !== undefined && v.valeur !== communes[numero - 1]) reecrire.push({ ...v, numero });
      }
      // après les retraits : un emplacement qui change de numéro peut prendre celui d'un autre
      for (const v of reecrire) ctx.w.inserer('monstre_capacite_valeur', { ...v });
    },
    /** Une capacité commune : id tiré du nom une fois (suffixe -2… si l'id est pris ou a déjà servi), puis figé ; même nom et même description : refus. */
    creer(ctx, valeurs) {
      const { db, w } = ctx;
      const cle = cleDeCapacite(valeurs.nom);
      if (!cle) throw refus(`« ${valeurs.nom} » : le nom doit contenir au moins une lettre ou un chiffre.`);
      const r = refusDeDescription(valeurs.description);
      if (r) throw refus(`Capacité « ${valeurs.nom} » : ${r}`);
      const meme = db.prepare('SELECT id FROM monstre_capacite_commune WHERE nom_cle = ? AND description = ?').get(normalize(valeurs.nom), valeurs.description);
      if (meme) throw new ErreurEdition(409, `La capacité « ${valeurs.nom} » existe déjà avec cette description (${meme.id}).`);
      let id = cle;
      for (let n = 2; lireLigne(db, 'monstre_capacite_commune', { id }) || idDejaEmploye(db, ['monstre_capacite_commune'], id); n += 1) id = `${cle}-${n}`;
      w.inserer('monstre_capacite_commune', {
        id, nom: valeurs.nom, nom_cle: normalize(valeurs.nom), description: valeurs.description, liste_de_sorts: 0, origine: ORIGINE, source_ref: provenance(ctx.instant),
      });
      return { id, resume: `Capacité de monstre créée : ${valeurs.nom}` };
    },
    /** Seulement quand plus aucune carte ne l'a (le refus nomme les cartes) ; jamais « Lanceur de sorts », la seule à liste de sorts (R66). */
    supprimer(ctx, cle) {
      const { db, w } = ctx;
      const c = communeDe(db, cle?.id);
      if (c.liste_de_sorts) throw new ErreurEdition(409, `« ${c.nom} » est la capacité à liste de sorts (décision R66) : elle ne se supprime pas.`);
      const cartes = cartesDe(db, c.id);
      if (cartes.length) {
        const liste = `${cartes.slice(0, 5).join(', ')}${cartes.length > 5 ? ` et ${cartes.length - 5} autre${cartes.length > 6 ? 's' : ''}` : ''}`;
        throw new ErreurEdition(409, `La capacité « ${c.nom} » est encore sur ${cartes.length} carte${cartes.length > 1 ? 's' : ''} (${liste}) : retirez-la d’abord.`);
      }
      w.supprimer('monstre_capacite_commune', { id: c.id });
      return { resume: `Capacité de monstre supprimée : ${c.nom}` };
    },
  };

  const MONSTRE_CAPACITE = {
    colonnes(ctx, ligne, valeurs) {
      const sortie = {};
      if ('prefixe' in valeurs) sortie.ep_min = echelleDe(ligne.prefixe);
      const commune = communeDe(ctx.db, ligne.capacite_commune_id);
      if (!commune.liste_de_sorts && ligne.sorts !== null && ligne.sorts !== undefined) {
        if ('sorts' in valeurs) throw refus(`« ${commune.nom} » n’a pas de liste de sorts par carte (seulement « Lanceur de sorts », décision R66).`);
        sortie.sorts = null; // une autre capacité, sans liste : la liste de l'ancienne part
      }
      return sortie;
    },
    /** Une autre capacité sur la même place : les valeurs propres de l'ancienne partent (ses emplacements ne sont pas ceux de la nouvelle). */
    deriver(ctx, avant, apres) {
      if (avant.capacite_commune_id === apres.capacite_commune_id) return;
      synchroniser(ctx, 'monstre_capacite_valeur', { capacite_id: apres.id }, []);
    },
    /** Une capacité à la fin des capacités d'une carte : une capacité commune existante, ou créée plus haut dans le lot (« @i »). */
    creer(ctx, valeurs) {
      const { db, w } = ctx;
      const monstre = lireLigne(db, 'monstre', { id: valeurs.monstre_id });
      if (!monstre) throw new ErreurEdition(404, `Monstre introuvable : ${valeurs.monstre_id}`);
      const commune = communeDe(db, reference(ctx, valeurs.capacite_commune_id, 'monstre_capacite_commune'));
      if (valeurs.sorts && !commune.liste_de_sorts) throw refus(`« ${commune.nom} » n’a pas de liste de sorts par carte (seulement « Lanceur de sorts », décision R66).`);
      const rang = rangSuivant(db, monstre.id);
      const prefixe = valeurs.prefixe ?? null;
      const id = idDeSousLigneDeMonstre(monstre.id, 'capacite', rang);
      w.inserer('monstre_capacite', {
        id, monstre_id: monstre.id, rang, prefixe, ep_min: echelleDe(prefixe), capacite_commune_id: commune.id, sorts: valeurs.sorts ?? null,
        origine: ORIGINE, source_ref: sourceDuSite(ctx, RUBRIQUES.capacites),
      });
      return { id: JSON.stringify({ id }), resume: `Capacité ajoutée à ${monstre.nom} : ${commune.nom}` };
    },
    /** Une capacité retirée d'une carte, avec ses valeurs propres ; son rang reste libre (pas de renumérotation : les autres tuiles gardent leur clé). */
    supprimer(ctx, cle) {
      const { db, w } = ctx;
      const p = placementDe(db, cle);
      const commune = lireLigne(db, 'monstre_capacite_commune', { id: p.capacite_commune_id });
      const monstre = lireLigne(db, 'monstre', { id: p.monstre_id });
      synchroniser(ctx, 'monstre_capacite_valeur', { capacite_id: p.id }, []);
      w.supprimer('monstre_capacite', { id: p.id });
      return { resume: `Capacité retirée de ${monstre?.nom ?? p.monstre_id} : ${commune?.nom ?? p.capacite_commune_id}` };
    },
  };

  const MONSTRE_CAPACITE_VALEUR = {
    colonnes(ctx, ligne) {
      const p = placementDe(ctx.db, { id: ligne.capacite_id });
      const communes = emplacements(communeDe(ctx.db, p.capacite_commune_id).description);
      if (ligne.numero > communes.length) throw refus(`Emplacement ${ligne.numero} : absent de la description.`);
      // la valeur commune ne s'écrit pas pour une carte : sans ligne, la carte la suit (et suit ses changements) — opération valeurs_de_capacite
      if (ligne.valeur === communes[ligne.numero - 1]) throw refus(`Emplacement ${ligne.numero} : ${ligne.valeur} est la valeur commune ; la carte la suit sans valeur propre (revenez à la valeur commune).`);
      return {};
    },
  };

  return {
    monstre_espece: MONSTRE_ESPECE, monstre: MONSTRE, monstre_rubrique: MONSTRE_RUBRIQUE, monstre_caracteristique: MONSTRE_CARACTERISTIQUE, monstre_capacite_commune: MONSTRE_CAPACITE_COMMUNE,
    monstre_capacite: MONSTRE_CAPACITE, monstre_capacite_valeur: MONSTRE_CAPACITE_VALEUR,
  };
}

/**
 * Les valeurs d'une capacité pour une carte, réglées au curseur (décision R69) : { op: 'valeurs_de_capacite', capacite_id, valeurs: { numéro: valeur
 * ou null } } (`capacite_id` : l'identifiant de la capacité de la carte, `<monstre_id>#capacite:<rang>`, migration 0154 ; `monstre_id` et `rang` y mènent encore, comme avant). Seule une valeur qui n'est pas la valeur commune de l'emplacement s'écrit (monstre_capacite_valeur) ; la valeur commune, ou null, l'efface.
 * @param {{ refus: Function, ErreurEdition: Function, provenance: Function }} outils
 */
export function operationsDuBestiaire({ refus, ErreurEdition, provenance }) {
  function valeursDeCapacite(ctx, op) {
    const { db, w } = ctx;
    const capaciteId = typeof op?.capacite_id === 'string' ? op.capacite_id
      : typeof op?.monstre_id === 'string' && Number.isInteger(op?.rang) ? idDeSousLigneDeMonstre(op.monstre_id, 'capacite', op.rang) : null;
    const p = capaciteId ? lireLigne(db, 'monstre_capacite', { id: capaciteId }) : null;
    if (!p) throw new ErreurEdition(404, `Capacité de la carte introuvable : ${JSON.stringify(capaciteId ?? { monstre_id: op?.monstre_id, rang: op?.rang })}`);
    if (!op.valeurs || typeof op.valeurs !== 'object' || Array.isArray(op.valeurs)) throw refus('Valeurs d’une capacité : { numéro: valeur } attendu.');
    const commune = lireLigne(db, 'monstre_capacite_commune', { id: p.capacite_commune_id });
    const monstre = lireLigne(db, 'monstre', { id: p.monstre_id });
    const communes = emplacements(commune.description);
    const dites = [];
    for (const [cle, brute] of Object.entries(op.valeurs)) {
      const numero = Number(cle);
      if (!Number.isInteger(numero) || numero < 1 || numero > communes.length) throw refus(`« ${commune.nom} » : pas d’emplacement ${cle} (la description en a ${communes.length}).`);
      const valeur = brute === null || brute === '' ? null : Number(brute);
      if (valeur !== null && (!Number.isSafeInteger(valeur) || valeur < 0)) throw refus(`« ${commune.nom} » : la valeur ${cle} doit être un entier positif ou nul.`);
      const k = { capacite_id: p.id, numero };
      const enPlace = lireLigne(db, 'monstre_capacite_valeur', k);
      const propre = valeur !== null && valeur !== communes[numero - 1];
      if (!propre) {
        if (enPlace) w.supprimer('monstre_capacite_valeur', k);
      } else if (!enPlace) w.inserer('monstre_capacite_valeur', { ...k, valeur, origine: 'monstres', source_ref: `${provenance(ctx.instant)} › ${RUBRIQUES.capacites}` });
      else if (enPlace.valeur !== valeur) w.modifier('monstre_capacite_valeur', k, { valeur });
      dites.push(`${numero} : ${valeur ?? communes[numero - 1]}${propre ? '' : ' (valeur commune)'}`);
    }
    return `Valeurs de « ${commune.nom} » (${monstre?.nom ?? p.monstre_id}) : ${dites.join(', ') || 'aucune'}`;
  }
  return { valeurs_de_capacite: valeursDeCapacite };
}

/**
 * Les modifications des capacités notées avant la migration 0044 (journal du site de dev encore en attente quand la livraison arrive, lot figé, journal
 * exporté) : une capacité y était une ligne de monstre_capacite avec son nom et son texte, tirée du texte de la rubrique « Capacité(s) », que 0044 vide
 * (décision R66). Elles n'ont pas d'équivalent sûr : laquelle des capacités communes (R66, R68), et à quel rang (0044 a détaché « Tome de la corruption
 * niv.1. » et décalé la capacité qui le suivait) ? Les rejouer telles quelles écrirait aussi dans l'historique des lignes que les règles n'ont plus.
 * Rend l'adaptateur de edition-journal.mjs#rejouer (serveur/edition.mjs#rejouerLeJournal) : une telle modification (capacité notée avec `nom` ou `texte`,
 * texte non vide de la rubrique « Capacité(s) ») met son lot en conflit avec un message qui dit quoi refaire, au lieu d'un conflit qui ne s'explique pas
 * (« la ligne a changé dans les règles »). Les autres modifications des monstres (une autre rubrique, une carte créée) passent.
 */
export function ancienneEcritureDesCapacites(db) {
  const SANS_EQUIVALENT = 'noté avant la migration 0044 : les capacités d’une carte ne sont plus le texte de sa rubrique « Capacité(s) » mais des '
    + 'capacités communes (décision R66) ; à refaire sur le site de dev (une carte : la supprimer de nouveau ; une capacité : dans son panneau)';
  const capacitesDuJournal = new Set(); // rubriques « Capacité(s) » créées par le journal : « monstre_id\u0000rang »
  const ancienne = (v) => Boolean(v && ('nom' in v || 'texte' in v));
  return (m) => {
    if (m.table_nom !== 'monstre_rubrique' && m.table_nom !== 'monstre_capacite') return m;
    const avant = jsonOuNull(m.avant);
    const apres = jsonOuNull(m.apres);
    if (m.table_nom === 'monstre_capacite') return ancienne(avant) || ancienne(apres) ? { ...m, conflit: SANS_EQUIVALENT } : m;
    const cle = JSON.parse(m.cle);
    const k = `${cle.monstre_id}\u0000${cle.rang}`;
    // une carte créée par le journal : sa rubrique « Capacité(s) » est insérée vide, puis modifiée sans redire `rubrique`
    if (m.operation === 'inserer' && apres?.rubrique === 'capacites') capacitesDuJournal.add(k);
    if (!(avant?.texte || apres?.texte)) return m;
    const rubrique = apres?.rubrique ?? avant?.rubrique ?? lireLigne(db, 'monstre_rubrique', cle)?.rubrique ?? (capacitesDuJournal.has(k) ? 'capacites' : null);
    return rubrique === 'capacites' ? { ...m, conflit: SANS_EQUIVALENT } : m;
  };
}

/**
 * Les modifications des résistances notées avant la migration 0075 (décision R155, étendue au bestiaire le 2026-10-22 : « Pareil remplace double
 * résistance par Grande résistance ») : 0075 a rangé les 10 rubriques « Double(s) Résistance(s) » en `grande_resistance`, avec leurs cibles typées
 * (monstre_defense.sens, qui est la rubrique qui les liste), et passé les titres des grandes résistances et vulnérabilités en ÷3 / x3, le x8 des golems
 * de verre en x4. Rend l'adaptateur de edition-journal.mjs#rejouer (serveur/edition.mjs#rejouerLeJournal), sur le modèle d'ancienneEcritureDesCapacites :
 *   - le sens 'double_resistance' a un équivalent sûr, celui de 0075 : dans une modification de monstre_defense (clé, `avant`, `apres`) et dans la
 *     colonne `rubrique` d'une modification de monstre_rubrique, il devient 'grande_resistance' (la cible rejouée suit sa rubrique) ;
 *   - un titre écrit comme avant 0075 (TITRES_D_AVANT_0075) n'est pas réécrit d'office : l'éditeur n'ouvre que le texte d'une rubrique
 *     (lib/edition-modele.mjs), donc seule la suppression d'une carte (ses rubriques notées en entier) a pu le noter, et aucun journal d'après 0075 ne
 *     l'écrit plus ; le lot passe en conflit avec un message qui dit quoi refaire. Le texte des golems de verre (x8) n'est pas repris : une modification
 *     notée avant 0075 y est déjà en conflit (« les règles ont changé texte autrement »), et un texte d'après 0075 peut de nouveau écrire « x8 ».
 */
export const TITRES_D_AVANT_0075 = new Set([
  'Grande(s) Résistance(s) Dégâts ÷4', 'Grande(s) résistance(s) Dégâts ÷4', 'Grande(s) Vulnérabilité(s) Dégâts x4', 'Grande(s) faiblesse(s) Dégâts x4',
  'Grande(s )Vulnérabilité(s) Dégâts x4', 'Grande(s) vulnérabilité(s) Dégâts x4', 'Double(s) Résistance(s) Dégâts ÷4', 'Double(s) Résistance(s) Dégâts/Effets ÷4',
]);
export function ancienneEcritureDesResistances() {
  const AVANT_0075 = 'noté avant la migration 0075 (décision R155) : le titre de la rubrique écrit encore l’ancien multiplicateur (÷4, x4 : aujourd’hui '
    + '÷3, x3) ou la « Double résistance », devenue la Grande résistance ; à refaire sur le site de dev (la carte : la supprimer de nouveau)';
  const ANCIEN = 'double_resistance';
  const NOUVEAU = 'grande_resistance';
  const traduire = (v, colonne) => (v && v[colonne] === ANCIEN ? { ...v, [colonne]: NOUVEAU } : v);
  const ecrit = (v) => (v === null ? null : JSON.stringify(v));
  const ecritAvant0075 = (v) => typeof v?.titre === 'string' && TITRES_D_AVANT_0075.has(v.titre);
  return (m) => {
    if (m.conflit || (m.table_nom !== 'monstre_defense' && m.table_nom !== 'monstre_rubrique')) return m;
    const avant = jsonOuNull(m.avant);
    const apres = jsonOuNull(m.apres);
    if (m.table_nom === 'monstre_rubrique' && (ecritAvant0075(avant) || ecritAvant0075(apres))) return { ...m, conflit: AVANT_0075 };
    const colonne = m.table_nom === 'monstre_defense' ? 'sens' : 'rubrique';
    const cle = JSON.parse(m.cle);
    if (cle[colonne] !== ANCIEN && avant?.[colonne] !== ANCIEN && apres?.[colonne] !== ANCIEN) return m;
    // la clé garde l'ordre de ses colonnes : les autres modifications de la même ligne, traduites de même, restent rangées avec elle
    return { ...m, cle: JSON.stringify(traduire(cle, colonne)), avant: ecrit(traduire(avant, colonne)), apres: ecrit(traduire(apres, colonne)) };
  };
}

/**
 * Les modifications de `monstre_defense` notées avant la migration 0173 (décision R406) : la migration a rangé cinq écritures de `cible_cle` sur l'identifiant de leur
 * destination (une clé recalculée de la cible : lib/monstre-champs.mjs#cleDeCible). Adaptateur de edition-journal.mjs#rejouer, sur le modèle d'ancienneEcritureDesResistances :
 * dans `avant` et `apres` d'une modification de monstre_defense, l'ancienne clé devient celle d'aujourd'hui (la clé de la ligne, monstre_id, sens, rang, ne change pas).
 * Une nouvelle écriture ne reprend jamais une ancienne clé : l'adaptateur est sans effet sur un lot d'après la 0173. « gele » reste à l'adaptateur du Gel (R205).
 */
export const CLES_DE_CIBLE_D_AVANT_0173 = Object.freeze({
  petrification: 'petrifie', enragee: 'enrage', 'paralysie-paralysie': 'paralysie', 'temps-espace': 'espace-temps', son: 'sonore',
});
export function ancienneCleDeCibleDeDefense() {
  const traduire = (v) => (v && typeof v === 'object' && Object.hasOwn(CLES_DE_CIBLE_D_AVANT_0173, v.cible_cle) ? { ...v, cible_cle: CLES_DE_CIBLE_D_AVANT_0173[v.cible_cle] } : v);
  const ecrit = (v) => (v === null ? null : JSON.stringify(v));
  return (m) => {
    if (m.conflit || m.table_nom !== 'monstre_defense') return m;
    const avant = jsonOuNull(m.avant);
    const apres = jsonOuNull(m.apres);
    const [a, p] = [traduire(avant), traduire(apres)];
    return a === avant && p === apres ? m : { ...m, avant: ecrit(a), apres: ecrit(p) };
  };
}

/**
 * Les capacités de monstre communes, pour le choix « Capacité » (liste `capacitesDeMonstre` de GET /api/edition/listes/) : par nom ; deux capacités du
 * même nom (« Les textes doivent rester différents », R68) se distinguent par le début de leur description. `description`, `listeDeSorts`, `cartes` :
 * ce que le mode modification montre de chacune.
 */
export function capacitesDeMonstre(db) {
  const lignes = db.prepare(`SELECT c.id, c.nom, c.nom_cle, c.description, c.liste_de_sorts, (SELECT count(DISTINCT p.monstre_id) FROM monstre_capacite p WHERE p.capacite_commune_id = c.id) AS cartes
    FROM monstre_capacite_commune c ORDER BY c.nom_cle, c.id`).all();
  const homonymes = new Map();
  for (const l of lignes) homonymes.set(l.nom_cle, (homonymes.get(l.nom_cle) ?? 0) + 1);
  const debut = (t) => {
    const s = String(t).replace(/\s+/g, ' ').trim();
    return s.length > 60 ? `${s.slice(0, 59)}…` : s;
  };
  return lignes.map((l) => ({
    valeur: l.id,
    libelle: homonymes.get(l.nom_cle) > 1 ? `${l.nom} — ${debut(l.description)}` : l.nom,
    description: l.description,
    listeDeSorts: l.liste_de_sorts === 1,
    cartes: l.cartes,
  }));
}

/** Les groupes d'espèces (décision R64), pour le formulaire « Nouvelle espèce » (liste `groupesDeMonstres` de GET /api/edition/listes/). */
export const groupesDeMonstres = (db) => db.prepare('SELECT id AS valeur, nom AS libelle FROM monstre_groupe ORDER BY nom').all().map((g) => ({ valeur: g.valeur, libelle: g.libelle }));

/** Les espèces, pour le formulaire « Nouveau monstre » (liste `especesDeMonstres` de GET /api/edition/listes/), dans l'ordre du doc. */
export const especesDeMonstres = (db) =>
  db.prepare('SELECT id AS valeur, nom AS libelle FROM monstre_espece ORDER BY ordre').all().map((e) => ({ valeur: e.valeur, libelle: e.libelle }));

/**
 * L'ordre des fiches du tableau des monstres (`ordre` : leurs identifiants, une par espèce, une par groupe ; demande du propriétaire du 2026-12-19) et, pour
 * celles que la page n'a pas ou dont les cartes ont changé (`connues` : [{ id, empreinte }] des fiches de la page ; lib/bestiaire-fiches.mjs#empreinteDeFiche),
 * la ligne et la fiche en HTML (lib/bestiaire-rendu.mjs ; `logo` : l'adresse du logo, à la place des portraits), les identifiants de ses lignes (`ids` :
 * cartes et espèces sans carte) et leurs ancres (`ancres`, #monstre-…) et ce que disent leurs portraits (`portraits` : { id de ligne: { empreinte, x, y, zoom } }, celles qui en ont un), que la
 * page charge à l'ouverture de la fiche. Avec `capacites` (identifiants de cartes) : seulement le bloc des capacités de ces cartes ({ capacites: { id: html } }),
 * tel que la page construite l'écrit.
 */
export function lignesDuBestiaire(db, { connues, logo, capacites }) {
  const { lignes, fiches, echelles, glossaire, elements, magiesDesCibles, liens } = chargerMonstres(db);
  // le bloc des capacités de ces cartes (après une modification de leurs capacités, ou d'une capacité commune qu'elles ont : décision R66)
  if (capacites) {
    const voulues = new Set(capacites);
    return { capacites: Object.fromEntries(lignes.filter((l) => l.carte && voulues.has(l.id)).map((l) => [l.id, htmlDesCapacitesDeLaCarte(l)])) };
  }
  const deja = new Map(connues.map((f) => [f.id, f.empreinte]));
  const vu = (p) => ({ empreinte: empreinte(p.donnees), ...cadrageDe(p) });
  return {
    ordre: fiches.map((f) => f.id),
    fiches: fiches.flatMap((f, i) => {
      const marque = empreinteDeFiche(f);
      if (deja.get(f.id) === marque) return [];
      const membres = f.sousFiches.flatMap((s) => [...s.variantes, ...(s.seule ? [s.seule] : [])]);
      return [{
        id: f.id,
        ancre: f.ancre,
        empreinte: marque,
        ids: membres.map((l) => l.id),
        ancres: membres.map((l) => l.ancre),
        ligne: htmlDeLigneFiche(f, i),
        carte: htmlDeFiche(f, { logo, echelles, glossaire, elements, magiesDesCibles, liens }),
        portraits: Object.fromEntries(membres.filter((l) => l.portrait).map((l) => [l.id, vu(l.portrait)])),
      }];
    }),
  };
}
