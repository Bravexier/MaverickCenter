// Le tableau des compétences de la fiche, sa ligne de caractéristique (lot « fiche-caracs-competences ») : le nom d'une caractéristique ou d'une compétence
// comme un mot-clé du glossaire (migration 0142 ; lib/fiche-moteur.mjs#motCleDeLaFiche, que scripts/fiche.mjs#nomAffiche dessine par motCleAffiche), la piste du
// curseur (toujours de la base minimale à la base maximale, la partie hors des bornes de la race hachurée, la valeur rognée à [min, max]) et le chiffre final
// (base + magie innée, accessoire : R54). Rien ne se recalcule ici : tout vient de `calcul.caracs`. Le mot-clé se lit par l'id dans la base courante.
//   node --test test/fiche-caracs-competences.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { baseDansLesBornes, caracteristiquesDe, motCleDeLaFiche, pisteDeCaracteristique, valeurDeCaracteristique } from '../src/lib/fiche-moteur.mjs';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';
import { lireUnMotCle } from '../src/lib/mots-cles-db.mjs';

const db = ouvrirBase({ sansExemples: false });
const regles = JSON.parse(JSON.stringify(chargerReglesDeFiche(db)));
const script = readFileSync(new URL('../src/scripts/fiche.mjs', import.meta.url), 'utf8');
const nu = (nom) => ({ texte: nom, motCle: false, classe: null, infobulle: '' });

test('motCleDeLaFiche : chaque caractéristique et compétence liée rend son mot-clé (classe, libellé puis définition) ; sans lien, un texte simple', () => {
  for (const [table, famille] of [['caracteristique', 'caracteristiques'], ['competence', 'competences']]) {
    const lignes = db.prepare(`SELECT id, mot_cle_id FROM ${table} ORDER BY id`).all();
    assert.ok(lignes.length > 0, table);
    for (const l of lignes) {
      const r = motCleDeLaFiche(regles, famille, l.id, `nom-${l.id}`);
      if (l.mot_cle_id === null) { assert.deepEqual(r, nu(`nom-${l.id}`), `${l.id} sans mot-clé`); continue; }
      const m = lireUnMotCle(db, l.mot_cle_id);
      assert.equal(r.motCle, true, l.id);
      assert.equal(r.texte, `nom-${l.id}`, `${l.id} : le nom de la page, pas le libellé du mot-clé`);
      assert.equal(r.classe, regles.liens[famille][l.id].classe, `${l.id} : la classe de la palette`);
      assert.ok(r.classe === null || /^couleur-/.test(r.classe), `${l.id} : jamais une couleur écrite`);
      assert.ok(r.infobulle === '' || r.infobulle.startsWith(`${m.libelle}\n`), `${l.id} : libellé puis définition, ou rien`);
    }
  }
});

test('motCleDeLaFiche : décrit, non décrit, sans couleur, sans liens, famille inconnue ; rien n\'est deviné', () => {
  const liens = { caracteristiques: { f: { libelle: 'Force', description: ' Définition. ', classe: 'couleur-x', texte: null }, v: { libelle: 'Vide', description: '', classe: null, texte: null } },
    competences: { c: { libelle: 'Arc', description: 'D', classe: null, texte: null } } };
  assert.deepEqual(motCleDeLaFiche({ liens }, 'caracteristiques', 'f', 'Force'), { texte: 'Force', motCle: true, classe: 'couleur-x', infobulle: 'Force\nDéfinition.' });
  assert.deepEqual(motCleDeLaFiche({ liens }, 'caracteristiques', 'v', 'Vide'), { texte: 'Vide', motCle: true, classe: null, infobulle: '' }, 'gras sans bulle');
  assert.deepEqual(motCleDeLaFiche({ liens }, 'competences', 'c', 'Arc'), { texte: 'Arc', motCle: true, classe: null, infobulle: 'Arc\nD' });
  assert.deepEqual(motCleDeLaFiche({ liens }, 'competences', 'f', 'Force'), nu('Force'), 'une caractéristique n\'est pas une compétence');
  assert.deepEqual(motCleDeLaFiche({ liens }, 'caracteristiques', 'inconnue', 'X'), nu('X'));
  assert.deepEqual(motCleDeLaFiche({ liens: { caracteristiques: { f: null } } }, 'caracteristiques', 'f', 'F'), nu('F'), 'lien null');
  assert.deepEqual(motCleDeLaFiche({}, 'competences', 'c', 'Arc'), nu('Arc'), 'sans liens');
  assert.deepEqual(motCleDeLaFiche(undefined, 'competences', 'c', 'Arc'), nu('Arc'), 'sans règles');
  assert.deepEqual(motCleDeLaFiche({ liens }, 'degats', 'f', 'F'), nu('F'), 'famille inconnue');
  assert.equal(motCleDeLaFiche(regles, 'competences', 'inconnue').texte, 'inconnue', 'sans nom, l\'id');
});

test('piste du curseur : toujours de la base minimale à la base maximale ; la plage de la race en pourcentage, le reste hors bornes ; la valeur rognée', () => {
  const [bmin, bmax] = [regles.constantes['caracteristique.base_min'], regles.constantes['caracteristique.base_max']];
  assert.ok(bmin < bmax, 'bornes générales');
  for (const c of caracteristiquesDe(regles, { caracteristiques: [], race_id: null })) {
    const p = pisteDeCaracteristique(regles, c);
    assert.deepEqual([p.min, p.max], [bmin, bmax], `${c.id} : piste fixe`);
    assert.ok(p.bas >= 0 && p.haut <= 100 && p.bas <= p.haut, `${c.id} : ${p.bas} à ${p.haut}`);
  }
  assert.deepEqual(pisteDeCaracteristique(regles, { min: bmin, max: bmax }), { min: bmin, max: bmax, bas: 0, haut: 100 }, 'toute la piste');
  const milieu = pisteDeCaracteristique(regles, { min: bmin + 1, max: bmax - 1 });
  assert.ok(milieu.bas > 0 && milieu.haut < 100, 'une race plus étroite : des deux côtés hors bornes');
  assert.equal(baseDansLesBornes(0, 2, 3), 2, 'sous le minimum');
  assert.equal(baseDansLesBornes(4, 2, 3), 3, 'au-dessus du maximum');
  assert.equal(baseDansLesBornes(3, 2, 3), 3, 'dans les bornes : inchangée');
});

test('chiffre final : base + magie innée (colorée et cerclée), infobulle « base + bonus (magie innée) », accessoire (R54) en plus ; « — » sans base', () => {
  const c = (o) => ({ base: 4, bonus: 0, accessoire: 0, accessoireBrut: 0, valeur: 4, min: 1, max: 4, ...o });
  assert.deepEqual(valeurDeCaracteristique(c({ bonus: 1, valeur: 5 })), { texte: '5', magie: true, infobulle: '4 + 1 (magie innée)' });
  assert.deepEqual(valeurDeCaracteristique(c()), { texte: '4', magie: false, infobulle: '' }, 'sans magie ni accessoire : pas de bulle');
  const acc = valeurDeCaracteristique(c({ base: 2, accessoire: 1, accessoireBrut: 1, valeur: 3 }));
  assert.deepEqual([acc.texte, acc.magie, acc.infobulle], ['3', false, '+1 (accessoire)']);
  const rogne = valeurDeCaracteristique(c({ base: 3, bonus: 1, accessoire: 0, accessoireBrut: 1, valeur: 4 }), 4);
  assert.match(rogne.infobulle, /^3 \+ 1 \(magie innée\)\nAccessoire : \+1, rogné à 4/);
  assert.deepEqual(valeurDeCaracteristique(c({ base: null, valeur: 0 })), { texte: '—', magie: false, infobulle: '' });
  // le texte est `valeur` du moteur, rien de recalculé : la Volonté de base 4 avec la magie innée vaut base + le bonus de la règle
  const k = regles.caracteristiques[0].id;
  const fiche = { race_id: null, magie_innee_id: null, caracteristiques: [{ caracteristique_id: k, base: 2, croix: 0 }] };
  const sans = caracteristiquesDe(regles, fiche).find((x) => x.id === k);
  assert.equal(valeurDeCaracteristique(sans).texte, String(sans.valeur));
});

test('la page (src/scripts/fiche.mjs, lue comme un texte) : le bloc `#caracs` et les anciens titres ont disparu ; la ligne de caractéristique et ses cases de croix', () => {
  assert.doesNotMatch(script, /\$\('caracs'\)|'Points répartis'|'Points naturels'/);
  assert.match(script, /etatBudget\(\$\('budget-caracs'\)[^\n]*'Caractéristiques'\)/);
  assert.match(script, /etatBudget\(\$\('budget-competences'\)[^\n]*'Compétences naturelles'\)/);
  const entete = /function enteteDeCaracteristique\([\s\S]*?\n}\n/.exec(script)?.[0] ?? '';
  assert.ok(entete, 'enteteDeCaracteristique');
  assert.match(entete, /baseDansLesBornes\(/, 'le curseur se rogne à la borne de la race');
  assert.match(entete, /1ʳᵉ croix : −20 % aux compétences/);
  assert.match(entete, /2ᵉ croix : compétences inutilisables/);
  assert.match(entete, /ev\.target\.checked \? n : n - 1/, 'la logique de croix d\'avant');
  assert.doesNotMatch(entete, /'Croix'/, 'sans le mot « Croix »');
  assert.doesNotMatch(entete, /tick|graduation|crans/i, 'aucune graduation');
  assert.match(entete, /poserTeinte\(valeur,/, 'la couleur de la magie innée par sa classe de la palette');
  const page = readFileSync(new URL('../src/pages/fiche/index.astro', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /id="caracs"/);
  assert.match(page, /id="budget-caracs"[\s\S]*id="budget-competences"/, 'caractéristiques à gauche, compétences à droite');
});
