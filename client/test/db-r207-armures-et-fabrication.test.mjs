// Décision R207 du propriétaire (2026-11-07), points (1) E6 et (3) tests de fabrication, appliqués à la base par les migrations
// data/migrations/0105-r207-armures-boucliers-et-fabrication, 0108-r207-prix-des-armures et 0109-r207-panneau-des-batons (registres .json). Lecture
// seule de la base construite.
//   - (1) E6 : le type, l'AP, l'AM et le prix des armures de la grille et des boucliers se calculent d'après les matériaux. Ces colonnes, les prix des
//     matériaux et les coûts de fabrication se modifient sur le site de dev, source de ce qu'il modifie : les formules se vérifient sur toute la grille
//     dans l'état des migrations (baseDImport({ garder: lotsAvant('0108') }), skill tests-conventions), leurs nombres lus dans la base (10 RO de
//     « Armure Complète », prix de chaque forme de bouclier par classe, constante des 6 unités), jamais écrits ici. Le terme de fabrication du
//     bouclier est bouclier_classe.prix (game-design, 2026-11-07 : RO par classe et par forme, R49, R79) ; « 250 RF / Classe » d'armure_emplacement
//     n'en est qu'une autre écriture, égale à l'import.
//   - (3) les 42 recettes de bâton magique en Perception + Volonté : recette n'est écrite ni par lib/edition-modele.mjs ni par le service, ses valeurs
//     se lisent telles quelles sur l'état courant ; les panneaux « Armes » et « Bâtons magiques » (0109) et les corps des pages se lisent dans l'état
//     de la migration.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { colonnesDeLArmure, coutDeLaPiece } from '../src/lib/armure-champs.mjs';
import { chargerArmures } from '../src/lib/armures-db.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { baseDImport, lotsAvant } from './aide-base-d-import.mjs';

const db = ouvrirBase({ sansExemples: false });
const APRES = { garder: lotsAvant('0108') };
const apresLa0108 = () => baseDImport(APRES);
const POIDS = { Léger: 1, Intermédiaire: 2, Lourd: 3 };
const arrondi = (n) => Math.round(n * 100) / 100;
const somme = (a, b) => (a ?? 0) + (b ?? 0) || null;

/** Les nombres des formules E6, lus dans la base : fabrication de l'armure complète et du bouclier par classe (RO), unités de chaque matériau. */
function nombresDesFormules(base) {
  const piece = (id) => base.prepare('SELECT cout_brut FROM armure_emplacement WHERE id = ?').get(id).cout_brut;
  const parClasse = /(\d[\d\s  ]*)\s*RF\s*\/\s*Classe/i.exec(piece('bouclier'));
  assert.ok(parClasse, 'le coût de fabrication du bouclier s’écrit « N RF / Classe »');
  return {
    armure: coutDeLaPiece(piece('armure-complete')) / 100,
    bouclierParClasse: Number(parClasse[1].replace(/[\s  ]/g, '')) / 100,
    unites: base.prepare("SELECT valeur FROM constante_equipement WHERE id = 'armure.unites_par_materiau'").get().valeur,
  };
}

/** Les armures de la grille avec leurs valeurs calculées (E6). */
function grille(base) {
  const n = nombresDesFormules(base);
  const prix = (id) => base.prepare('SELECT prix_rf FROM ressource WHERE id = ?').get(id).prix_rf / 100;
  const mat = (id) => base.prepare('SELECT m.*, t.type FROM materiau_armure m JOIN materiau t ON t.ressource_id = m.ressource_id WHERE m.ressource_id = ?').get(id);
  return base.prepare("SELECT * FROM armure WHERE sorte = 'combinaison' ORDER BY ordre").all().map((a) => {
    const [m1, m2] = [mat(a.materiau_ligne_id), mat(a.materiau_colonne_id)];
    return {
      a,
      type: POIDS[m1.type] >= POIDS[m2.type] ? m1.type : m2.type,
      ap: somme(m1.ap, m2.ap),
      am: somme(m1.am, m2.am),
      prix: arrondi(n.armure + n.unites * (prix(a.materiau_ligne_id) + prix(a.materiau_colonne_id))),
    };
  });
}

/** Les boucliers avec leurs valeurs calculées (E6). */
function boucliers(base) {
  return base.prepare(`SELECT b.*, c.classe, c.prix AS prix_forme, m.ap AS m_ap, m.am AS m_am, r.prix_rf FROM bouclier b JOIN bouclier_classe c ON c.id = b.classe_id
    JOIN materiau_bouclier m ON m.ressource_id = b.materiau_id JOIN ressource r ON r.id = b.materiau_id ORDER BY b.id`).all().map((b) => ({
    b,
    ap: b.m_ap === null ? null : b.classe * b.m_ap,
    am: b.m_am === null ? null : b.classe * b.m_am,
    prix: arrondi(b.classe * (b.prix_rf / 100) + b.prix_forme),
  }));
}

test('R207 (1) E6 : les nombres des formules sont des données (10 RO, 2,5 RO par classe, 6 unités), la constante est celle de la page', () => {
  const n = nombresDesFormules(apresLa0108());
  assert.equal(n.armure, 10, '« Armure Complète » : 10 RO (R93)');
  assert.equal(n.bouclierParClasse, 2.5, '« Coût (RO) : 2,5 / Classe »');
  // constante_equipement n'est écrite ni par lib/edition-modele.mjs ni par le service : sa valeur se lit telle quelle (6 : R93) ; la page la reçoit de
  // la base (lib/armures-db.mjs#chargerArmures, `unitesParMateriau`), jamais du code
  const c = db.prepare("SELECT * FROM constante_equipement WHERE id = 'armure.unites_par_materiau'").get();
  assert.deepEqual([c.valeur, c.unite, c.page_id], [6, 'unites', 'ressources/armures']);
  assert.equal(chargerArmures(db).unitesParMateriau, c.valeur);
  assert.match(c.source_ref, /R93/);
  assert.match(c.source_ref, /R207/);
  // le coût du bouclier par classe est aussi le prix de chaque forme (« Prix : 2,5 » … « 12,5 »)
  for (const f of apresLa0108().prepare('SELECT classe, prix FROM bouclier_classe').all()) assert.equal(f.prix, f.classe * n.bouclierParClasse);
});

test('R207 (1) E6 : sur toute la grille (231 armures), type = le plus lourd des deux matériaux, AP et AM = leur somme', () => {
  const g = grille(apresLa0108());
  assert.equal(g.length, 231);
  for (const x of g) assert.deepEqual([x.a.type, x.a.ap, x.a.am], [x.type, x.ap, x.am], x.a.id);
});

test('R207 (1) E6 : le prix de chaque armure de la grille (231) est le prix calculé, et son prix écrit se lit en ce prix', () => {
  for (const x of grille(apresLa0108())) {
    assert.equal(x.a.prix, x.prix, x.a.id);
    assert.equal(colonnesDeLArmure(x.a).prix, x.prix, `${x.a.id} : prix_brut`);
  }
});

test('R207 (1) E6 : les 100 boucliers, AP et AM = classe x ceux du matériau, prix = classe x prix du matériau + prix de la forme', () => {
  const b = boucliers(apresLa0108());
  assert.equal(b.length, 100);
  for (const x of b) assert.deepEqual([x.b.ap, x.b.am, x.b.prix], [x.ap, x.am, x.prix], x.b.id);
});
