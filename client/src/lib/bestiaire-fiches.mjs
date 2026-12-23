// Fiches d'espèce du tableau des monstres (demande du propriétaire, 2026-12-19 : « regrouper les fiches et pouvoir avoir 3 boutons pour changer la fiche
// d'une catégorie à l'autre » ; « dans le tableau, on a une ligne pour chaque espèce » ; « l'Ottar : choisir dans sa fiche parmi les différents Ottar ») :
// les lignes de lib/bestiaire-db.mjs#chargerMonstres (une par carte, une par espèce sans carte) regroupées par espèce, ou par groupe (les Ottar, décision R64).
// Une fiche a une sous-fiche par espèce (une seule hors groupe) ; les cartes d'une sous-fiche sont ses variantes, dans l'ordre du doc (au plus 3).
// Conception : docs/superpowers/specs/2026-12-19-bestiaire-fiche-par-espece-design.md. Module pur, sans dépendance navigateur ni Astro.

import { varianteParDefaut } from './bestiaire-filtres.mjs';

const slug = (id) => String(id).slice(String(id).indexOf('/') + 1);
const unique = (valeurs) => [...new Set(valeurs)];

/** Les fiches, dans l'ordre de leur première ligne (`ordre` : leur rang) : { id, ancre, nom, groupe, sousFiches: [{ espece, variantes, seule }], facettes, tri, ordre }. */
export function fichesDeMonstres(lignes) {
  const fiches = new Map();
  lignes.forEach((l) => {
    const g = l.espece.groupe;
    const id = g ? g.id : l.espece.id;
    let f = fiches.get(id);
    if (!f) {
      f = { id, ancre: `${g ? 'groupe' : 'espece'}-${slug(id)}`, nom: g ? g.nom : l.espece.nom, groupe: g ?? null, sousFiches: [], lignes: [], ordre: fiches.size };
      fiches.set(id, f);
    }
    let s = f.sousFiches.find((x) => x.espece.id === l.espece.id);
    if (!s) {
      s = { espece: l.espece, variantes: [], seule: null };
      f.sousFiches.push(s);
    }
    if (l.carte) s.variantes.push(l);
    else s.seule = l;
    f.lignes.push(l);
  });
  return [...fiches.values()].map(({ lignes: ls, ...f }) => {
    const facettes = {};
    for (const cle of ['espece', 'type', 'categorie', 'ep', 'lieu']) {
      const v = unique(ls.flatMap((l) => l.facettes?.[cle] ?? []));
      if (v.length) facettes[cle] = cle === 'ep' ? v.sort((a, b) => a - b) : v;
    }
    const avecCarte = ls.find((l) => l.carte);
    const indices = ls.map((l) => l.tri?.categorie).filter((n) => typeof n === 'number' && n >= 0);
    const eps = ls.map((l) => l.tri?.ep).filter((n) => typeof n === 'number');
    const tri = {
      espece: f.nom,
      type: avecCarte?.tri?.type ?? null,
      categorie: indices.length ? Math.min(...indices) : null,
      ep: eps.length ? Math.min(...eps) : null,
      lieu: ls[0].tri?.lieu ?? null,
    };
    return { ...f, facettes, tri };
  });
}

/** Ce qui compose une fiche (ses espèces et leurs cartes, dans l'ordre) : le service redonne une fiche dont l'empreinte a changé (serveur/edition-bestiaire.mjs). */
export const empreinteDeFiche = (fiche) => fiche.sousFiches.map((s) => [s.espece.id, ...s.variantes.map((v) => v.id)].join('|')).join('||');

/** La ligne montrée d'abord par une fiche : la carte par défaut de sa première espèce (lib/bestiaire-filtres.mjs#varianteParDefaut), sinon cette espèce sans carte. */
export function ligneParDefaut(fiche) {
  const s = fiche.sousFiches[0];
  const k = varianteParDefaut(s.variantes.map((v) => v.carte.categorie));
  return k === null ? s.seule : s.variantes[k];
}
