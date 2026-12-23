// Champs d'une classe et d'un don (lib/classe-champs.mjs) : les découpages que l'édition du site de dev applique quand un champ change doivent
// redonner, sur toutes les classes et tous les dons de la base (39 et 660 à l'import), exactement les lignes en place.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { historiqueSite } from '../src/lib/historique-site.mjs';
import { idDuProtege } from '../src/lib/mots-cles-proteges.mjs';
import {
  analyserTypeDeDon, decouperInventaire, decouperMaitriseArme, decouperMaitriseArmure, MOT_CLE_DE_CATEGORIE,
} from '../src/lib/classe-champs.mjs';

const db = ouvrirBase({ sansExemples: false });
// 0168 (R366) : les textes de départ se lisent sur la vue, rendus des lignes typées (seules stockées)
const classes = db.prepare('SELECT c.*, d.maitrise_arme, d.maitrise_armure, d.inventaire_depart, d.bouclier_classe_max FROM classe c JOIN v_classe_depart d ON d.classe_id = c.id ORDER BY c.id').all();
const objets = db.prepare('SELECT id, nom_cle FROM objet_depart').all();
const sans = (l, ...colonnes) => l.map((x) => Object.fromEntries(Object.entries(x).filter(([c]) => !colonnes.includes(c))));

test('41 classes, 694 dons à l’import (le site peut en créer : les contrôles suivants portent sur toutes les lignes en place)', () => {
  const historique = historiqueSite(db);
  assert.equal(historique.effectifDImport('classe'), 41);
  assert.equal(historique.effectifDImport('capacite'), 694);
});

test('maîtrise des armes : classe_maitrise_arme ligne pour ligne', () => {
  const enPlace = db.prepare('SELECT * FROM classe_maitrise_arme WHERE classe_id = ? ORDER BY rang');
  // les familles qu'une ligne cite (arme_famille_id, sauf_arme_famille_id : 0168) s'ajoutent par lib/maitrise-arme.mjs#avecLesFamilles ; le texte découpé n'en porte pas
  for (const c of classes) assert.deepEqual(decouperMaitriseArme(c.maitrise_arme), sans(enPlace.all(c.id), 'classe_id', 'origine', 'source_ref', 'arme_famille_id', 'sauf_arme_famille_id'), c.id);
});

test('maîtrise des armures : classe_maitrise_armure ligne pour ligne, et le plafond de bouclier de la vue', () => {
  const enPlace = db.prepare('SELECT * FROM classe_maitrise_armure WHERE classe_id = ? ORDER BY rang');
  for (const c of classes) {
    const lignes = decouperMaitriseArmure(c.maitrise_armure);
    assert.deepEqual(lignes, sans(enPlace.all(c.id), 'classe_id', 'origine', 'source_ref'), c.id);
    const bornes = lignes.map((l) => l.classe_max).filter((n) => n !== null);
    assert.equal(bornes.length ? Math.max(...bornes) : null, c.bouclier_classe_max, c.id); // la vue : la plus haute classe de bouclier des lignes
  }
});

test('inventaire de départ : classe_objet_depart, objet du glossaire compris', () => {
  const enPlace = db.prepare('SELECT rang, option, texte, objet_depart_id FROM classe_objet_depart WHERE classe_id = ? ORDER BY rang, option');
  for (const c of classes) {
    const enBase = enPlace.all(c.id).map((l) => ({ ...l }));
    const decoupe = decouperInventaire(c.inventaire_depart, objets);
    // R376 : un lien posé par décision (une corde de 5 m est la « Corde (5-10m) ») ne se déduit pas du texte ; il reste sur sa ligne, que le découpage
    // ne relie à rien. Tout autre lien se déduit du texte, à l'identique.
    const attendu = decoupe.map((l, i) => (l.objet_depart_id === null && enBase[i]?.objet_depart_id ? { ...l, objet_depart_id: enBase[i].objet_depart_id } : l));
    assert.deepEqual(attendu, enBase, c.id);
  }
});

test('type d’un don : type et limite de capacite pour les 694 dons', () => {
  for (const k of db.prepare('SELECT id, type_brut, type, limite_nombre, limite_periode FROM capacite').all()) {
    if (k.type_brut === null) continue;
    assert.deepEqual(analyserTypeDeDon(k.type_brut), { type: k.type, limite_nombre: k.limite_nombre, limite_periode: k.limite_periode }, `${k.id} : ${k.type_brut}`);
  }
});

test('mot-clé de page de chaque catégorie : celui des classes en place', () => {
  for (const c of classes) {
    // par son id (décision R195 : son libellé se modifie sur le site de dev) : l'id entier du mot-clé protégé que nomme la catégorie (migration 0113,
    // lib/mots-cles-proteges.mjs#idDuProtege)
    const tag = db.prepare('SELECT tag_id FROM page_tag WHERE page_id = ? AND ordre = 1').get(c.id)?.tag_id;
    assert.equal(idDuProtege(MOT_CLE_DE_CATEGORIE[c.categorie_id]), tag, c.id);
  }
});
