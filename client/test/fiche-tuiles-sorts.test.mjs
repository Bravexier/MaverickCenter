// Les tuiles de l'onglet Détails › Sorts de la fiche (lib/fiche-tuiles-sorts.mjs, scripts/fiche.mjs#construireTuilesDeSorts) : « Lancer » retire le coût calculé par le
// moteur du chakra ACTUEL du bandeau (champ enregistré `chakra_actuel`, par le chemin des boutons + et −), grisé quand le chakra ne le couvre pas ; « Échec » en retire la
// moitié, arrondie à l'inférieur (guide du MJ ; arrondi de R175 : « On arrondit à l'inférieur, partout ») ; « Charger » seulement pour les sorts que le don de préparation
// autorise (R115 : « Préparation » du Mage Rouge, « Chargement » du Mage Vert) ; une tuile par sort choisi dans « Préparer les sorts ».
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import * as M from '../src/lib/fiche-moteur.mjs';
import * as T from '../src/lib/fiche-tuiles-sorts.mjs';
import { preparationEcrite } from '../src/lib/sort-bonus-texte.mjs';
import { valeurAuNm } from '../src/lib/sort-maitrise.mjs';
import { reglesDImport } from './aide-base-d-import.mjs';

const regles = reglesDImport();
const xpDuNiveau = (n) => regles.niveaux.find((l) => l.niveau === n).xp_min;
const auNm = (s, nm = 0) => Object.fromEntries(['cout', 'portee', 'dsb', 'effets'].map((c) => [c, valeurAuNm(s[c], s.bonus ?? [], c, nm) ?? '']));
const feu = regles.sorts.filter((s) => s.magie_id === 'magies/magie-du-feu');
const ATTAQUE_1 = feu.find((s) => s.niveau === 1 && s.types.includes('attaque')).id;
const ATTAQUE_2 = feu.find((s) => s.niveau === 2 && s.types.includes('attaque')).id;
const ATTAQUE_3 = feu.find((s) => s.niveau === 3 && s.types.includes('attaque')).id;
const AUTRE_1 = feu.find((s) => s.niveau === 1 && !s.types.includes('attaque')).id;

/** Un Mage Rouge (don « Préparation ») ou un guerrier (sans don de préparation) de niveau 10, magie du Feu, avec les sorts `sorts` (ids). */
function personnage(sorts, { classe = 'classes/mage-rouge', specialite = 'classes/mage-rouge#specialite:mage-rubis', ...x } = {}) {
  return {
    ...ficheVide('Ignis'), race_id: 'races/humain', magie_innee_id: 'magies/magie-du-feu', xp: xpDuNiveau(10),
    classes: [{ rang: 1, classe_id: classe, specialite_id: classe === 'classes/mage-rouge' ? specialite : null }],
    sorts: sorts.map((sort_id, i) => ({ sort_id, rang: i + 1, niveau_maitrise: 0 })),
    ...x,
  };
}

test('le coût en chakra est le nombre du coût calculé ; la moitié d’un échec est arrondie à l’inférieur (R175) et un coût qui n’est pas un nombre ne retire rien', () => {
  assert.equal(T.coutEnChakra('13'), 13);
  assert.equal(T.coutEnChakra('0'), 0);
  assert.equal(T.coutEnChakra('5 + 2 âmes'), 5, 'la part en chakra d’un coût composé');
  for (const texte of ['N/A', 'X', '', null, undefined]) assert.equal(T.coutEnChakra(texte), null, String(texte));
  for (let cout = 0; cout <= 40; cout++) assert.equal(T.moitieDuCout(cout), Math.floor(cout / 2), `moitié de ${cout}`);
  assert.equal(T.moitieDuCout(7), 3, 'arrondie à l’inférieur, jamais au plus proche');
  assert.equal(T.moitieDuCout(null), 0);
});

test('Lancer retire le coût entier et se grise quand le chakra actuel ne le couvre pas ; Échec retire la moitié et se grise sous cette moitié (R352)', () => {
  for (const [cout, chakra] of [[8, 20], [8, 8], [8, 7], [8, 4], [8, 3], [8, 0], [0, 0], [1, 0], [13, 6], [13, 5]]) {
    const lancer = T.depenseDuSort(cout, chakra, 'lancer');
    assert.equal(lancer.retrait, cout, `Lancer ${cout} sur ${chakra}`);
    assert.equal(lancer.permis, chakra >= cout, `Lancer ${cout} permis avec ${chakra}`);
    const echec = T.depenseDuSort(cout, chakra, 'echec');
    assert.equal(echec.retrait, Math.floor(cout / 2), `Échec ${cout}`);
    assert.equal(echec.permis, chakra >= Math.floor(cout / 2), `Échec ${cout} permis avec ${chakra} : grisé sous la moitié arrondie à l’inférieur`);
  }
  assert.deepEqual(T.depenseDuSort(null, 3, 'lancer'), { retrait: 0, permis: true }, 'coût inconnu : rien à retirer');
  assert.deepEqual(T.depenseDuSort(null, 3, 'echec'), { retrait: 0, permis: true });
});

test('les coûts annexes se lisent dans le coût secondaire (R105) ; une autre écriture ne retire rien ; le « X » appelle le réglage libre (R352)', () => {
  assert.deepEqual(T.coutsAnnexes('2 Sang'), [{ jauge: 'sang', quantite: 2, pourcent: null }]);
  assert.deepEqual(T.coutsAnnexes('1 âme'), [{ jauge: 'ames', quantite: 1, pourcent: null }]);
  assert.deepEqual(T.coutsAnnexes('X âmes'), [{ jauge: 'ames', quantite: null, pourcent: null }]);
  assert.deepEqual(T.coutsAnnexes('20% PV'), [{ jauge: 'sante', quantite: null, pourcent: 20 }]);
  for (const autre of ['Par NPM de la créature invoquée', 'Aléatoire', '', null]) assert.deepEqual(T.coutsAnnexes(autre), [], String(autre));
  assert.equal(T.reglageLibre(null, []), 'chakra', 'coût en chakra sans nombre ni secondaire : réglage libre');
  assert.equal(T.reglageLibre(null, T.coutsAnnexes('2 Sang')), null, 'le chakra n’est pas requis quand le coût est annexe');
  assert.equal(T.reglageLibre(0, T.coutsAnnexes('X Sang')), 'annexe');
  assert.equal(T.reglageLibre(5, []), null);
  assert.equal(T.reglageLibre(null, [], { multiplicateur: true }), null, 'le paramètre que les règles donnent (« × N ») est déjà un réglage');
  assert.equal(T.coutDuMoment({ texte: '12' }), 12);
  assert.equal(T.coutDuMoment({ texte: 'N/A', calcule: { valeur: 7 } }), 7, 'un pourcentage du chakra maximum est calculé par le moteur');
  assert.equal(T.coutDuMoment({ texte: 'X' }), null);
});

test('le geste écrit le chakra, puis chaque coût annexe de sa jauge, par le chemin des boutons du bandeau, bornés (R352)', () => {
  const f = personnage([ATTAQUE_1], { chakra_actuel: 10 });
  assert.equal(T.chakraActuelDe(regles, f), 10, 'le maximum de chakra du niveau 10 couvre le chakra noté (10)');
  const lancer = T.gesteDuSort(regles, f, { action: 'lancer', cout: 4 });
  assert.deepEqual(lancer.ecriture, M.ajusterValeurDuMoment(regles, f, 'chakra_actuel', -4), 'même chemin que les boutons − du bandeau');
  assert.equal(lancer.chakra, 4);
  assert.equal(T.gesteDuSort(regles, f, { action: 'lancer', cout: 99 }).permis, false, 'grisé : le chakra ne couvre pas');
  assert.equal(T.gesteDuSort(regles, f, { action: 'echec', cout: 99 }).ecriture.chakra_actuel, 0, 'jamais sous 0');
  assert.deepEqual(T.gesteDuSort(regles, f, { action: 'lancer', cout: 0 }).ecriture, {}, 'rien à retirer : rien d’écrit');
  assert.equal(T.gesteDuSort(regles, f, { action: 'echec', cout: 9 }).ecriture.chakra_actuel, 6, 'moitié de 9, arrondie à l’inférieur : 4');
  // sans chakra noté, le chakra actuel est le maximum du bandeau
  const plein = personnage([ATTAQUE_1]);
  assert.equal(T.chakraActuelDe(regles, plein), M.valeursDuMoment(regles, plein).find((j) => j.champ === 'chakra_actuel').max);
  // le coût variable sans paramètre : le réglage libre est le chakra retiré
  assert.equal(T.gesteDuSort(regles, f, { action: 'lancer', cout: null, libre: 3 }).ecriture.chakra_actuel, 7);
  assert.equal(T.gesteDuSort(regles, f, { action: 'echec', cout: null, libre: 3 }).ecriture.chakra_actuel, 9, 'moitié de 3 : 1');
  // la santé : un pourcentage de la santé maximale, arrondi à l’inférieur (R175), sans plancher (R171) ; seul « Lancer » retire un coût annexe
  const sante = M.valeursDuMoment(regles, f).find((j) => j.champ === 'sante_actuelle');
  const pv = T.gesteDuSort(regles, f, { action: 'lancer', cout: 2, secondaire: '20% PV' });
  assert.equal(pv.ecriture.sante_actuelle, sante.valeur - Math.floor((sante.max * 20) / 100));
  assert.equal(pv.ecriture.chakra_actuel, 8, 'le chakra aussi');
  assert.equal(T.gesteDuSort(regles, f, { action: 'echec', cout: 2, secondaire: '20% PV' }).ecriture.sante_actuelle, undefined, 'Échec : pas de coût annexe');
  // le Sang et les âmes : la 4ᵉ barre quand elle est de cette ressource ; sinon aucune jauge, rien n’est retiré
  const magie = regles.magies.find((m) => m.barre4);
  assert.ok(magie, 'une magie donne la 4ᵉ barre');
  const ressource = magie.barre4.ressource === 'ame' ? 'ames' : 'sang';
  const autre = ressource === 'ames' ? 'sang' : 'ames';
  const g = personnage([], { classe: 'classes/guerrier', magie_innee_id: magie.id });
  const barre = M.valeursDuMoment(regles, g).find((j) => j.champ === 'barre4_actuelle');
  assert.ok(barre && barre.valeur >= 2, 'la 4ᵉ barre de la magie');
  const annexe = T.gesteDuSort(regles, g, { action: 'lancer', cout: 0, secondaire: `2 ${ressource === 'ames' ? 'âmes' : 'Sang'}` });
  assert.equal(annexe.ecriture.barre4_actuelle, barre.valeur - 2);
  const horsJauge = T.gesteDuSort(regles, g, { action: 'lancer', cout: 0, secondaire: `2 ${autre === 'ames' ? 'âmes' : 'Sang'}` });
  assert.equal(horsJauge.ecriture.barre4_actuelle, undefined, 'l’autre ressource n’a pas de jauge : rien n’est retiré');
  assert.equal(horsJauge.annexes[0].champ, null);
  // X : le réglage libre
  assert.equal(T.gesteDuSort(regles, g, { action: 'lancer', cout: 0, secondaire: `X ${ressource === 'ames' ? 'âmes' : 'Sang'}`, libre: 3 }).ecriture.barre4_actuelle, barre.valeur - 3);
});

test('R354, R520 : un sort de la Corruption lancé « avec corruption » dépense la corruption de la jauge (2 × le coût, R102) au lieu du chakra ; sans la case, le chakra', () => {
  const f = personnage([ATTAQUE_1], { chakra_actuel: 5, corruption: 7 });
  const jauge = (champ) => M.valeursDuMoment(regles, f).find((j) => j.champ === champ).valeur;
  const avant = T.chakraActuelDe(regles, f);
  assert.deepEqual([avant >= 3, jauge('corruption')], [true, 7]);
  const corruption = { valeur: 6 };
  const sans = T.gesteDuSort(regles, f, { action: 'lancer', cout: 3, corruption, avecCorruption: false });
  assert.deepEqual([sans.ecriture.chakra_actuel, sans.corruption, sans.ecriture.corruption], [avant - 3, 0, undefined]);
  const avec = T.gesteDuSort(regles, f, { action: 'lancer', cout: 3, corruption, avecCorruption: true });
  assert.deepEqual([avec.permis, avec.chakra, avec.corruption, avec.ecriture.corruption], [true, 0, 6, 1], 'la corruption baisse de la somme, pas de chakra retiré');
  assert.equal(avec.ecriture.chakra_actuel, avant, 'dépenser la corruption ne rend pas de chakra');
  assert.equal(T.gesteDuSort(regles, f, { action: 'echec', cout: 3, corruption, avecCorruption: true }).ecriture.corruption, 4, 'Échec : la moitié');
  // grisé quand la jauge ne couvre pas ce que le geste dépense, même avec du chakra
  const geste = (action, valeur) => T.gesteDuSort(regles, f, { action, cout: 1, corruption: { valeur }, avecCorruption: true }).permis;
  assert.deepEqual([geste('lancer', 7), geste('lancer', 8), geste('echec', 15), geste('echec', 16)], [true, false, true, false]);
  // et permis sans aucun chakra, si la corruption suffit
  assert.equal(T.gesteDuSort(regles, { ...f, chakra_actuel: 0 }, { action: 'lancer', cout: 3, corruption, avecCorruption: true }).permis, true);
  // sans coût en corruption donné par le moteur, la case est sans effet
  assert.equal(T.gesteDuSort(regles, f, { action: 'lancer', cout: 3, corruption: null, avecCorruption: true }).ecriture.chakra_actuel, avant - 3);
});

test('R519 : le chakra consommé par un sort passe en corruption avec la Corruption innée ou acquise ; pour le Potentiel Illimité, seulement ses sorts de la Corruption', () => {
  const [CORRUPTION, FEU, PI] = ['magies/magie-de-la-corruption', 'magies/magie-du-feu', 'magies/potentiel-illimite'];
  const cas = [
    // [magie innée, magie acquise, magie du sort, le chakra passe en corruption]
    [CORRUPTION, null, CORRUPTION, true], [CORRUPTION, FEU, FEU, true], [FEU, CORRUPTION, CORRUPTION, true], [FEU, CORRUPTION, FEU, true],
    [PI, null, CORRUPTION, true], [PI, null, FEU, false], [FEU, null, FEU, false],
  ];
  for (const [magie_innee_id, magie_acquise_id, magie, attendu] of cas) {
    const nom = `${magie_innee_id} + ${magie_acquise_id}, sort ${magie}`;
    const f = personnage([], { classe: 'classes/guerrier', magie_innee_id, magie_acquise_id, chakra_actuel: 8, corruption: 1 });
    const avant = T.chakraActuelDe(regles, f);
    assert.ok(avant >= 5, nom);
    const lancer = T.gesteDuSort(regles, f, { action: 'lancer', cout: 5, magie });
    assert.equal(lancer.ecriture.chakra_actuel, avant - 5, `${nom} : le chakra n’est retiré qu’une fois`);
    assert.equal(lancer.transfert, attendu ? 5 : 0, nom);
    assert.equal(lancer.ecriture.corruption, attendu ? 6 : undefined, nom);
    const echec = T.gesteDuSort(regles, f, { action: 'echec', cout: 5, magie });
    assert.equal(echec.ecriture.chakra_actuel, avant - 2, nom);
    assert.equal(echec.ecriture.corruption, attendu ? 3 : undefined, `${nom} : Échec, le chakra consommé seulement`);
    assert.equal(T.gesteDuSort(regles, f, { action: 'lancer', cout: 0, magie }).ecriture.corruption, undefined, `${nom} : aucun chakra consommé`);
  }
  // tout le chakra d'une jauge pleine tient dans la corruption (même maximum, R142)
  const plein = personnage([], { classe: 'classes/guerrier', magie_innee_id: CORRUPTION });
  const max = T.chakraActuelDe(regles, plein);
  const tout = T.gesteDuSort(regles, plein, { action: 'lancer', cout: max, magie: CORRUPTION });
  assert.deepEqual([tout.permis, tout.ecriture.chakra_actuel, tout.ecriture.corruption], [true, 0, max]);
  // payé « avec corruption » (R354) : aucun chakra consommé, rien ne se transfère
  assert.equal(T.gesteDuSort(regles, plein, { action: 'lancer', cout: 1, magie: CORRUPTION, corruption: { valeur: 2 }, avecCorruption: true }).transfert, 0);
  // la ligne aria-live le dit
  assert.match(T.phraseDeDepense({ nom: 'Sort', action: 'lancer', retrait: 5, avant: 8, apres: 3, transfert: 5 }), /\+5 corruption/);
  assert.doesNotMatch(T.phraseDeDepense({ nom: 'Sort', action: 'lancer', retrait: 5, avant: 8, apres: 3 }), /corruption/);
});

test('le retrait de « Lancer » est le coût que le moteur calcule pour la configuration courante (sortDuMoment), « Échec » en est la moitié', () => {
  const f = personnage([ATTAQUE_1, ATTAQUE_2]);
  const plein = T.chakraActuelDe(regles, f); // sans chakra noté : le maximum du bandeau
  const contexte = M.contexteDesSorts(regles, f);
  for (const id of [ATTAQUE_1, ATTAQUE_2]) {
    const sort = regles.sorts.find((s) => s.id === id);
    const m = M.sortDuMoment(regles, f, sort, auNm(sort), contexte);
    const cout = T.coutEnChakra(m.cout.texte);
    assert.notEqual(cout, null, `${id} : coût chiffré`);
    assert.equal(T.depenseDuSort(cout, plein, 'lancer').retrait, cout);
    assert.equal(T.depenseDuSort(cout, plein, 'echec').retrait, Math.floor(cout / 2));
    assert.equal({ ...f, ...T.gesteDuSort(regles, f, { action: 'lancer', cout }).ecriture }.chakra_actuel, Math.max(0, plein - cout));
  }
  // le Mode Hyper : les sorts coûtent 0 chakra (R18), le moteur le dit et rien n’est retiré
  const sort = regles.sorts.find((s) => s.id === ATTAQUE_1);
  const gratuit = M.sortDuMoment(regles, f, sort, { ...auNm(sort), cout: '0' }, contexte);
  assert.equal(T.depenseDuSort(T.coutDuMoment(gratuit.cout), 0, 'lancer').permis, true, 'un sort à 0 se lance sans chakra');
});

test('une tuile par sort choisi dans « Préparer les sorts », dans son ordre ; un sort inconnu des règles n’a pas de tuile', () => {
  const f = personnage([ATTAQUE_2, AUTRE_1, ATTAQUE_1]);
  assert.deepEqual(T.sortsDesTuiles(regles, f).map((x) => x.sort.id), [ATTAQUE_2, AUTRE_1, ATTAQUE_1]);
  assert.deepEqual(T.sortsDesTuiles(regles, f).map((x) => x.index), [0, 1, 2]);
  assert.deepEqual(T.sortsDesTuiles(regles, personnage([])).map((x) => x.sort.id), []);
  const avecInconnu = { ...f, sorts: [...f.sorts, { sort_id: 'magies/inconnue#sort:rien', rang: 4, niveau_maitrise: 0 }] };
  assert.equal(T.sortsDesTuiles(regles, avecInconnu).length, 3);
});

test('« Charger » : seulement les sorts que le don de préparation autorise (R115 : attaque, NPM 1 ou 2) ; aucun sans le don', () => {
  const f = personnage([ATTAQUE_1, ATTAQUE_2, ATTAQUE_3, AUTRE_1]);
  assert.deepEqual([...T.sortsChargeables(regles, f)].sort(), [ATTAQUE_1, ATTAQUE_2].sort());
  assert.deepEqual([...T.sortsChargeables(regles, f)].sort(), M.sortsAPreparer(regles, f).map((x) => x.sort.id).sort(), 'ceux que le moteur autorise, rien de plus');
  const sansDon = personnage([ATTAQUE_1, ATTAQUE_2], { classe: 'classes/guerrier' });
  assert.equal(M.donDePreparation(regles, sansDon), null);
  assert.equal(T.sortsChargeables(regles, sansDon).size, 0);
});

test('R353 : le don de niveau 20 (même don pour le Mage Rouge et le Mage Vert) ouvre « Charger » aux sorts offensifs de NPM 3, lu dans son effet et pas dans son nom', () => {
  // la lecture : « Permet de charger un sort offensif de niveau 3 » ajoute le NPM 3 ; « … de niveau 3 maximum » (Maclier) n’est pas lu
  assert.deepEqual(preparationEcrite('Permet de charger un sort offensif de niveau 3'), { types: ['attaque'], niveaux: [3] });
  assert.deepEqual(preparationEcrite('Permet de charger un sort d’attaque lvl1 ou lvl2 le premier tour'), { types: ['attaque'], niveaux: [1, 2] });
  assert.equal(preparationEcrite('Permet d’influer un sort offensif de niveau 3 maximum'), null);
  assert.equal(preparationEcrite('Permet d’influer un sort offensif de niveau 1 dans le bouclier, si un coup est paré avec ce dernier, le sort est renvoyé contre l’agresseur.'), null, 'le niveau finit la phrase');
  assert.equal(preparationEcrite('Préparer un sort de niveau 1 et 2 dans la main devient un IC'), null);
  // les règles : un don de classe (identifiant figé, jamais son nom) porte le NPM 3, aux deux classes mages. Les règles sont celles de l'import, où l'effet de
  // « Super coup » n'est pas encore celui de R346 (le site de dev l'a réécrit) : on lui met cet effet, lu comme le build le lit (fiche-regles.mjs, preparationEcrite),
  // et son niveau de don de classe tel que le site de dev le montre (« Niv. 20 », capture du propriétaire pour R353), l'état d'import pouvant différer
  const importees = reglesDImport();
  const EFFET = 'Permet de charger un sort offensif de niveau 3';
  const NIVEAU_DU_DON = 20;
  const regles = { ...importees, classes: importees.classes.map((c) => ({ ...c, dons: (c.dons ?? []).map((d) => (/^capacites\/mage-(rouge|vert)-double-coup$/.test(d.id) ? { ...d, niveau: NIVEAU_DU_DON, effet: EFFET, preparation: preparationEcrite(EFFET) } : d)) })) };
  const dons = regles.classes.flatMap((c) => c.dons.filter((d) => d.preparation?.niveaux.includes(3)).map((d) => ({ classe: c.id, id: d.id })));
  for (const classe of ['classes/mage-rouge', 'classes/mage-vert']) assert.ok(dons.some((d) => d.classe === classe), `${classe} : un don ouvre le NPM 3`);
  const specialite = { 'classes/mage-rouge': 'classes/mage-rouge#specialite:mage-rubis' };
  for (const classe of ['classes/mage-rouge', 'classes/mage-vert']) {
    const base = { classe, specialite: specialite[classe] ?? null };
    // le niveau de classe tel que le moteur le compte (donsAcquis), juste sous le niveau du don puis au niveau du don
    const niveauDeClasse = (xp) => M.donsAcquis(regles, personnage([], { ...base, xp }))[0]?.niveau ?? 0;
    const paliers = regles.niveaux.map((l) => l.xp_min).sort((a, b) => a - b);
    const xpBas = paliers.filter((xp) => niveauDeClasse(xp) < NIVEAU_DU_DON).at(-1);
    const xpHaut = paliers.find((xp) => niveauDeClasse(xp) >= NIVEAU_DU_DON);
    assert.ok(xpBas !== undefined && xpHaut !== undefined, `${classe} : un palier sous le niveau ${NIVEAU_DU_DON} et un palier à ce niveau`);
    const bas = personnage([ATTAQUE_1, ATTAQUE_3, AUTRE_1], { ...base, xp: xpBas });
    assert.deepEqual([...T.sortsChargeables(regles, bas)], [ATTAQUE_1], `${classe} : sans le don, pas de NPM 3 ; dons de préparation acquis : ${JSON.stringify(M.donDePreparation(regles, bas)?.dons.map((x) => ({ id: x.don.id, niveau: x.don.niveau, specialite: x.don.specialite_id ?? null, effet: x.don.effet, preparation: x.don.preparation })))}`);
    const haut = personnage([ATTAQUE_1, ATTAQUE_3, AUTRE_1], { ...base, xp: xpHaut });
    assert.deepEqual([...T.sortsChargeables(regles, haut)].sort(), [ATTAQUE_1, ATTAQUE_3].sort(), `${classe} : le don débloqué ajoute le NPM 3 (et seulement les sorts d’attaque)`);
    assert.deepEqual(M.donDePreparation(regles, haut).niveaux, [1, 2, 3]);
  }
});

test('la phrase aria-live dit ce qui a été dépensé, et le coût secondaire non retiré', () => {
  const phrase = T.phraseDeDepense({ nom: 'Boule', action: 'lancer', retrait: 8, avant: 20, apres: 12, secondaire: '2 âmes' });
  for (const x of ['Boule', '8', '20', '12', '2 âmes']) assert.ok(phrase.includes(x), x);
  const echec = T.phraseDeDepense({ nom: 'Boule', action: 'echec', retrait: 4, avant: 12, apres: 8 });
  assert.ok(echec.includes('échec') && echec.includes('4') && echec.includes('8'));
  assert.ok(T.phraseDeDepense({ nom: 'Boule', action: 'lancer', retrait: 0, avant: 5, apres: 5 }).includes('aucun chakra'));
});

test('le module des tuiles est propre à la page de la fiche : un seul script de page l’importe (version portable), sans dépendance navigateur', () => {
  const dossier = fileURLToPath(new URL('../src/scripts/', import.meta.url));
  const importeurs = readdirSync(dossier).filter((f) => f.endsWith('.mjs') && readFileSync(dossier + f, 'utf8').includes('fiche-tuiles-sorts.mjs'));
  assert.deepEqual(importeurs, ['fiche.mjs']);
  const source = readFileSync(fileURLToPath(new URL('../src/lib/fiche-tuiles-sorts.mjs', import.meta.url)), 'utf8');
  assert.doesNotMatch(source, /\b(document|window|localStorage)\b\s*[.[]/);
  assert.doesNotMatch(source, /from 'astro/);
});

test('le script de la fiche : Lancer et Échec écrivent par gesteDuSort (jamais une jauge à la main), « Préparer les sorts » reste en valeurs de base', () => {
  const script = readFileSync(fileURLToPath(new URL('../src/scripts/fiche.mjs', import.meta.url)), 'utf8');
  const tuile = script.slice(script.indexOf('function tuileDeSort('), script.indexOf('function construireTuilesDeSorts('));
  assert.match(tuile, /gesteDuSort\(regles, fiche, \{/);
  assert.match(tuile, /magie: sort\.magie_id/, 'la magie du sort est donnée au geste (R519)');
  assert.match(tuile, /Object\.assign\(fiche, d\.ecriture\)/);
  assert.doesNotMatch(tuile, /fiche\.(?:chakra_actuel|sante_actuelle|corruption|barre4_actuelle)\s*=/, 'les jauges s’écrivent par le chemin du bandeau');
  assert.match(tuile, /echec\.disabled = /, 'Échec grisé sous la moitié du coût (R352)');
  assert.match(tuile, /invocationDeSort\(sort\)/, 'la créature d’une invocation se choisit dans la tuile (R352)');
  assert.match(tuile, /type: 'checkbox'/, 'la case « avec corruption » (R354)');
  const tableau = script.slice(script.indexOf('function construireSorts()'), script.indexOf('// ------------------------------------------------------------------ invocations'));
  assert.doesNotMatch(tableau, /sortDuMoment\(/, 'le tableau ne calcule plus posture, accessoires ni bâton : la tuile le fait');
  assert.doesNotMatch(tableau, /foisDesSorts\.set/, 'le réglage du coût par unité est dans la tuile');
  assert.doesNotMatch(tableau, /invocationDeSort|creaturesDuSort/, 'la ligne d’invocation a quitté le tableau « Préparer les sorts »');
});
