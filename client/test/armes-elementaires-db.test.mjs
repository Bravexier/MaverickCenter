// Les armes élémentaires de la page des armes (décision R401, migration 0165, qui remplace R167 côté armes ; lib/armes-db.mjs#chargerArmes) : 42 armes, 3 par
// magie (sans Potentiel Illimité), chacune issue d'une arme de base et rangée avec sa famille ; le dé et la portée de l'arme de base (la portée du tableau
// quand elle y est écrite), les types de dégâts du tableau, les compétences au choix, la gemme de leur magie ; le coût élémentaire tiré des mêmes lignes d'amélioration que le coût matériel, cumulé du 0 au +N (« Chaque cout est cumulatif passer du 0
// au 2 demande 1+2 = 3 gemmes communes ») ; la solidité de base. Tout est lu dans la base : le rendu (tech-front) n'y ajoute rien.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { mainsDUneArmeElementaire } from '../src/lib/arme-champs.mjs';
import { QUALITES_DES_GEMMES, chargerArmes, coutsElementairesCumules } from '../src/lib/armes-db.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { poserDesArmesElementaires } from './aide-armes-elementaires.mjs';
import { copieDEssai } from './aide-contenu-fourni.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const db = ouvrirBase({ sansExemples: false });
const armes = chargerArmes(db);
const historique = historiqueSite(db);

// les 42 armes du tableau sont déposées par un lot du site de dev (R401) : l'état d'import n'en a pas, la copie d'essai pose les siennes
const dossier = dossierTemporaire('armes-elementaires-db');
let posees;
const chemin = copieDEssai(dossier, (copie) => { posees = poserDesArmesElementaires(copie); });
const copie = new DatabaseSync(chemin, { readOnly: true });
after(() => copie.close());
const pageAvecArmes = chargerArmes(copie);

test('R401 : chaque arme élémentaire est rangée avec la famille de son arme de base, dans l’ordre du tableau ; trois par magie, pas de Potentiel Illimité', () => {
  const rangees = pageAvecArmes.familles.flatMap((f) => f.armes_elementaires.map((e) => ({ e, famille: f })));
  assert.equal(rangees.length, posees.length, 'chacune est rangée une fois');
  for (const { e, famille } of rangees) {
    assert.ok(famille.armes.some((a) => a.id === e.arme_id), `${e.id} : avec la famille de son arme de base`);
    assert.equal(e.arme_nom, famille.armes.find((a) => a.id === e.arme_id).nom);
  }
  // l'ordre de chaque famille est celui de arme_elementaire.ordre
  for (const f of pageAvecArmes.familles) {
    const ordre = copie.prepare('SELECT e.id FROM arme_elementaire e JOIN arme a ON a.id = e.arme_id WHERE a.famille_id = ? ORDER BY e.ordre').all(f.id).map((r) => r.id);
    assert.deepEqual(f.armes_elementaires.map((e) => e.id), ordre, `${f.id} : l’ordre de arme_elementaire.ordre`);
  }
  const parMagie = new Map();
  for (const { e } of rangees) parMagie.set(e.magie_id, (parMagie.get(e.magie_id) ?? 0) + 1);
  assert.ok([...parMagie.values()].every((n) => n === 3), 'trois armes élémentaires par magie');
  assert.ok(!parMagie.has('magies/potentiel-illimite'));
  // plus de type élémentaire par famille (R401)
  assert.ok(pageAvecArmes.familles.every((f) => !('type_elementaire' in f) && !('type_elementaire_id' in f)));
  // ARME DE MONSTRES n'est pas sur la page (R45)
  assert.ok(!pageAvecArmes.familles.some((f) => f.id === 'arme-de-monstres'));
  // sans arme élémentaire dans la base, chaque famille en a une liste vide
  assert.ok(armes.familles.every((f) => Array.isArray(f.armes_elementaires)));
});

test('R401 : une arme élémentaire porte sa magie, son arme de base (dé, portée), son bonus, ses types de dégâts, ses compétences, sa capacité telle qu’écrite et la gemme de sa magie', () => {
  const gemmes = new Map(copie.prepare('SELECT g.magie_id, g.ressource_id, r.nom FROM gemme g JOIN ressource r ON r.id = g.ressource_id').all().map((g) => [g.magie_id, { id: g.ressource_id, nom: g.nom }]));
  const lue = (id) => copie.prepare(`SELECT e.*, m.nom AS magie, m.ordre AS magie_ordre, a.nom AS arme_nom, a.type_id, a.mains AS mains_de_base, COALESCE(a.de, t.de) AS de, t.de_regle, a.portee_min AS base_min, a.portee_max AS base_max, t.portee_min AS type_min, t.portee_max AS type_max
    FROM arme_elementaire e JOIN magie m ON m.id = e.magie_id JOIN arme a ON a.id = e.arme_id JOIN arme_type t ON t.id = a.type_id WHERE e.id = ?`).get(id);
  const competences = (type) => copie.prepare(`SELECT c.competence_id FROM arme_elementaire_type_competence c JOIN competence k ON k.id = c.competence_id
    WHERE c.type_id = ? ORDER BY k.ordre`).all(type).map((r) => r.competence_id);
  let ecrites = 0;
  let deBase = 0;
  for (const f of pageAvecArmes.familles) {
    for (const e of f.armes_elementaires) {
      const l = lue(e.id);
      // la portée : celle du tableau si elle y est écrite, sinon celle de l'arme de base (écrite sur l'arme, sinon celle de son type)
      const portee = l.portee_min !== null ? [l.portee_min, l.portee_max] : l.base_min !== null ? [l.base_min, l.base_max] : [l.type_min, l.type_max];
      assert.deepEqual(e, {
        id: l.id, nom: l.nom, arme_id: l.arme_id, arme_nom: l.arme_nom, magie_id: l.magie_id, magie: l.magie, magie_ordre: l.magie_ordre, bonus_degats: l.bonus_degats,
        mains: mainsDUneArmeElementaire({ deux_mains: l.deux_mains === 1, famille_id: f.id, mains_de_base: l.mains_de_base }),
        effet: l.effet_brut, capacite_nom: l.capacite_nom, capacite_mode: l.capacite_mode, capacite_texte: l.capacite_texte, remarque: l.remarque, de: l.de, de_regle: l.de_regle,
        portee_min: portee[0], portee_max: portee[1], portee_ecrite: l.portee_min !== null,
        types_degats: copie.prepare('SELECT type_degats FROM arme_elementaire_degats WHERE arme_elementaire_id = ? ORDER BY type_degats').all(l.id).map((r) => r.type_degats),
        competences: competences(l.type_id), gemme: gemmes.get(l.magie_id) ?? null,
      }, e.id);
      assert.ok(e.gemme, `${e.id} : la gemme de sa magie (« les gemmes sont celles de la magie »)`);
      assert.equal(e.de === null, e.de_regle !== null, 'un dé fixe, ou la règle écrite du pugilat (« selon la Force »)');
      if (e.portee_ecrite) ecrites += 1; else deBase += 1;
    }
  }
  assert.ok(ecrites > 0 && deBase > 0, 'les deux formes de portée');
  // la gemme du Sang et celle du Feu : celles de la table gemme (l'exemple de R167 : Grenat, Rubis), lues par id figé
  const sang = pageAvecArmes.familles.flatMap((f) => f.armes_elementaires).find((e) => e.magie_id === 'magies/magie-du-sang');
  const feu = pageAvecArmes.familles.flatMap((f) => f.armes_elementaires).find((e) => e.magie_id === 'magies/magie-du-feu');
  assert.equal(sang.gemme.id, 'ressources/baton-magique#gemme:grenat');
  assert.equal(feu.gemme.id, 'ressources/baton-magique#gemme:rubis');
  assert.equal(historique.valeurDImport('ressource', { id: 'ressources/baton-magique#gemme:grenat' }, 'nom'), 'Grenat');
});

test('R167 : un seul tableau d’amélioration pour les deux armes ; le coût élémentaire sort des mêmes lignes, cumulé du 0 au +N par qualité, jusqu’au total de l’onglet ; la solidité de base', () => {
  assert.deepEqual(armes.ameliorations.map((a) => a.niveau), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.ok(armes.ameliorations.every((a) => a.cible === 'arme' && a.cout_elementaire_brut), 'chaque niveau a son coût élémentaire');
  // le cumul, recalculé ici ligne à ligne
  assert.equal(armes.couts_elementaires.length, armes.ameliorations.length);
  for (const [i, c] of armes.couts_elementaires.entries()) {
    const faites = armes.ameliorations.slice(0, i + 1);
    const somme = (f) => faites.reduce((n, a) => n + f(a), 0);
    assert.deepEqual(c, {
      niveau: i + 1,
      gemmes: Object.fromEntries(QUALITES_DES_GEMMES.map((q) => [q, somme((a) => (a.cout_gemmes_qualite === q ? a.cout_gemmes : 0))])),
      pieces_elementaires: somme((a) => a.cout_pieces_elementaires ?? 0),
    }, `+${i + 1}`);
  }
  // l'exemple de la décision, sur les lignes telles qu'importées : « passer du 0 au 2 demande 1+2 = 3 gemmes communes »
  const importee = (n) => ({ niveau: n, ...Object.fromEntries(['cout_gemmes', 'cout_gemmes_qualite', 'cout_pieces_elementaires']
    .map((c) => [c, historique.valeurDImport('amelioration_equipement', { id: `ressources/armes#amelioration:arme:${n}` }, c)])) });
  assert.deepEqual(coutsElementairesCumules([importee(1), importee(2)])[1].gemmes, { commune: 3, raffinee: 0, parfaite: 0 });
  // le +10 cumule tout le tableau : le total calculé des niveaux de l'arme (R380 : v_amelioration_total ; la ligne TOTAL de l'onglet, Pièces élémentaires › B80:F80)
  const somme = db.prepare("SELECT gemmes_communes AS c, gemmes_raffinees AS r, gemmes_parfaites AS p, pieces_elementaires AS e FROM v_amelioration_total WHERE cible = 'arme'").get();
  assert.deepEqual(armes.couts_elementaires.at(-1), { niveau: 10, gemmes: { commune: somme.c ?? 0, raffinee: somme.r ?? 0, parfaite: somme.p ?? 0 }, pieces_elementaires: somme.e ?? 0 });
  // la solidité de base d'une arme élémentaire (« 4 crans + les crans de la ligne d'amélioration choisie »)
  assert.equal(armes.solidite_elementaire, db.prepare("SELECT valeur FROM regle_constante WHERE id = 'piece_elementaire.solidite_base'").get().valeur);
  // une liste dans le désordre se cumule dans l'ordre des niveaux ; une ligne sans gemme ni pièce n'ajoute rien
  assert.deepEqual(coutsElementairesCumules([{ niveau: 2, cout_gemmes: 2, cout_gemmes_qualite: 'raffinee' }, { niveau: 1, cout_gemmes: null, cout_gemmes_qualite: null }]),
    [{ niveau: 1, gemmes: { commune: 0, raffinee: 0, parfaite: 0 }, pieces_elementaires: 0 }, { niveau: 2, gemmes: { commune: 0, raffinee: 2, parfaite: 0 }, pieces_elementaires: 0 }]);
});
