// Édition du plan des Règles et de l'ordre des races depuis le site de dev (lot de l'édition des menus et des pages ; demandes du propriétaire : « En
// mode Edition il faut prévoir de pouvoir changer l'ordre des menu latéraux (par un glisser déposer) », « En mode Edition il faut prévoir aussi de
// pouvoir ajouter / supprimer une page » ; réponses « Règles + Races », « Oui, par une liste », entrées « bientôt » déplaçables, ordre des onglets
// fixe, « Pages des Règles », « Titre, onglet, résumé », « Refus si citée, puis 404 », pages protégées sans bouton ; docs/serveur.md, « Pages ») :
//   - l'opération `ordonner` : l'ordre d'un menu d'onglet (la liste exacte de ses entrées, sinon 409) ou d'un groupe de races (pures ou hybrides : la
//     liste exacte du groupe, qui reprend les rangs qu'il occupait) ; seules les lignes dont le rang change sont écrites (et notées au journal) ;
//   - le domaine de regles_onglet_entree (opération `modifier`) : l'onglet d'une page (elle passe en fin du menu de l'autre onglet ; refusé, avant toute
//     écriture, pour une page d'ouverture d'onglet, un lien ou une entrée « bientôt ») et sa place ;
//   - la création d'une page des Règles (ENTITES.page_des_regles) et sa suppression, comme celle d'une page de notion (refusée si une raison la protège,
//     lib/pages-protegees.mjs, ou si une autre page la cite, lib/citations-db.mjs) ;
//   - le plan vivant pour la page (GET /api/edition/plan/ : planVivant).
// Les onglets eux-mêmes (regles_onglet ; le domaine `onglet`) : leur TITRE (R319 (5)), leur ORDRE et leur PAGE D'OUVERTURE se modifient et un onglet se
// CRÉE (R385, qui remplace l'ordre et l'ouverture « fixes » de R319 (5), R184 (1), (4), (11) ; ENTITES.onglet_des_regles) ; aucun onglet ne se retire (hors l'annulation du lot qui l'a créé), et
// leur adresse (`regles/<id>/`) ne suit pas encore le titre (un lot à part). Les invariants d'un onglet tiennent à la fin de l'écriture, pas à chaque
// opération (verifierLesOnglets) : on crée l'onglet, on y range ses pages et on change l'ouverture de l'ancien dans un même lot. Les outils communs du service (refus, ErreurEdition, creerPage, supprimerPage,
// idDejaEmploye, adressePrise, estUnePageDeNotion, A_COMPLETER) sont donnés par serveur/edition.mjs, sans import en retour. Node seulement (node:sqlite), sans dépendance.
import { adresseDeLaPage, indexDesAdresses, slugsDAdresse } from '../src/lib/adresses-db.mjs';
import { citationsBloquantes, citationsDe, citationsDesPages, motsClesVerrouillesQuiYMenent, refusDuMotCleVerrouille } from '../src/lib/citations-db.mjs';
import { ADRESSES_RENOMMEES_DU_GUIDE, adresseDuGuide, NOMS_RESERVES, PAGES_ABSORBEES, PAGES_RETIREES, PAGES_SUPPRIMEES } from '../src/lib/livres.mjs';
import { raisonsDeProtection } from '../src/lib/pages-protegees.mjs';
import { racesParNature } from '../src/lib/races-db.mjs';
import { normalize } from '../src/lib/text.mjs';
import { motsClesPropres } from './edition-ancrage.mjs';
import { lireLigne } from './edition-journal.mjs';

/** Les groupes de races qu'une opération `ordonner` réordonne (lib/races-db.mjs#racesParNature). */
export const GROUPES_DE_RACES = Object.freeze(['pures', 'hybrides']);

const ongletDe = (db, id) => (typeof id === 'string' ? lireLigne(db, 'regles_onglet', { id }) : null);
const entreesDe = (db, onglet) => db.prepare('SELECT * FROM regles_onglet_entree WHERE onglet_id = ? ORDER BY rang, id').all(onglet).map((e) => ({ ...e }));
const rangSuivant = (db, onglet) => (db.prepare('SELECT max(rang) AS m FROM regles_onglet_entree WHERE onglet_id = ?').get(onglet).m ?? 0) + 1;
/** Les trois sortes d'entrée d'un menu (CHECK de regles_onglet_entree) : une page, un lien, une entrée grisée « bientôt ». */
const SORTES = Object.freeze({ page: 'page', lien: 'lien', bientot: 'bientot' });
const sorteDe = (e) => (e.page_id !== null ? SORTES.page : String(e.id).startsWith('bientot:') ? SORTES.bientot : SORTES.lien);

/**
 * Les rangs d'une liste réordonnée : ceux qu'elle occupait (`rangs`, dans l'ordre croissant), rendus strictement croissants (deux rangs égaux, que l'id
 * ou le nom départageait, deviennent consécutifs) ; une place sans rang (NULL : une race pas encore rangée) prend la suite de `apres` (le plus grand
 * rang de la table). Une liste déjà numérotée sans trou ni doublon garde ses rangs : seul ce qui bouge change.
 */
export function rangsReordonnes(rangs, apres = 0) {
  const connus = rangs.filter((r) => r !== null && r !== undefined).sort((a, b) => a - b);
  const sortie = [];
  for (const r of connus) sortie.push(sortie.length && r <= sortie.at(-1) ? sortie.at(-1) + 1 : r);
  let suite = Math.max(apres, sortie.at(-1) ?? 0);
  while (sortie.length < rangs.length) sortie.push((suite += 1));
  return sortie;
}

/**
 * Les domaines et l'opération du plan pour serveur/edition.mjs : { entree (DOMAINES.regles_onglet_entree), onglet (DOMAINES.regles_onglet), page: { creer, supprimer } (ENTITES
 * .page_des_regles, sur la table page), ordonner (opération du lot), idPris (l'identifiant d'une page des Règles est-il pris : serveur/edition-notions.mjs le lit) }.
 * @param {{ refus: Function, ErreurEdition: Function, creerPage: Function, supprimerPage: Function, idDejaEmploye: Function, adressePrise: Function,
 *   estUnePageDeNotion: Function, A_COMPLETER: string }} outils
 */
export function domainesDuPlan({ refus, ErreurEdition, creerPage, supprimerPage, idDejaEmploye, adressePrise, estUnePageDeNotion, A_COMPLETER }) {
  /** Une liste d'identifiants (chaînes), sans doublon : 400 sinon. */
  function identifiants(liste, quoi) {
    if (!Array.isArray(liste) || !liste.length || !liste.every((x) => typeof x === 'string' && x)) throw refus(`${quoi} : une liste d’identifiants est attendue (« ids »).`);
    if (new Set(liste).size !== liste.length) throw refus(`${quoi} : un identifiant est donné deux fois.`);
    return liste;
  }

  /** La liste reçue est-elle exactement celle de la base (mêmes éléments, ordre libre) ? Sinon 409 : la page montrait un état périmé. */
  function memesElements(recus, attendus, quoi) {
    const a = new Set(attendus);
    if (recus.length !== attendus.length || !recus.every((x) => a.has(x))) {
      throw new ErreurEdition(409, `${quoi} a changé depuis l’affichage de la page (une entrée ajoutée, retirée ou déplacée ailleurs) : rechargez la page.`, { attendus });
    }
  }

  /**
   * `ordonner` : { op: 'ordonner', onglet, ids } (l'ordre du menu latéral d'un onglet des Règles : tous les identifiants de ses entrées, pages, liens
   * et entrées « bientôt ») ou { op: 'ordonner', races: 'pures' | 'hybrides', ids } (l'ordre d'un groupe de la liste des races : tous ses
   * identifiants) ; refus 400 (forme), 404 (onglet inconnu), 409 (la liste n'est pas exactement celle de la base). Les rangs que la liste occupait
   * sont redonnés dans le nouvel ordre (rangsReordonnes) ; seules les lignes dont le rang change sont écrites.
   */
  function ordonner(ctx, op) {
    const { db, w } = ctx;
    const enOnglet = op.onglet !== undefined;
    if (enOnglet === (op.races !== undefined)) throw refus('ordonner : « onglet » (le menu d’un onglet des Règles) ou « races » (pures ou hybrides), l’un des deux.');
    if (enOnglet) {
      const onglet = ongletDe(db, op.onglet);
      if (!onglet) throw new ErreurEdition(404, `Onglet des Règles introuvable : ${op.onglet}`);
      const quoi = `Le menu « ${onglet.titre} »`;
      const ids = identifiants(op.ids, quoi);
      const entrees = entreesDe(db, onglet.id);
      memesElements(ids, entrees.map((e) => e.id), quoi);
      const rangs = rangsReordonnes(entrees.map((e) => e.rang));
      // un rang qui ne change pas n'est ni écrit ni noté (w.modifier)
      ids.forEach((id, i) => w.modifier('regles_onglet_entree', { id }, { rang: rangs[i] }));
      return `Ordre du menu « ${onglet.titre} »`;
    }
    if (!GROUPES_DE_RACES.includes(op.races)) throw refus(`ordonner : « races » vaut ${GROUPES_DE_RACES.map((g) => `« ${g} »`).join(' ou ')}.`);
    const quoi = `La liste des races ${op.races}`;
    const ids = identifiants(op.ids, quoi);
    const groupe = racesParNature(db)[op.races];
    memesElements(ids, groupe.map((r) => r.id), quoi);
    const apres = db.prepare('SELECT max(rang_liste) AS m FROM race').get().m ?? 0;
    const rangs = rangsReordonnes(groupe.map((r) => r.rang_liste), apres);
    ids.forEach((id, i) => w.modifier('race', { id }, { rang_liste: rangs[i] }));
    return `Ordre de la liste des races (${op.races})`;
  }

  /**
   * regles_onglet_entree (opération `modifier`) : changer d'onglet (onglet_id) met l'entrée en fin du menu de l'autre onglet (sauf rang donné,
   * ci-dessous) ; refusé pour un lien ou une entrée « bientôt » (400 : ils restent dans leur onglet) et pour la page d'ouverture
   * d'un onglet jusqu'à ce qu'une autre page l'ouvre : le refus tombe à la fin de l'écriture (verifierLesOnglets, 409), pas avant, pour qu'un même lot
   * change l'ouverture de l'onglet quitté (R385). Un rang donné avec l'onglet est gardé (la page prend sa place dans le menu cible : un lot range ainsi un
   * onglet nouveau) ; sans lui, la page arrive en fin de menu. Un rang seul se modifie tel quel.
   */
  const entree = {
    colonnes(ctx, ligne, valeurs, avant) {
      if (!('onglet_id' in valeurs) || valeurs.onglet_id === avant.onglet_id) return {};
      const { db } = ctx;
      const cible = ongletDe(db, valeurs.onglet_id);
      if (!cible) throw refus(`Onglet des Règles inconnu : ${valeurs.onglet_id}`);
      const sorte = sorteDe(avant);
      if (sorte !== SORTES.page) throw refus(`« ${avant.libelle} » : ${sorte === SORTES.lien ? 'un lien' : 'une entrée « bientôt »'} ne change pas d’onglet (on ne change que l’onglet d’une page).`);
      if ('rang' in valeurs) return {};
      return { rang: rangSuivant(db, cible.id) };
    },
  };

  /**
   * regles_onglet (opération `modifier`) : le titre (R319 (5)), l'ordre et la page d'ouverture (R385) ; l'identifiant ne se modifie jamais (TABLES : toute
   * autre colonne est refusée en 400 avant ce domaine). L'ordre et l'ouverture sont contrôlés à la fin de l'écriture (verifierLesOnglets). Un titre est obligatoire et d'une
   * ligne (valeurDuChamp, comme celui d'une page) ; il ne se confond pas avec celui d'un AUTRE onglet (409, la comparaison de `normalize` : deux onglets de
   * même nom ne se distingueraient plus dans le menu), comme le titre d'une page ne reprend pas celui d'une autre (PAGE.colonnes). L'identifiant et
   * l'adresse (`regles/<id>/`) ne bougent pas : les adresses qui suivent les nouveaux noms sont un lot à part.
   */
  const titrePris = (db, titre, sauf) => db.prepare('SELECT id, titre FROM regles_onglet WHERE id <> ? ORDER BY ordre, id').all(sauf).find((o) => normalize(o.titre) === normalize(titre));
  const refuserLeTitrePris = (pris, titre) => {
    throw new ErreurEdition(409, `Titre « ${titre} » : c’est déjà le nom de l’onglet « ${pris.titre} » (deux onglets ne se distingueraient plus dans le menu).`, { onglet: pris.id });
  };
  const onglet = {
    colonnes(ctx, ligne, valeurs, avant) {
      if (!('titre' in valeurs) || normalize(valeurs.titre) === normalize(avant.titre)) return {};
      const pris = titrePris(ctx.db, valeurs.titre, avant.id);
      if (pris) refuserLeTitrePris(pris, valeurs.titre);
      return {};
    },

    /**
     * Un onglet des Règles créé (ENTITES.onglet_des_regles ; R385) : { id, titre, ordre, ouverture_page_id }. L'identifiant est figé pour toujours et se voit
     * dans l'adresse (`/regles/<id>/`) : sa forme est celle du CHECK de la table (minuscules, chiffres, tirets), et il ne heurte ni un autre onglet, ni un
     * nom réservé, ni l'adresse d'une page (idPris, comme l'identifiant d'une page des Règles : adresses à plat, 409). Un titre pris par un autre onglet :
     * 409. Sa page d'ouverture doit être une page des Règles existante ; qu'elle soit rangée dans l'onglet se vérifie à la fin de l'écriture
     * (verifierLesOnglets), après les déplacements du même lot (la ligne naît avant ses entrées : la clé étrangère de l'ouverture est différée).
     */
    creer(ctx, valeurs) {
      const { db, w } = ctx;
      const id = valeurs.id;
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw refus(`Onglet « ${id} » : l’identifiant ne prend que des minuscules sans accent, des chiffres et des tirets (il se voit dans l’adresse /regles/${id}/).`);
      const existants = db.prepare('SELECT id FROM regles_onglet').all().map((o) => o.id);
      if (existants.includes(id)) throw new ErreurEdition(409, `Onglet « ${id} » : cet identifiant est celui d’un onglet existant.`, { onglet: id });
      if (idPris(db, id, existants, indexDesAdresses(db, { exemples: true }))) {
        throw new ErreurEdition(409, `Onglet « ${id} » : /regles/${id}/ est déjà l’adresse d’une page ou un nom réservé ; choisissez un autre identifiant.`, { onglet: id });
      }
      if (!normalize(valeurs.titre)) throw refus(`Onglet « ${id} » : le titre doit contenir au moins une lettre ou un chiffre.`);
      const pris = titrePris(db, valeurs.titre, id);
      if (pris) refuserLeTitrePris(pris, valeurs.titre);
      const ouverture = lireLigne(db, 'page', { id: valeurs.ouverture_page_id });
      if (!ouverture || ouverture.type !== 'guide') throw refus(`Onglet « ${id} » : la page d’ouverture ${valeurs.ouverture_page_id} n’est pas une page des Règles.`);
      w.inserer('regles_onglet', { id, titre: valeurs.titre, ordre: valeurs.ordre, ouverture_page_id: valeurs.ouverture_page_id });
      return { id, resume: `Onglet des Règles créé : ${valeurs.titre} (/regles/${id}/)` };
    },

    /**
     * Un onglet ne se retire pas depuis le site (409, R385) : seule l'annulation du lot qui l'a créé le retire (`ctx.annulation`), une fois ses pages rendues
     * à leurs onglets (404 inconnu, 409 s'il a encore des entrées : la clé étrangère de son menu les retiendrait).
     */
    supprimer(ctx, cle) {
      const { db, w } = ctx;
      const ligne = typeof cle?.id === 'string' ? ongletDe(db, cle.id) : null;
      if (!ligne) throw new ErreurEdition(404, `Onglet des Règles introuvable : ${cle?.id ?? '?'}`);
      if (!ctx.annulation) throw new ErreurEdition(409, `L’onglet « ${ligne.titre} » ne se supprime pas (seule l’annulation du lot qui l’a créé le retire).`, { onglet: ligne.id });
      if (db.prepare('SELECT 1 FROM regles_onglet_entree WHERE onglet_id = ? LIMIT 1').get(ligne.id)) {
        throw new ErreurEdition(409, `L’onglet « ${ligne.titre} » a encore des entrées : leurs pages reviennent d’abord à leur onglet.`, { onglet: ligne.id });
      }
      w.supprimer('regles_onglet', { id: ligne.id });
      return { id: ligne.id, resume: `Onglet des Règles retiré : ${ligne.titre}` };
    },
  };

  /**
   * L'identifiant d'une page des Règles est-il pris ou réservé (le slug `slug`) ? Voir creer. Le slug de l'adresse d'une page renommée
   * (lib/livres.mjs#ADRESSES_RENOMMEES_DU_GUIDE, R228 : « mode-super ») est pris : guide/<slug> serait servie à la même adresse ; l'adresse d'une page
   * renommée (R316, page.slug_adresse) aussi. `index` : indexDesAdresses(db, { exemples: true }), lu une fois pour tous les essais.
   */
  function idPris(db, slug, onglets, index) {
    const id = `guide/${slug}`;
    return Boolean(lireLigne(db, 'page', { id }) || idDejaEmploye(db, ['page'], id) || PAGES_SUPPRIMEES.includes(id) || Object.hasOwn(PAGES_ABSORBEES, id)
      || Object.hasOwn(PAGES_RETIREES, id) || NOMS_RESERVES.includes(slug) || onglets.includes(slug)
      || Object.values(ADRESSES_RENOMMEES_DU_GUIDE).includes(slug)
      || db.prepare('SELECT 1 FROM cle_page WHERE cle = ?').get(slug)
      || adressePrise(db, adresseDeLaPage(id, null), { index }));
  }

  const page = {
    /**
     * Une page des Règles : { titre, onglet_id, resume, bientot? }. Son adresse vient du titre (normalize) à la création, puis un renommage la recalcule (R316) : /regles/<slug>/ ; un titre qui est
     * déjà le nom (titre, adresse ou alias) d'une autre page : 409 (les [[liens]] deviendraient ambigus) ; un identifiant déjà employé (une page, une
     * page supprimée par le journal ou l'historique, une page supprimée, absorbée ou retirée par le plan, un nom réservé, un id d'onglet) : suffixé -2,
     * -3… Corps « À compléter. », statut brouillon, provenance « Site de dev › édition du … » (famille docs : creerPage). Son entrée en fin du menu de
     * l'onglet ; `bientot` (l'id d'une entrée « bientôt » de cet onglet, dont le libellé est le titre) : l'entrée « bientôt » est retirée et la page
     * prend sa place, dans le même lot.
     */
    creer(ctx, valeurs) {
      const { db, w } = ctx;
      const onglet = ongletDe(db, valeurs.onglet_id);
      if (!onglet) throw refus(`Nouvelle page des Règles : onglet inconnu (${valeurs.onglet_id})`);
      let bientot = null;
      if (valeurs.bientot) {
        bientot = lireLigne(db, 'regles_onglet_entree', { id: valeurs.bientot });
        if (!bientot || sorteDe(bientot) !== 'bientot') throw new ErreurEdition(404, `Entrée « bientôt » introuvable : ${valeurs.bientot}`);
        if (bientot.onglet_id !== onglet.id) throw refus(`L’entrée « ${bientot.libelle} » est dans un autre onglet que « ${onglet.titre} ».`);
        if (valeurs.titre !== bientot.libelle) throw refus(`La page qui remplit l’entrée « ${bientot.libelle} » prend son libellé pour titre.`);
      }
      const cle = normalize(valeurs.titre);
      if (!cle) throw refus(`« ${valeurs.titre} » : le titre doit contenir au moins une lettre ou un chiffre.`);
      const autre = db.prepare('SELECT page_id FROM cle_page WHERE cle = ? ORDER BY page_id LIMIT 1').get(cle);
      if (autre) throw new ErreurEdition(409, `Titre « ${valeurs.titre} » : c’est déjà le nom de la page ${autre.page_id} (les [[liens]] deviendraient ambigus).`, { page: autre.page_id });
      const onglets = db.prepare('SELECT id FROM regles_onglet').all().map((o) => o.id);
      const index = indexDesAdresses(db, { exemples: true });
      let slug = cle;
      for (let n = 2; idPris(db, slug, onglets, index); n += 1) slug = `${cle}-${n}`;
      const id = creerPage(ctx, { type: 'guide', slug, titre: valeurs.titre, resume: valeurs.resume, corps: `${A_COMPLETER}\n`, index });
      let rang;
      if (bientot) {
        rang = bientot.rang;
        w.supprimer('regles_onglet_entree', { id: bientot.id });
      } else {
        rang = rangSuivant(db, onglet.id);
      }
      w.inserer('regles_onglet_entree', { id: `page:${id}`, onglet_id: onglet.id, rang, page_id: id, libelle: null, adresse: null });
      return { id, resume: `Page des Règles créée : ${valeurs.titre} (${onglet.titre}${bientot ? ', à la place de l’entrée « bientôt »' : ''})` };
    },

    /**
     * Une page des Règles retirée : 404 inconnue ; 400 si ce n'est ni une page d'un onglet des Règles ni une page de notion (`estUnePageDeNotion` :
     * hors des menus, pas d'exemple ; docs/chantier-pages-de-notion.md, décision 16) ; 409 si une raison la protège (`details.raisons`
     * : lib/pages-protegees.mjs) ; 409 si un mot-clé verrouillé y mène (décision R221, `details.mots_cles_verrouilles` : son lien ne change pas) ; 409
     * si d'autres pages la citent (`details.citations` : lib/citations-db.mjs, sauf les pages d'exemple). Tout est
     * contrôlé avant la moindre écriture. Son entrée de menu est retirée (une page de notion n'en a pas), puis la page et ce qui la décrit (supprimerPage) ;
     * son adresse donne la 404. En annulation d'un lot (`ctx.annulation`), le mot-clé d'une page de notion reste : ni ses mentions ni son verrou ne la retiennent.
     */
    supprimer(ctx, cle) {
      const { db, w } = ctx;
      const id = typeof cle?.id === 'string' ? cle.id : null;
      const ligne = id ? lireLigne(db, 'page', { id }) : null;
      if (!ligne) throw new ErreurEdition(404, `Page introuvable : ${cle?.id ?? '?'}`);
      const sienne = db.prepare('SELECT e.id, o.titre FROM regles_onglet_entree e JOIN regles_onglet o ON o.id = e.onglet_id WHERE e.page_id = ?').get(id);
      const notion = !sienne && ligne.type === 'guide' && estUnePageDeNotion(db, id);
      if (ligne.type !== 'guide' || (!sienne && !notion)) {
        throw refus(`${id} n’est pas une page des Règles (seules les pages des quatre onglets et les pages de notion se suppriment ici).`);
      }
      const raisons = raisonsDeProtection(db, id);
      if (raisons.length) {
        throw new ErreurEdition(409, `« ${ligne.titre} » ne se supprime pas : ${raisons.map((r) => r.texte).join(' ; ')}.`, { page: id, raisons });
      }
      // son propre mot-clé (R309) part avec elle, sauf s'il est verrouillé ; ses balises et étiquettes dans d'autres textes la retiennent. L'annulation d'un lot
      // qui a créé une page de notion la retire sans son mot-clé (motCleARetirer : null) : ni ses mentions ni son verrou ne la retiennent ; le mot-clé retrouve
      // son repère, remis par le lot ou refait de la page (edition.mjs#supprimerPage, edition-ancrage.mjs#repereApresLAnnulation)
      const sansSonMotCle = notion && ctx.annulation && ligne.mot_cle_id != null;
      const citations = sansSonMotCle
        ? citationsBloquantes(citationsDe(db, id, { sansSonMotCle: true })).filter((c) => !(c.table === 'mot_cle' && c.cle?.id === ligne.mot_cle_id))
        : [...citationsBloquantes(citationsDe(db, id, { sansSonMotCle: true })), ...(motsClesPropres(db, 'page', [id]).get(id)?.mentions ?? [])];
      // un mot-clé verrouillé qui y mène : son lien ne se change ni ne se vide, la page reste (décision R221)
      const verrouilles = motsClesVerrouillesQuiYMenent(db, citations);
      if (verrouilles.length) throw new ErreurEdition(409, refusDuMotCleVerrouille(ligne.titre, verrouilles), { page: id, citations, mots_cles_verrouilles: verrouilles });
      if (citations.length) {
        const noms = [...new Set(citations.map((c) => c.libelle))];
        throw new ErreurEdition(409, `« ${ligne.titre} » est citée par ${noms.length > 1 ? `${noms.length} textes` : 'un texte'} (${noms.slice(0, 5).join(', ')}${noms.length > 5 ? '…' : ''}) : retirez d’abord ces liens.`,
          { page: id, citations });
      }
      if (notion) {
        supprimerPage(ctx, id);
        return { id, resume: `Page de notion supprimée : ${ligne.titre}` };
      }
      w.supprimer('regles_onglet_entree', { id: sienne.id });
      supprimerPage(ctx, id);
      return { id, resume: `Page des Règles supprimée : ${ligne.titre} (${sienne.titre})` };
    },
  };

  return { entree, onglet, page, ordonner, idPris };
}

/**
 * Les invariants des onglets des Règles, vérifiés à la fin d'une écriture qui touche `regles_onglet` ou `regles_onglet_entree` (serveur/edition.mjs#enregistrer,
 * avant le COMMIT : refus 409, la transaction est annulée) : un onglet n'est jamais vide (au moins une page) ; sa page d'ouverture est une de ses pages ; deux
 * onglets n'ont pas le même ordre (la table ne l'impose pas, pour qu'un lot échange deux ordres) ; deux onglets n'ont pas le même titre. Rien n'est contrôlé
 * en cours de lot : l'ordre des opérations d'un lot reste libre (R385). Rend la liste des défauts (vide : tout tient).
 * @param {import('node:sqlite').DatabaseSync} db
 * @returns {string[]}
 */
export function verifierLesOnglets(db) {
  const defauts = [];
  const onglets = db.prepare('SELECT id, titre, ordre, ouverture_page_id FROM regles_onglet ORDER BY ordre, id').all();
  const pages = new Map();
  for (const e of db.prepare('SELECT onglet_id, page_id FROM regles_onglet_entree WHERE page_id IS NOT NULL').all()) {
    (pages.get(e.onglet_id) ?? pages.set(e.onglet_id, new Set()).get(e.onglet_id)).add(e.page_id);
  }
  for (const o of onglets) {
    const siennes = pages.get(o.id);
    if (!siennes) defauts.push(`l’onglet « ${o.titre} » n’a plus aucune page (un onglet n’est jamais vide)`);
    else if (!siennes.has(o.ouverture_page_id)) defauts.push(`${o.ouverture_page_id} ouvre l’onglet « ${o.titre} » mais n’est pas dans son menu (la page d’ouverture est une page de l’onglet : changez l’ouverture dans la même écriture)`);
  }
  const memeOrdre = new Map();
  for (const o of onglets) (memeOrdre.get(o.ordre) ?? memeOrdre.set(o.ordre, []).get(o.ordre)).push(o.titre);
  for (const [ordre, titres] of memeOrdre) if (titres.length > 1) defauts.push(`les onglets « ${titres.join(' », « ')} » ont le même ordre (${ordre})`);
  const memeTitre = new Map();
  for (const o of onglets) (memeTitre.get(normalize(o.titre)) ?? memeTitre.set(normalize(o.titre), []).get(normalize(o.titre))).push(o.id);
  for (const ids of memeTitre.values()) if (ids.length > 1) defauts.push(`les onglets ${ids.join(', ')} ont le même titre`);
  return defauts;
}

/**
 * Le plan vivant des Règles et de la liste des races, pour la page en mode modification (GET /api/edition/plan/) :
 *   { onglets: [{ id, titre, ordre, ouverture, entrees: [{ id, sorte, rang, page_id, titre, libelle, adresse, protection, citations, supprimable }] }],
 *     races: { pures: [{ id, nom, rang_liste }], hybrides: [...] } }
 * Les onglets dans l'ordre (`ordre`, puis l'id), leurs entrées dans l'ordre du menu (`rang`, puis l'id). `sorte` : `page`, `lien` ou `bientot` (SORTES) ;
 * `titre` : celui de la page (null sinon) ; `libelle` : celui d'un lien ou d'une entrée « bientôt » (null pour une page) ; `adresse` : relative à la
 * racine du site (une page : /regles/<slug>/, lib/livres.mjs#adresseDuGuide). Pour une page : `protection` (lib/pages-protegees.mjs#raisonsDeProtection),
 * `citations` (lib/citations-db.mjs, celles des pages d'exemple comprises, marquées `exemple`) et `supprimable` (ni protection, ni citation qui bloque) ;
 * `null`, `null` et `false` pour un lien ou une entrée « bientôt ». Les races par groupe, dans l'ordre de la liste (lib/races-db.mjs#racesParNature).
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function planVivant(db) {
  const onglets = db.prepare('SELECT id, titre, ordre, ouverture_page_id FROM regles_onglet ORDER BY ordre, id').all();
  const toutes = db.prepare(`SELECT e.*, p.titre AS page_titre FROM regles_onglet_entree e LEFT JOIN page p ON p.id = e.page_id ORDER BY e.onglet_id, e.rang, e.id`).all();
  const ids = toutes.filter((e) => e.page_id !== null).map((e) => e.page_id);
  const segments = slugsDAdresse(db); // l'adresse d'aujourd'hui d'une page renommée (R316), lue en base
  const citations = citationsDesPages(db, ids, { sansSonMotCle: true });
  const propres = motsClesPropres(db, 'page', ids); // les textes qui citent le mot-clé d'une page la retiennent comme une citation (R309)
  return {
    onglets: onglets.map((o) => ({
      id: o.id,
      titre: o.titre,
      ordre: o.ordre,
      ouverture: o.ouverture_page_id,
      entrees: toutes.filter((e) => e.onglet_id === o.id).map((e) => {
        const sorte = sorteDe(e);
        const estPage = sorte === 'page';
        const protection = estPage ? raisonsDeProtection(db, e.page_id) : null;
        const cites = estPage ? citations.get(e.page_id) : null;
        const mentions = estPage ? propres.get(e.page_id)?.mentions ?? [] : [];
        return {
          id: e.id,
          sorte,
          rang: e.rang,
          page_id: e.page_id,
          titre: estPage ? e.page_titre : null,
          libelle: e.libelle,
          adresse: estPage ? adresseDuGuide(e.page_id, segments.get(e.page_id) ?? null) : e.adresse,
          protection,
          citations: estPage ? [...cites, ...mentions] : null,
          supprimable: estPage && !protection.length && !citationsBloquantes(cites).length && !mentions.length,
        };
      }),
    })),
    races: racesParNature(db),
  };
}
