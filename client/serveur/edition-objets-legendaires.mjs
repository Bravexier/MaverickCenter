// Les objets légendaires (R523, tables objet_legendaire*) sur le site de dev : un objet et ses formes se créent et se suppriment, ses magies se choisissent.
// La création écrit ce qu'ont les autres objets : sa page du Codex (lore « À compléter. »), son mot-clé de la catégorie « Objet légendaire », la ligne
// objet_legendaire, ses magies et son bloc de rang 1 ; rien n'est rempli à la place du Créateur. La suppression de l'objet est celle de sa page avec ce qui
// en dépend (R424 : edition-suppression-page.mjs ; les fiches perdent l'arme, avec une note datée).
//
// Chaque écriture passe par le journal (`ctx.w`) : rejeu et annulation comme les autres créations.
import { categorieDuType } from '../src/lib/mots-cles-ancrage.mjs';
import { adresseDeLaPage } from '../src/lib/adresses-db.mjs';
import { normalize } from '../src/lib/text.mjs';
import { cleDe, lireLigne } from './edition-journal.mjs';
import { planDeLaPage } from './edition-suppression-page.mjs';

/** Le libellé de la catégorie de mots-clés des objets légendaires (`categorie_mot_cle`, même renommée au Glossaire : categorieDuType). */
const CATEGORIE_DU_MOT_CLE = 'Objet légendaire';

/** Les colonnes du bloc de rang 1 que la création peut recevoir (les champs d'ENTITES.objet_legendaire qui ne sont ni le nom, ni la catégorie, ni les magies). */
const colonnesDuBloc = (valeurs) => Object.fromEntries(Object.entries(valeurs).filter(([c]) => !['nom', 'categorie', 'magies'].includes(c)));

export function domainesDesObjetsLegendaires({ refus, ErreurEdition, creerPage, ANCRAGE, SUPPRESSION_DE_PAGE, A_COMPLETER, rangLibre }) {
  function verifierLaFamille(db, familleId) {
    if (familleId != null && !db.prepare('SELECT 1 FROM arme_famille WHERE id = ?').get(familleId)) {
      throw refus(`Bloc d’objet légendaire : « Famille d’armes » : famille d’armes inconnue (${familleId})`);
    }
  }

  function verifierLesMagies(db, magies) {
    const inconnues = magies.filter((id) => !db.prepare('SELECT 1 FROM magie WHERE id = ?').get(id));
    if (inconnues.length) throw refus(`Objet légendaire : « Magies » : magie inconnue (${inconnues.join(', ')})`);
  }

  /** Les magies de l'objet, dans l'ordre donné : rien si elles n'ont pas changé, sinon les lignes sont retirées puis réécrites (un échange de rangs rompt UNIQUE). */
  function ecrireLesMagies(ctx, pageId, magies) {
    const { db, w } = ctx;
    verifierLesMagies(db, magies);
    const enPlace = db.prepare('SELECT * FROM objet_legendaire_magie WHERE page_id = ? ORDER BY rang').all(pageId);
    if (JSON.stringify(enPlace.map((l) => l.magie_id)) === JSON.stringify(magies)) return;
    for (const l of enPlace) w.supprimer('objet_legendaire_magie', cleDe(db, 'objet_legendaire_magie', l));
    magies.forEach((magie, i) => w.inserer('objet_legendaire_magie', { page_id: pageId, rang: i + 1, magie_id: magie }));
  }

  const objet = {
    deriver(ctx, avant, apres, annexes = null) {
      if (annexes?.magies !== undefined) ecrireLesMagies(ctx, avant.page_id, annexes.magies);
    },
    creer(ctx, valeurs) {
      const { db, w } = ctx;
      const categorie = categorieDuType(db, CATEGORIE_DU_MOT_CLE);
      if (categorie === null) throw new ErreurEdition(409, `La catégorie de mots-clés « ${CATEGORIE_DU_MOT_CLE} » manque à la base : rien n’est créé.`);
      const magies = valeurs.magies ?? [];
      verifierLesMagies(db, magies);
      const bloc = colonnesDuBloc(valeurs);
      verifierLaFamille(db, bloc.famille_id);
      const id = creerPage(ctx, { type: 'lore', slug: normalize(valeurs.nom), titre: valeurs.nom, corps: `${A_COMPLETER}\n`, motsCles: ['codex'], motCle: null });
      // son mot-clé (R309), au nom de sa page ; un homonyme que la règle ne distingue pas refuse toute la création (409)
      ANCRAGE.ancrerNouveau(ctx, { table: 'page', id, libelle: valeurs.nom, url: adresseDeLaPage(id, null), type: categorie });
      w.inserer('objet_legendaire', { page_id: id, categorie: valeurs.categorie });
      ecrireLesMagies(ctx, id, magies);
      w.inserer('objet_legendaire_bloc', { page_id: id, rang: 1, ...bloc });
      return { id, resume: `Objet légendaire créé : ${valeurs.nom}` };
    },
    supprimer(ctx, cle) {
      const { db } = ctx;
      const pageId = typeof cle?.page_id === 'string' ? cle.page_id : null;
      if (pageId === null || !lireLigne(db, 'objet_legendaire', { page_id: pageId })) throw new ErreurEdition(404, `Objet légendaire introuvable : ${cle?.page_id}`);
      const titre = lireLigne(db, 'page', { id: pageId }).titre;
      const plan = planDeLaPage(db, pageId);
      const refusDuPlan = SUPPRESSION_DE_PAGE.refusDuPlan(db, plan, { gel: ctx.gel !== false });
      if (refusDuPlan) throw refusDuPlan;
      SUPPRESSION_DE_PAGE.executerLePlan(ctx, plan);
      return { id: pageId, resume: `Objet légendaire supprimé : ${titre}` };
    },
  };

  const bloc = {
    // le titre d'un bloc (migration 0203) : le bloc de rang 1 est l'objet lui-même, sans titre ; les suivants en ont un
    colonnes(ctx, ligne, valeurs) {
      verifierLaFamille(ctx.db, valeurs.famille_id);
      if (!Object.hasOwn(valeurs, 'titre')) return {};
      if (ligne.rang === 1 && valeurs.titre !== null) throw refus('Bloc d’objet légendaire : le premier bloc est l’objet lui-même, il n’a pas de « Titre ».');
      if (ligne.rang > 1 && valeurs.titre === null) throw refus('Bloc d’objet légendaire : « Titre » : valeur obligatoire');
      return {};
    },
    creer(ctx, valeurs) {
      const { db, w } = ctx;
      const { page_id: pageId, titre } = valeurs;
      if (!lireLigne(db, 'objet_legendaire', { page_id: pageId })) throw new ErreurEdition(404, `Objet légendaire introuvable : ${pageId}`);
      // des fiches citent une forme par son rang (R524), celles de la production comprises : le rang d'une forme supprimée n'est jamais redonné
      // (rangLibre : blocs en place et journal) ; les fiches d'ici couvrent une forme retirée par une livraison, absente du journal
      const cite = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'personnage_arme'").get()
        ? db.prepare('SELECT max(objet_legendaire_rang) AS r FROM personnage_arme WHERE objet_legendaire_id = ?').get(pageId).r ?? 0 : 0;
      const rang = Math.max(rangLibre(db, 'objet_legendaire_bloc', 'page_id', pageId), cite + 1, 2);
      w.inserer('objet_legendaire_bloc', { page_id: pageId, rang, titre });
      return { id: `${pageId}#${rang}`, resume: `Forme ajoutée : ${titre}` };
    },
    supprimer(ctx, cle) {
      const { db, w } = ctx;
      const ligne = typeof cle?.page_id === 'string' && Number.isInteger(cle?.rang) ? lireLigne(db, 'objet_legendaire_bloc', { page_id: cle.page_id, rang: cle.rang }) : null;
      if (!ligne) throw new ErreurEdition(404, `Forme introuvable : ${cle?.page_id} (rang ${cle?.rang})`);
      if (ligne.rang === 1) throw new ErreurEdition(409, 'Le premier bloc est l’objet lui-même : il ne se supprime pas seul (supprimez l’objet).');
      w.supprimer('objet_legendaire_bloc', { page_id: ligne.page_id, rang: ligne.rang });
      return { id: `${ligne.page_id}#${ligne.rang}`, resume: `Forme supprimée : ${ligne.titre}` };
    },
  };

  return { objet_legendaire: objet, objet_legendaire_bloc: bloc };
}
