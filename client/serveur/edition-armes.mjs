// Édition de la page « Armes » depuis le site de dev (demande du propriétaire, 2026-10-13 : « tout peut être éditable à l'instar des autres pages qui
// peuvent l'être ») : les domaines des tables arme, materiau_arme et amelioration_equipement pour serveur/edition.mjs (DOMAINES) ; le nom d'un matériau
// (table ressource) est du domaine des composants (serveur/edition-composants.mjs), qui fait suivre cette page par suivreLeMateriauRenomme. Ce que la base tire des
// cellules (colonnes typées de l'arme, types de dégâts, minimums de caractéristique, bonus et crans d'un matériau, coût et effet d'une amélioration, ligne
// TOTAL) est recalculé par les découpages de l'importeur (lib/arme-champs.mjs, rejoués sur toute la base par test/arme-champs.test.mjs), jamais saisi ; le
// corps de la page suit (lib/corps-armes.mjs), remarque de l'arme comprise. Une arme se crée et se supprime (décision R52) ; une famille d'armes se
// renomme, change de dé ou d'en-tête de coût et se crée (décision R159), sans suppression ; matériaux et améliorations ni l'un ni l'autre : la fiche de
// personnage les cite. Les armes élémentaires (décision R401, migration 0165 : 42 armes, chacune issue d'UNE arme de base) sont en lecture seule ici,
// comme les matériaux (choix du leader-technique : leur source est la page « Pièces élémentaires ») : arme_elementaire n'est pas dans TABLES
// (lib/edition-modele.mjs) ; l'arme de base d'une arme élémentaire ne se supprime pas (409). Une amélioration d'arme est la ligne du tableau fondu (coût matériel et coût élémentaire) : seuls son coût matériel
// et son effet se modifient ; son coût élémentaire (cout_elementaire_brut, cout_gemmes…) n'est ni saisi ni recalculé.
// Les outils communs du service (refus, synchroniser…) sont donnés par serveur/edition.mjs (domainesDesArmes), sans import en retour.
import {
  analyserCoutDAmelioration, analyserEffetDAmelioration, analyserEffetDArme, analyserEffetDeMateriau, colonnesDeLArme, refusDesCransPropres,
} from '../src/lib/arme-champs.mjs';
import { texteDesDesSelonLaForce } from '../src/lib/armes-de-famille.mjs';
import { CASES_D_AMELIORATION_DE_BOUCLIER } from '../src/lib/armure-champs.mjs';
import {
  corpsAvecMateriauRenomme, corpsDesArmesApres, corpsDesArmesEntier, ErreurCorpsArmes, libelleDeFamille, PAGE_DES_ARMES, PAGES_DES_MATERIAUX,
} from '../src/lib/corps-armes.mjs';
import { DE_DE_FAMILLE } from '../src/lib/edition-modele.mjs';
import { desSelonLaForce, FAMILLES_DES_SAUF, singulier } from '../src/lib/maitrise-arme.mjs';
import { normalize } from '../src/lib/text.mjs';
import { corpsOuRefus } from './edition-corps.mjs';
import { lireLigne } from './edition-journal.mjs';
import { famillesDuLecteur, sourcesChangeesParLesFamilles, sourcesRefaitesPourLesFamilles } from './edition-maitrises.mjs';
import { retirerDesFiches } from './fiches-retraits.mjs';

/**
 * Le contexte des rendus du corps de la page (lib/corps-armes.mjs#corpsDesArmesApres), lu dans la base.
 * @param {import('node:sqlite').DatabaseSync} db
 */
export const contexteDuCorpsDesArmes = (db) => ({
  familles: db.prepare('SELECT id, nom, libelle_brut FROM arme_famille ORDER BY ordre').all(),
  armes: () => db.prepare('SELECT * FROM arme').all(),
  nomDuMateriau: (id) => db.prepare('SELECT nom FROM ressource WHERE id = ?').get(id)?.nom ?? id,
  prixDuMateriau: (id) => db.prepare('SELECT prix_brut FROM ressource WHERE id = ?').get(id)?.prix_brut ?? null,
  ameliorations: () => db.prepare("SELECT * FROM amelioration_equipement WHERE cible = 'arme' ORDER BY niveau").all(),
});

/**
 * L'état des tables que le corps ENTIER de la page des armes écrit (lib/corps-armes.mjs#corpsDesArmesEntier), lu dans la base : « Tout recalculer »
 * (serveur/edition-lots.mjs) refait ainsi le corps quand une ligne n'y est plus écrite comme le code la rend.
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function etatDuCorpsDesArmes(db) {
  return {
    familles: db.prepare('SELECT id, nom, libelle_brut, cout_libelle FROM arme_famille ORDER BY ordre').all(),
    armes: db.prepare('SELECT * FROM arme').all(),
    materiaux: db.prepare('SELECT r.nom, r.prix_brut, m.effet_brut FROM materiau_arme m JOIN ressource r ON r.id = m.ressource_id ORDER BY m.ordre').all(),
    ameliorations: db.prepare("SELECT * FROM amelioration_equipement WHERE cible = 'arme' ORDER BY niveau").all(),
  };
}

/** Le corps entier de la page des armes refait depuis les tables (ErreurCorpsArmes si le corps n'a plus la forme de l'importeur). */
export const corpsEntierDesArmes = (db, corps) => corpsDesArmesEntier(corps, etatDuCorpsDesArmes(db));

/**
 * Un matériau renommé (la ressource, que les armures et les boucliers partagent : « comme c'est le même pour armure et bouclier, ça le changera
 * aussi ») : sa ligne du tableau des matériaux de la page des armes et les cases des tableaux des pages des armures et des boucliers. Appelé par
 * l'édition des composants (serveur/edition-composants.mjs, qui modifie la table ressource) ; un corps des armes sans la forme de l'importeur refuse le lot.
 */
export function suivreLeMateriauRenomme(ctx, avant, apres, ErreurEdition) {
  if (avant.nom === apres.nom) return;
  suivreLeCorpsDesArmes(ctx, 'ressource', avant, apres, ErreurEdition);
  for (const id of PAGES_DES_MATERIAUX) {
    const p = lireLigne(ctx.db, 'page', { id });
    const corps = p && corpsAvecMateriauRenomme(p.corps_md, avant.nom, apres.nom);
    if (p && corps !== p.corps_md) ctx.w.modifier('page', { id }, { corps_md: corps });
  }
}

/**
 * Le corps de la page des armes après la modification d'une ligne de ses tables (lib/corps-armes.mjs#corpsDesArmesApres) ; un corps sans la forme de
 * l'importeur refuse le lot. Aussi pour l'édition des composants (le prix d'un matériau, recopié dans materiau_arme : décision R62).
 */
export function suivreLeCorpsDesArmes(ctx, table, avant, apres, ErreurEdition) {
  const page = lireLigne(ctx.db, 'page', { id: PAGE_DES_ARMES });
  if (!page) return;
  const corps = corpsOuRefus(ErreurEdition, ErreurCorpsArmes, PAGE_DES_ARMES, () => corpsDesArmesApres(page.corps_md, table, avant, apres, contexteDuCorpsDesArmes(ctx.db)));
  if (corps !== page.corps_md) ctx.w.modifier('page', { id: PAGE_DES_ARMES }, { corps_md: corps });
}

/** La page dont les armes sont des entités (page_table) : celle des armes. */
const ORIGINE = 'equipement';

/**
 * Les clés sous lesquelles le lecteur des maîtrises lit un nom de famille (lib/maitrise-arme.mjs#famillesDuNom) : le nom entier et chacun de ses noms
 * séparés par « / », normalisés, au singulier.
 */
const clesDuNom = (nom) => [...new Set([nom, ...String(nom ?? '').split('/')].map((n) => singulier(normalize(n ?? ''))).filter(Boolean))];

/**
 * Les domaines de la page des armes ({ table: { colonnes, deriver, creer?, supprimer? } }, voir serveur/edition.mjs#DOMAINES).
 * @param {{ refus: Function, ErreurEdition: Function, synchroniser: Function, provenance: Function, idDejaEmploye: Function, reference: Function }} outils
 */
export function domainesDesArmes({ refus, ErreurEdition, synchroniser, provenance, idDejaEmploye, reference }) {
  const caracteristiques = (db) => db.prepare('SELECT id, nom FROM caracteristique').all();

  /** Les types de dégâts et les minimums de caractéristique de l'arme, refaits depuis son effet. */
  function suivreLesDetails(ctx, arme) {
    const e = analyserEffetDArme(arme.effet, caracteristiques(ctx.db));
    const communes = { origine: arme.origine, source_ref: arme.source_ref };
    synchroniser(ctx, 'arme_degats', { arme_id: arme.id }, e.degats.map((t) => ({ type_degats: t })), communes);
    synchroniser(ctx, 'arme_prerequis', { arme_id: arme.id },
      e.prerequis.map((p) => ({ caracteristique_id: p.caracteristique_id, minimum: p.minimum, exigence: p.exigence, texte: p.texte })), communes);
  }

  /** Une famille où l'on peut ajouter ou retirer des armes : une famille de la page (pas les armes de monstres, décision R45). */
  function familleDeLaPage(db, id, quoi) {
    const famille = lireLigne(db, 'arme_famille', { id });
    if (!famille) throw refus(`${quoi} : famille d’armes inconnue (${id}).`);
    if (!famille.maitrisable) throw refus(`${quoi} : les armes de monstres ne se modifient pas ici.`);
    return famille;
  }

  /** La base des crans propres d'une arme (regle_constante « arme.solidite_base », qui se modifie depuis le site : R367). */
  const baseDesCrans = (db) => db.prepare("SELECT valeur FROM regle_constante WHERE id = 'arme.solidite_base'").get()?.valeur ?? 2;

  /** R194 : une arme a toujours au moins 1 cran propre ; un effet qui l'en priverait est refusé (400), à la création comme à la modification. */
  function refuserSansCran(db, arme) {
    const raison = refusDesCransPropres(arme, baseDesCrans(db));
    if (raison) throw refus(raison);
  }

  /** Le corps de la page après la modification d'une ligne : sa ligne Markdown réécrite ; un corps sans la forme de l'importeur refuse le lot. */
  const suivreLeCorps = (ctx, table, avant, apres) => suivreLeCorpsDesArmes(ctx, table, avant, apres, ErreurEdition);

  /**
   * La famille d'arrivée d'une arme déplacée (décision R517) : une famille de la page, jamais ARME DE MONSTRES, sauf par l'annulation d'un lot (R291 : la
   * ligne revient comme avant) ; un nom déjà pris dans la famille : 409. L'arme va à la fin de sa nouvelle famille, son identifiant inchangé. En
   * annulation, son rang est celui que l'annulation remet ensuite (serveur/edition.mjs#ecrire_modifier, qui refait alors le tableau dans l'ordre).
   */
  function rangementDeLArme(ctx, ligne, valeurs, avant) {
    const { db } = ctx;
    const id = reference(ctx, ligne.famille_id, 'arme_famille');
    const famille = lireLigne(db, 'arme_famille', { id });
    if (!famille) throw refus(`${avant.nom} : famille d’armes inconnue (${id}).`);
    if (!famille.maitrisable && !ctx.annulation) {
      throw refus(`${avant.nom} : aucune arme n’entre dans « ${famille.nom} » ; une arme de monstre se range dans sa famille avec la mention « Arme de monstre » (décision R517).`);
    }
    const cle = 'nom' in valeurs ? normalize(ligne.nom) : avant.nom_cle;
    if (db.prepare('SELECT 1 FROM arme WHERE famille_id = ? AND nom_cle = ? AND id <> ?').get(famille.id, cle, avant.id)) {
      throw new ErreurEdition(409, `La famille « ${famille.nom} » a déjà une arme « ${ligne.nom} ».`);
    }
    if (ctx.annulation) return { famille_id: famille.id };
    const ordre = (db.prepare('SELECT max(ordre) AS m FROM arme WHERE famille_id = ?').get(famille.id).m ?? 0) + 1;
    return { famille_id: famille.id, ordre };
  }

  const ARME = {
    colonnes(ctx, ligne, valeurs, avant) {
      const { db } = ctx;
      // décision R517 : une arme change de famille ; une arme encore dans ARME DE MONSTRES (R45) n'en sort qu'en changeant de famille, sinon figée
      const deplacee = 'famille_id' in valeurs && ligne.famille_id !== avant.famille_id;
      if (!deplacee && !lireLigne(db, 'arme_famille', { id: avant.famille_id })?.maitrisable) {
        throw refus(`${avant.nom} : les armes de monstres ne se modifient pas ici.`);
      }
      const rangee = deplacee ? rangementDeLArme(ctx, ligne, valeurs, avant) : {};
      const monstre = 'de_monstre' in valeurs ? { de_monstre: Number(valeurs.de_monstre) } : {};
      const type = lireLigne(db, 'arme_type', { id: ligne.type_id });
      if (!type) throw refus(`Type d’arme inconnu : ${ligne.type_id}`);
      const depart = 'depart_possible' in valeurs ? { depart_possible: Number(valeurs.depart_possible) } : {};
      const colonnes = colonnesDeLArme({ ...ligne, ...depart }, type, caracteristiques(db), avant);
      refuserSansCran(db, { ...ligne, ...colonnes });
      return { ...colonnes, ...depart, ...monstre, ...rangee };
    },
    deriver(ctx, avant, apres) {
      if ((apres.effet ?? null) !== (avant.effet ?? null)) suivreLesDetails(ctx, apres);
      suivreLeCorps(ctx, 'arme', avant, apres);
    },
    /**
     * Une arme dans une famille de la page (demande du propriétaire : « Fais donc la possibilité de créer / supprimer des armes ») : id
     * « ressources/armes#arme:<famille>:<nom> » tiré une fois (suffixe -2… si l'id est pris ou a déjà servi), puis figé ; à la fin de sa famille ; ses
     * colonnes tirées, ses types de dégâts et ses minimums refaits depuis ses cellules ; sa ligne à la fin du tableau de sa famille dans le corps.
     */
    creer(ctx, valeurs) {
      const { db, w, instant } = ctx;
      // une famille de la page, ou « @i » : la famille créée par l'opération i du même lot (décision R159)
      const famille = familleDeLaPage(db, reference(ctx, valeurs.famille_id, 'arme_famille'), valeurs.nom);
      const type = lireLigne(db, 'arme_type', { id: valeurs.type_id });
      if (!type) throw refus(`${valeurs.nom} : type d’arme inconnu (${valeurs.type_id}).`);
      const cle = normalize(valeurs.nom);
      if (!cle) throw refus(`« ${valeurs.nom} » : le nom doit contenir au moins une lettre ou un chiffre.`);
      if (db.prepare('SELECT 1 FROM arme WHERE famille_id = ? AND nom_cle = ?').get(famille.id, cle)) {
        throw new ErreurEdition(409, `La famille « ${famille.nom} » a déjà une arme « ${valeurs.nom} ».`);
      }
      let id = `ressources/armes#arme:${famille.id}:${cle}`;
      for (let n = 2; lireLigne(db, 'arme', { id }) || idDejaEmploye(db, ['arme'], id); n += 1) id = `ressources/armes#arme:${famille.id}:${cle}-${n}`;
      const ordre = (db.prepare('SELECT max(ordre) AS m FROM arme WHERE famille_id = ?').get(famille.id).m ?? 0) + 1;
      const ligne = {
        id, famille_id: famille.id, type_id: type.id, nom: valeurs.nom, nom_cle: cle, mains: valeurs.mains ?? null, competence_brut: valeurs.competence_brut,
        cout_brut: valeurs.cout_brut ?? null, effet: valeurs.effet ?? null, description: valeurs.description ?? null,
        depart_possible: Number(valeurs.depart_possible ?? 0), ordre, origine: ORIGINE, source_ref: `${provenance(instant)} › ${valeurs.nom}`,
        remarque: valeurs.remarque ?? null, de_monstre: Number(valeurs.de_monstre ?? 0),
      };
      const colonnes = colonnesDeLArme(ligne, type, caracteristiques(db));
      refuserSansCran(db, { ...ligne, ...colonnes });
      const arme = w.inserer('arme', { ...ligne, ...colonnes });
      suivreLesDetails(ctx, arme);
      suivreLeCorps(ctx, 'arme', null, arme);
      return { id, resume: `Arme créée : ${valeurs.nom} (${famille.nom})` };
    },
    /**
     * Une arme supprimée : retirée des fiches de personnage qui l'ont, avec une note datée (décision R52, comme R42 ; avant sa suppression : clés
     * étrangères contrôlées, son nom encore lisible), puis ses types de dégâts, ses minimums, son lien à la page, ses notes de cellule et écarts entre sources, et sa ligne du corps.
     */
    supprimer(ctx, cle) {
      const { db, w } = ctx;
      const arme = typeof cle?.id === 'string' ? lireLigne(db, 'arme', { id: cle.id }) : null;
      if (!arme) throw new ErreurEdition(404, `Arme introuvable : ${cle?.id}`);
      familleDeLaPage(db, arme.famille_id, arme.nom);
      // décision R401 : une arme élémentaire est issue d'UNE arme de base (arme_elementaire.arme_id) ; tant qu'elle existe, la base ne se supprime pas
      const elementaires = db.prepare('SELECT nom FROM arme_elementaire WHERE arme_id = ? ORDER BY ordre').all(arme.id);
      if (elementaires.length) {
        throw new ErreurEdition(409, `L’arme « ${arme.nom} » est l’arme de base de ${elementaires.map((e) => `« ${e.nom} »`).join(', ')} (décision R401) : elle ne se supprime pas.`);
      }
      // l'arme de base d'un bloc d'arme légendaire (objet_legendaire_bloc.arme_id, R524) : comme pour une arme élémentaire, elle ne se supprime pas
      const legendaires = db.prepare(`SELECT DISTINCT p.titre AS nom FROM objet_legendaire_bloc b JOIN page p ON p.id = b.page_id WHERE b.arme_id = ? ORDER BY p.titre`).all(arme.id);
      if (legendaires.length) {
        throw new ErreurEdition(409, `L’arme « ${arme.nom} » est l’arme de base de ${legendaires.map((o) => `« ${o.nom} »`).join(', ')} (objets légendaires) : elle ne se supprime pas.`);
      }
      retirerDesFiches(db, { armes: [arme.id] }, ctx.retraits);
      for (const t of ['arme_degats', 'arme_prerequis']) synchroniser(ctx, t, { arme_id: arme.id }, []);
      // ses écarts entre sources partent avec elle : sinon des traces orphelines que db:check refuse
      for (const t of ['ecart_source']) synchroniser(ctx, t, { entite_table: 'arme', entite_id: arme.id }, []);
      w.supprimer('arme', { id: arme.id });
      suivreLeCorps(ctx, 'arme', arme, null);
      return { id: arme.id, resume: `Arme supprimée : ${arme.nom}` };
    },
  };

  /*
   * Familles d'armes (décision R159 : « la possibilité de changer le nom et leur dés, ou même de créer un nouvel onglet donc un nouveau tableau si
   * besoin ») : le nom, le dé et l'en-tête de coût se modifient ; une famille se crée (une catégorie, posée une fois) ; aucune ne se supprime.
   * Limites techniques, pas des règles : un nom sans virgule ni « : » (le classeur exporté sépare ainsi les choix de maîtrise de sa note :
   * lib/fiche-tableur-export.mjs#texteDesChoixDeMaitrise) ; un nom qui n'est pas déjà celui (ou le nom de lecture) d'une autre famille, au singulier près
   * (« 1 maîtrise Épée » deviendrait ambigu : 409) ; un renommage ou une création qui ne change la lecture d'aucune source de maîtrise d'arme (409, avec la
   * liste : serveur/edition-maitrises.mjs#sourcesChangeesParLesFamilles).
   */

  /** Le dé saisi, sous sa forme contrôlée (lib/edition-modele.mjs#DE_DE_FAMILLE : « D10 », « D6/D8/D10 ») ; refus 400 sinon. */
  function deDeFamille(texte, nom) {
    const de = String(texte ?? '').replace(/\s+/g, '').toUpperCase();
    if (!DE_DE_FAMILLE.test(de)) throw refus(`${nom} : le dé s’écrit « D10 », ou plusieurs dés séparés par « / » comme « D6/D8/D10 » (« ${texte ?? ''} »).`);
    return de;
  }

  /** Refuse un nom de famille vide, avec une virgule ou un « : » (400), ou déjà pris par une autre famille (409) ; `soi` : la famille renommée. */
  function verifierLeNom(db, nom, soi = null) {
    if (!normalize(nom ?? '')) throw refus(`« ${nom ?? ''} » : le nom d’une famille d’armes doit contenir au moins une lettre ou un chiffre.`);
    if (/[,:]/.test(nom)) {
      throw refus(`« ${nom} » : le nom d’une famille d’armes ne contient ni virgule ni « : » (le classeur exporté s’en sert pour séparer les choix de maîtrise ; limite technique, pas une règle).`);
    }
    const miennes = new Set(clesDuNom(nom));
    for (const f of famillesDuLecteur(db)) {
      if (f.id === soi) continue;
      const prise = [['nom', f.nom], ['nom de lecture', f.nom_lecture]].find(([, n]) => n && clesDuNom(n).some((k) => miennes.has(k)));
      if (prise) {
        throw new ErreurEdition(409, `Le nom « ${nom} » est déjà ${prise[0] === 'nom' ? 'celui' : 'le nom de lecture'} de la famille « ${f.nom} »${prise[0] === 'nom' ? '' : ` (« ${f.nom_lecture} »)`} : les maîtrises qui la nomment deviendraient ambiguës.`);
      }
    }
    // les noms que la décision R138 rattache à une famille (« Hast », « Bâton », « Arme jet », « Masse ») la désignent toujours
    for (const [cle, id] of Object.entries(FAMILLES_DES_SAUF)) {
      if (id !== soi && miennes.has(singulier(cle))) {
        const f = lireLigne(db, 'arme_famille', { id });
        throw new ErreurEdition(409, `Le nom « ${nom} » désigne déjà la famille « ${f?.nom ?? id} » dans les maîtrises d’armes (décision R138).`);
      }
    }
  }

  /** Refus 409 quand des sources de maîtrise d'arme se liraient autrement avec ces familles (renommage, création). */
  function refuserSiDesSourcesChangent(db, familles, quoi, options) {
    const changees = sourcesChangeesParLesFamilles(db, familles, options);
    if (changees.length) {
      throw new ErreurEdition(409, `${quoi} changerait la lecture de maîtrises d’armes existantes : ${changees.join(' ; ')}. Choisissez un autre nom.`, { sources: changees });
    }
  }

  const ARME_FAMILLE = {
    /**
     * Nom, dé, en-tête de coût d'une famille de la page (jamais ARME DE MONSTRES, R45) : le bandeau écrit refait (« NOM - dé » et la note gardée :
     * lib/corps-armes.mjs#libelleDeFamille), l'identifiant et le nom de lecture inchangés (migration 0077), la catégorie jamais (R159) ; le dé d'une
     * famille dont la note écrit des dés selon la Force (Pugilat) jamais (400) : son nom et son en-tête de coût, si.
     */
    colonnes(ctx, ligne, valeurs, avant) {
      const { db } = ctx;
      if (!avant.maitrisable) throw refus(`${avant.nom} : les armes de monstres ne se modifient pas ici (décision R45).`);
      const de = 'de_brut' in valeurs ? deDeFamille(ligne.de_brut, avant.nom) : ligne.de_brut;
      // un dé qui dépend de la Force (le Pugilat : paliers écrits dans la note, que la fiche lit : lib/fiche-regles.mjs, desSelonLaForce) ne se change
      // pas ici : la page afficherait le nouveau dé, la fiche resterait sur les paliers (limite technique, pas une règle ; arbitrage du leader technique, R159).
      // Les paliers sont cités comme dans l'infobulle du dé de la page (lib/armes-de-famille.mjs#texteDesDesSelonLaForce).
      const paliers = desSelonLaForce(avant.note_brut);
      if (de !== avant.de_brut && paliers) {
        throw refus(`${avant.nom} : le dé de cette famille dépend de la Force (${texteDesDesSelonLaForce(paliers)}) : il ne se change pas sur le site.`);
      }
      if (ligne.nom !== avant.nom) {
        verifierLeNom(db, ligne.nom, avant.id);
        refuserSiDesSourcesChangent(db, famillesDuLecteur(db).map((f) => (f.id === avant.id ? { ...f, nom: ligne.nom } : f)), `Renommer « ${avant.nom} » en « ${ligne.nom} »`);
      }
      const libelle = libelleDeFamille(avant, { nom: ligne.nom, de_brut: de });
      if (libelle === null) throw new ErreurEdition(409, `${avant.nom} : son bandeau « ${avant.libelle_brut} » ne commence pas par « ${avant.nom} - ${avant.de_brut} » ; il ne se refait pas.`);
      return { de_brut: de, libelle_brut: libelle };
    },
    deriver: (ctx, avant, apres) => suivreLeCorps(ctx, 'arme_famille', avant, apres),
    /**
     * Une famille (une entrée du menu de la page et un tableau, mêlée ou distance : R159) : identifiant tiré du nom une fois (suffixe -2… s'il est pris ou a déjà servi), puis
     * figé ; au dernier rang ; maîtrisable, sa catégorie posée ici et jamais changée, son nom de lecture celui de sa création (migration 0077) ; sa section
     * à la fin du corps de la page ; les sources de maîtrise d'arme refaites (elle entre dans les choix de sa catégorie et ceux de toutes les familles).
     */
    creer(ctx, valeurs) {
      const { db, w, instant } = ctx;
      const { nom, categorie } = valeurs;
      verifierLeNom(db, nom);
      const de = deDeFamille(valeurs.de_brut, nom);
      const cle = normalize(nom);
      let id = cle;
      for (let n = 2; lireLigne(db, 'arme_famille', { id }) || idDejaEmploye(db, ['arme_famille'], id); n += 1) id = `${cle}-${n}`;
      refuserSiDesSourcesChangent(db, [...famillesDuLecteur(db), { id, nom, nom_lecture: nom, maitrisable: 1, categorie }], `Créer la famille « ${nom} »`, { nouvelle: id });
      const ordre = (db.prepare('SELECT max(ordre) AS m FROM arme_famille').get().m ?? 0) + 1;
      const famille = w.inserer('arme_famille', {
        id, libelle_brut: libelleDeFamille(null, { nom, de_brut: de }), nom, de_brut: de, note_brut: null, cout_libelle: valeurs.cout_libelle, ordre,
        origine: ORIGINE, source_ref: `${provenance(instant)} › ${nom}`, remarque: null, maitrisable: 1, categorie, nom_lecture: nom,
      });
      suivreLeCorps(ctx, 'arme_famille', null, famille);
      sourcesRefaitesPourLesFamilles(db, w);
      return { id, resume: `Famille d’armes créée : ${nom} (${categorie === 'distance' ? 'à distance' : 'mêlée'})` };
    },
  };

  const MATERIAU_ARME = {
    // les effets seulement (le prix est celui de la ressource, recopié par l'édition des composants : décision R62)
    colonnes: (_ctx, ligne) => analyserEffetDeMateriau(ligne.effet_brut),
    deriver: (ctx, avant, apres) => suivreLeCorps(ctx, 'materiau_arme', avant, apres),
  };

  const AMELIORATION_EQUIPEMENT = {
    colonnes(_ctx, ligne, valeurs = {}) {
      // celles d'armure et de bouclier vont au domaine de la page des armures (serveur/edition-armures.mjs#ameliorationsParCible) ; celles des armures
      // élémentaires sont sur une page qui ne se modifie pas (Markdown) ; celles des armes élémentaires sont les lignes de cible 'arme' (R167)
      if (ligne.cible !== 'arme') throw refus('Seules les améliorations d’arme, d’armure et de bouclier se modifient ici.');
      // les cases d'une amélioration de bouclier (coût en RO, matériaux, AP, cran : demande du propriétaire, 2026-10-17) : ici, elles sont tirées du coût
      // et de l'effet écrits, seuls saisis
      if (CASES_D_AMELIORATION_DE_BOUCLIER.some((c) => c in valeurs)) {
        throw refus(`Amélioration d’arme +${ligne.niveau} : seuls le coût et l’effet écrits se modifient (le coût en RO, les matériaux et les crans en sont tirés).`);
      }
      const cout = analyserCoutDAmelioration(ligne.cout_brut);
      const effet = analyserEffetDAmelioration(ligne.effet_brut);
      return { cout_ro: cout.cout_ro, cout_materiaux: cout.cout_materiaux, bonus_degats: effet.bonus_degats, bonus_cran: effet.bonus_cran };
    },
    // la ligne TOTAL n'est plus une ligne de la base (R380 : elle se calcule des niveaux) : le corps la refait avec la ligne du niveau
    deriver: (ctx, avant, apres) => suivreLeCorps(ctx, 'amelioration_equipement', avant, apres),
  };

  return { arme: ARME, arme_famille: ARME_FAMILLE, materiau_arme: MATERIAU_ARME, amelioration_equipement: AMELIORATION_EQUIPEMENT };
}
