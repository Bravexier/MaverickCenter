// Niveaux de maîtrise (NM) des sorts, sur les VRAIES données : migration 0004-bonus-maitrise (colonne `sort.bonus_maitrise`, table `sort_bonus_maitrise`, mode séparé du type,
// vue `v_sort_bonus_au_nm`). Les fonctions pures sont testées dans sort-maitrise.test.mjs.
//
// Trois garanties : (1) rien n'est inventé : chaque ligne recopie une expression exacte de la cellule du sort ; (2) rien n'est oublié : chaque mention de NM écrite dans une des sept colonnes
// de texte est couverte par une ligne ; (3) les représentations d'une même donnée (colonne, lignes typées, vue SQL, fonction JavaScript) se disent la même chose.
// Le site de dev est la source des sorts qu'il modifie (décision du propriétaire) : les effectifs et les cas cités de la migration se lisent sur les lignes
// d'avant ses modifications (historique_modification, lib/historique-site.mjs) ; l'état courant est contrôlé par les garanties (1) à (3).
// La migration 0117 (Magie V10, R237) a réécrit, créé ou supprimé des sorts : leurs lignes ne sont plus celles de la 0004. Les effectifs et les cas
// de la 0004 se lisent donc dans son registre (fichier figé), et l'état d'import est comparé au registre sur les sorts que la 0117 n'a pas touchés
// (test/aide-migration-0117.mjs, lu dans le SQL de la migration, sans liste écrite à la main).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { texteSansBalises } from '../src/lib/mots-cles-balises.mjs';
import { chargerMagies } from '../src/lib/magies-db.mjs';
import { COLONNES_CALCULEES } from '../src/lib/ressources.mjs';
import { coutDeSort, valeurDeSort } from '../src/lib/sort-format.mjs';
import { applications, marquerBonus, ORDRE_CHAMPS_NM, sansBonus, texteDeBonus, valeurAuNm } from '../src/lib/sort-maitrise.mjs';

const db = ouvrirBase({ sansExemples: false });
const magies = chargerMagies(db);
const COLONNE = { type: 'type_brut', cout: 'cout_brut', portee: 'portee_brut', zone: 'zone_brut', dsb: 'dsb_brut', effets: 'effets', remarque: 'remarque' };
// les cases telles qu'elles se lisent : sans les balises du glossaire (le découpage les lit ainsi, lib/sort-analyse.mjs#bonusDeMaitrise)
const sorts = new Map(db.prepare('SELECT * FROM sort').all().map((s) => [s.id, Object.fromEntries(Object.entries(s).map(([c, v]) => [c, texteSansBalises(v)]))]));
const lignes = db.prepare('SELECT * FROM sort_bonus_maitrise ORDER BY sort_id, champ, rang').all();
const slug = (id) => id.split('#sort:')[1];
const bonusDe = (id) => magies.sorts.get(`magies/${id}`)?.bonus ?? magies.sorts.get(id).bonus;
// mention de NM : « NM », « 3NM », « 3 NM », « niveau(x) de maîtrise », « Maîtrise »
const MENTION = /(?<![A-Za-zÀ-ÿ])NM(?![A-Za-zÀ-ÿ])|[Mm]aîtrise/g;
const occurrences = (texte, sous) => {
  const o = [];
  for (let i = texte.indexOf(sous); i >= 0; i = texte.indexOf(sous, i + 1)) o.push(i);
  return o;
};

test('toute mention de NM écrite dans une des sept colonnes de texte est couverte par une ligne (rien n’est oublié)', () => {
  let mentions = 0;
  for (const s of sorts.values()) {
    for (const champ of ORDRE_CHAMPS_NM) {
      const cellule = s[COLONNE[champ]];
      if (!cellule) continue;
      const plages = lignes.filter((l) => l.sort_id === s.id && l.champ === champ).flatMap((l) => occurrences(cellule, l.contexte).map((i) => [i, i + l.contexte.length]));
      for (const m of cellule.matchAll(MENTION)) {
        mentions += 1;
        assert.ok(plages.some(([a, b]) => m.index >= a && m.index < b), `${slug(s.id)} ${champ} : « ${m[0]} » n’a pas de ligne`);
      }
    }
  }
  assert.equal(mentions, lignes.length, 'une mention par ligne dans les données actuelles');
});

test('« Bonus Maîtrise » (sort.bonus_maitrise, calculée par l’API depuis la 0177) est la recopie des lignes typées : une ligne « <Colonne> : <passage> » par bonus, dans l’ordre de lecture', () => {
  for (const s of magies.sorts.values()) {
    const ligne = db.prepare(`SELECT ${COLONNES_CALCULEES.sort.bonus_maitrise.sql} AS v FROM sort t WHERE t.id = ?`).get(s.id).v; // calculée depuis la 0177
    assert.equal(ligne, texteDeBonus(s.bonus), `${s.slug}`);
    assert.equal(s.bonus.length === 0, ligne === null);
    // dans l'ordre de lecture : colonnes du tableau puis position dans la cellule
    const cles = s.bonus.map((b) => ORDRE_CHAMPS_NM.indexOf(b.champ) * 100 + b.rang);
    assert.deepEqual(cles, [...cles].sort((a, b) => a - b), s.slug);
  }
});

test('la vue v_sort_bonus_au_nm et la fonction applications() disent la même chose pour tous les bonus (352 à l’import) à 0, 1, 2 et 3 NM', () => {
  const vue = db.prepare('SELECT sort_id, nm, champ, rang, applications FROM v_sort_bonus_au_nm').all();
  assert.equal(vue.length, lignes.length * 4);
  const lignesParCle = new Map(magies.sorts.size ? [...magies.sorts.values()].flatMap((s) => s.bonus.map((b) => [`${s.id}|${b.champ}|${b.rang}`, b])) : []);
  for (const v of vue) {
    const b = lignesParCle.get(`${v.sort_id}|${v.champ}|${v.rang}`);
    assert.equal(v.applications, applications(b, v.nm), `${slug(v.sort_id)} ${v.champ} « ${b.texteBrut} » à ${v.nm} NM`);
  }
});

test('valeur de base : une fois l’expression de NM retirée, aucune cellule de coût, portée, zone ou D/S/B ne mentionne plus de NM', () => {
  for (const s of magies.sorts.values()) {
    for (const [champ, cle] of [['cout', 'coutBrut'], ['portee', 'porteeBrut'], ['zone', 'zoneBrut'], ['dsb', 'dsbBrut']]) {
      const base = sansBonus(s[cle], s.bonus, champ);
      assert.ok(!base || !/NM|aîtrise/.test(base), `${s.slug} ${champ} : « ${base} »`);
    }
  }
});

test('à l’écran : chaque bonus d’une cellule de coût, portée, zone ou D/S/B est une pastille dans sa cellule, et le reste de la cellule ne mentionne plus de NM', () => {
  let pastilles = 0;
  for (const s of magies.sorts.values()) {
    for (const [champ, morceaux] of [
      ['cout', coutDeSort(s.coutBrut).parts],
      ['portee', valeurDeSort(s.porteeBrut).lignes],
      ['zone', valeurDeSort(s.zoneBrut).lignes],
      ['dsb', valeurDeSort(s.dsbBrut, { liste: true }).lignes],
    ]) {
      const marques = marquerBonus(morceaux, s.bonus, champ).flat();
      const nm = marques.filter((m) => m.nm).map((m) => m.texte);
      assert.deepEqual(nm.sort(), s.bonus.filter((b) => b.champ === champ).map((b) => b.texteBrut.trim()).sort(), `${s.slug} ${champ}`);
      for (const m of marques.filter((x) => !x.nm)) assert.ok(!/NM|aîtrise/.test(m.texte), `${s.slug} ${champ} : « ${m.texte} »`);
      pastilles += nm.length;
    }
  }
  assert.equal(pastilles, lignes.filter((l) => ['cout', 'portee', 'zone', 'dsb'].includes(l.champ)).length);
});

test('valeur à N NM sur tous les sorts (fiche de personnage) : plus aucune expression « /NM » lisible, la valeur de base à 0 NM, jamais de case vidée', () => {
  const lisible = (b) => /^[+\-–−]?\s*\d+(?:d\d*)?\s*(?:%|AM|AP|[a-zà-ÿ]+)?$/i.test(String(b.incrementBrut ?? '').trim());
  for (const [id, s] of sorts) {
    const bonus = bonusDe(id);
    for (const champ of ['cout', 'portee', 'zone', 'dsb', 'effets']) {
      const brut = s[COLONNE[champ]];
      if (!brut) continue;
      for (const nm of [0, 1, 2, 3]) {
        const valeur = valeurAuNm(brut, bonus, champ, nm);
        assert.ok(valeur.trim().length > 0, `${id} ${champ} à ${nm} NM : case vidée`);
        for (const b of bonus.filter((x) => x.champ === champ && x.nature === 'par_nm' && lisible(x))) {
          assert.ok(!valeur.includes(b.texteBrut), `${id} ${champ} à ${nm} NM : « ${b.texteBrut} » reste dans « ${valeur} »`);
        }
      }
      // une écriture qui n'est pas un calcul (« (ou verticales/3NM) » dans une zone) reste telle qu'écrite : pas de valeur de base à comparer
      const calculs = bonus.filter((x) => x.champ === champ).every((x) => x.nature === 'par_nm' || /^\s*\d\s*NM\s*=/i.test(x.texteBrut));
      if (champ !== 'effets' && calculs) assert.equal(valeurAuNm(brut, bonus, champ, 0), sansBonus(brut, bonus, champ), `${id} ${champ} : la valeur de base à 0 NM`);
    }
  }
});
