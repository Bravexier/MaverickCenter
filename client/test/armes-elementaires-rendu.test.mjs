// Les lignes des armes élémentaires de la page des armes (décision R401, qui remplace R167 côté armes ; lib/armes-rendu.mjs#htmlDeLigneDArmeElementaire, la
// case du coût élémentaire htmlDuCoutElementaire) rendues depuis la base (lib/armes-db.mjs#chargerArmes) : 42 armes, 3 par magie, chacune dans le tableau de
// la famille de son arme de base ; deux `<tr>` comme une arme du catalogue, sur le fond de leur magie (une classe de la palette, jamais un style), le dé et
// la portée de l'arme de base (la portée du tableau si elle y est écrite), le bonus du tableau, la solidité de base (4), la compétence au choix du porteur,
// les types de dégâts écrits puis celui de la magie (aucun choix du porteur), la capacité et l'effet tels qu'écrits ; ni prix en RO ni « [Métier à
// définir] » ; en lecture sur le site de dev (aucun `data-ed`). La fiche (le calcul) : test/arme-forge.test.mjs ; le script : test/armes-script.test.mjs ;
// le site construit : test/armes-html.test.mjs. Les valeurs modifiables par le site (noms, bonus, dés) ne sont lues que dans la base courante, par rapport
// à elle-même.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forgerArmeElementaire } from '../src/lib/arme-forge.mjs';
import { mainsDUneArmeElementaire } from '../src/lib/arme-champs.mjs';
import { chargerArmes, contexteDesArmes } from '../src/lib/armes-db.mjs';
import {
  ancreDArmeElementaire, COLONNES_D_UNE_ARME, htmlDeLigneDArme, htmlDeLigneDArmeElementaire, htmlDesBoutonsElementaires, htmlDesEffetsElementaires, htmlDesTypesDeDegatsElementaires,
  htmlDuCoutElementaire, RENDUS_DES_ARMES,
} from '../src/lib/armes-rendu.mjs';
import { icone } from '../src/lib/icones.mjs';
import { classeDeMagie } from '../src/lib/palette-css.mjs';
import { cleDeMagieConnue } from '../src/lib/sort-format.mjs';
import { DatabaseSync } from 'node:sqlite';
import { after } from 'node:test';
import { poserDesArmesElementaires } from './aide-armes-elementaires.mjs';
import { copieDEssai } from './aide-contenu-fourni.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

// les 42 armes du tableau sont déposées par un lot du site de dev (R401) : l'état d'import n'en a pas, la copie d'essai pose les siennes
const dossier = dossierTemporaire('armes-elementaires-rendu');
const db = new DatabaseSync(copieDEssai(dossier, (copie) => { poserDesArmesElementaires(copie); }), { readOnly: true });
after(() => db.close());
const armes = chargerArmes(db);
const contexte = contexteDesArmes(db);
const ligneDe = (ae) => htmlDeLigneDArmeElementaire(ae, { solidite: armes.solidite_elementaire }, contexte);
const toutes = armes.familles.flatMap((f) => f.armes_elementaires.map((ae) => ({ f, ae })));
const attribut = (html, nom) => html.match(new RegExp(` data-${nom}="([^"]*)"`))?.[1] ?? null;
const echappe = (t) => t.replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

test('R401 : chaque arme élémentaire, deux lignes (`tr.arme` puis `tr.arme-suite`) sur le fond de sa magie, ancre unique, en lecture sur le site de dev', () => {
  assert.ok(toutes.length > 0, 'des armes élémentaires');
  const ancres = [];
  for (const { ae } of toutes) {
    const html = ligneDe(ae);
    const classe = classeDeMagie(ae.magie);
    assert.match(classe, /^couleur-magie-(?!par-defaut)/, `${ae.id} : une magie connue de la palette`);
    assert.ok(html.startsWith(`<tr class="arme arme--elementaire ${classe}" id="${ancreDArmeElementaire(ae.id)}" data-arme="`), ae.id);
    assert.equal((html.match(/<tr /g) ?? []).length, 2, `${ae.id} : deux lignes`);
    assert.ok(html.includes(`<tr class="arme-suite arme-suite--elementaire ${classe}" data-arme-suite="`), `${ae.id} : la ligne des effets, sur le même fond`);
    assert.ok(html.includes(`<td class="arme__effets" colspan="${COLONNES_D_UNE_ARME - 1}">`), ae.id);
    assert.doesNotMatch(html, /style=/, `${ae.id} : jamais un style`);
    assert.doesNotMatch(html, /data-ed/, `${ae.id} : aucun champ du mode modification`);
    assert.doesNotMatch(html, /arme--depart/, `${ae.id} : jamais une arme de départ`);
    assert.doesNotMatch(html, /data-monnaie|piece--|\bRO\b|Métier/, `${ae.id} : ni prix en RO ni métier`);
    assert.equal(attribut(html, 'gemme'), ae.gemme?.nom ?? null, `${ae.id} : la gemme de sa magie`);
    assert.ok(html.includes(`>${echappe(ae.nom)}</button>`), `${ae.id} : son nom`);
    assert.ok(ae.arme_id, `${ae.id} : issue d'une arme de base`);
    ancres.push(ancreDArmeElementaire(ae.id));
  }
  assert.equal(new Set(ancres).size, ancres.length, 'ancres uniques');
});

test('R401 : une arme élémentaire est rangée dans la famille de son arme de base', () => {
  for (const { f, ae } of toutes) {
    const base = db.prepare('SELECT famille_id FROM arme WHERE id = ?').get(ae.arme_id);
    assert.equal(base?.famille_id, f.id, `${ae.id} : la famille de l'arme de base`);
  }
});

test('R401 : le dé et la portée de l’arme de base (celle du tableau si écrite), le bonus du tableau, solidité 4, compétences, effet tel qu’écrit', () => {
  assert.equal(armes.solidite_elementaire, 4);
  for (const { ae } of toutes) {
    const html = ligneDe(ae);
    if (ae.de) {
      assert.equal(attribut(html, 'de'), ae.de, `${ae.id} : le dé de l'arme de base`);
    } else {
      assert.ok(ae.de_regle, `${ae.id} : sans dé, la règle selon la Force`);
      assert.ok(html.includes(`title="Dé selon la Force : ${echappe(ae.de_regle)}"`), `${ae.id} : selon la Force`);
    }
    assert.equal(Number(attribut(html, 'bonus')), ae.bonus_degats ?? 0, `${ae.id} : le bonus du tableau`);
    assert.equal(attribut(html, 'portee'), ae.portee_min === ae.portee_max ? String(ae.portee_min) : `${ae.portee_min}-${ae.portee_max}`, `${ae.id} : la portée`);
    assert.equal(attribut(html, 'durabilite'), '4', ae.id);
    assert.deepEqual((attribut(html, 'competences') ?? '').split(' ').filter(Boolean), ae.competences, `${ae.id} : compétences de l'arme de base`);
    if (ae.effet) assert.ok(htmlDesEffetsElementaires(ae).includes(echappe(ae.effet)), `${ae.id} : l'effet tel qu'écrit`);
    if (ae.capacite_nom) assert.ok(htmlDesEffetsElementaires(ae).includes(`<strong class="arme-capacite__nom">${echappe(ae.capacite_nom)}</strong>`), `${ae.id} : sa capacité`);
  }
});

test('R401 : sans effet ni capacité, la ligne des effets reste vide ; plus de mention de type ni de « Ignore N AP » déduit', () => {
  const vide = htmlDesEffetsElementaires({ capacite_nom: null, capacite_texte: null, effet: null });
  assert.doesNotMatch(vide, /arme-effet/);
  const ecrit = htmlDesEffetsElementaires({ effet: 'Dégâts frappe, +13 dégâts, Ignore 8 AP', capacite_nom: 'Pointe', capacite_mode: 'actif', capacite_texte: 'Un texte' });
  assert.match(ecrit, /arme-capacite__nom">Pointe<\/strong> <span class="arme-capacite__mode">\(actif\)<\/span> : Un texte/);
  assert.ok(ecrit.includes('Ignore 8 AP') && !ecrit.includes('data-ignore-ap'));
});

test('R401 : la case du coût élémentaire — le coût tel que la ligne l’écrit, ses valeurs, le cumul en infobulle, la place du nom de la gemme', () => {
  for (const a of armes.ameliorations) {
    const html = htmlDuCoutElementaire(a, 'cumul');
    assert.ok(html.includes(`>${a.cout_elementaire_brut}`), `+${a.niveau} : tel qu’écrit`);
    assert.equal(attribut(html, 'gemmes'), a.cout_gemmes === null ? null : String(a.cout_gemmes));
    assert.equal(attribut(html, 'qualite'), a.cout_gemmes_qualite);
    assert.equal(attribut(html, 'pieces'), a.cout_pieces_elementaires === null ? null : String(a.cout_pieces_elementaires));
    assert.equal(html.includes('data-armes-gemme'), a.cout_gemmes !== null, `+${a.niveau} : le nom de la gemme, seulement s’il en faut`);
    assert.ok(html.includes(`title="Du +1 au +${a.niveau} : cumul"`));
  }
  assert.ok(!htmlDuCoutElementaire(armes.ameliorations[0]).includes('title='), 'sans cumul, pas d’infobulle');
});

test('R401 : forgée, une arme élémentaire = dé de l’arme de base + bonus du tableau + effet de la ligne ; solidité 4 + crans de la ligne', () => {
  const { ae } = toutes.find(({ ae: x }) => x.de && x.bonus_degats);
  const forge = (n) => forgerArmeElementaire({ de: ae.de, bonus_degats: ae.bonus_degats, solidite: armes.solidite_elementaire }, armes.ameliorations, n);
  assert.equal(forge(0).degats, `${ae.de}+${ae.bonus_degats}`);
  assert.equal(forge(0).durabilite.total, 4);
  const l5 = armes.ameliorations.find((a) => a.niveau === 5);
  assert.equal(forge(5).degats, `${ae.de}+${ae.bonus_degats + (l5.bonus_degats ?? 0)}`);
});

test('R401, R518 : les mains d’une arme élémentaire — « deux mains » quand le tableau l’écrit ; une arbalète, celles de son arme de base ; sinon une ou deux', () => {
  const mains = (deux_mains, famille_id, mains_de_base) => mainsDUneArmeElementaire({ deux_mains, famille_id, mains_de_base });
  for (const deBase of ['une', 'deux', 'une_ou_deux', null]) {
    assert.equal(mains(false, 'epees', deBase), 'une_ou_deux', 's’adapte au porteur (R167)');
    assert.equal(mains(false, 'arbalete', deBase), deBase, 'une arbalète ne s’adapte pas ; rien d’inventé quand l’arme de base ne dit rien');
    for (const famille of ['epees', 'arbalete']) assert.equal(mains(true, famille, deBase), 'deux', 'la mention du tableau');
  }
});

test('R401 : les mains, même écriture et même place qu’une arme du catalogue', () => {
  const deBase = new Map(armes.familles.flatMap((f) => f.armes).map((a) => [a.id, a.mains]));
  const ecrites = new Map(db.prepare('SELECT id, deux_mains FROM arme_elementaire').all().map((a) => [a.id, a.deux_mains === 1]));
  for (const { f, ae } of toutes) {
    const attendues = mainsDUneArmeElementaire({ deux_mains: ecrites.get(ae.id), famille_id: f.id, mains_de_base: deBase.get(ae.arme_id) });
    const html = ligneDe(ae);
    assert.equal(ae.mains, attendues, ae.id);
    assert.ok(html.includes(`</button></span><span class="arme__mains">${RENDUS_DES_ARMES['arme-mains'](attendues, ae, contexte)}</span>`), `${ae.id} : ses mains`);
  }
  assert.ok(toutes.some(({ f }) => f.id === 'arbalete'), 'une arbalète parmi les armes d’essai');
  const f = armes.familles.find((x) => x.armes.some((a) => a.mains === 'une_ou_deux'));
  const catalogue = htmlDeLigneDArme(f.armes.find((a) => a.mains === 'une_ou_deux'), contexte);
  assert.match(catalogue, /<\/button><\/span><span class="arme__mains"[^>]*><span class="arme-main">[^<]*<\/span><\/span><span class="arme__monstre"/);
});

test('R401, type de dégâts : la colonne dit les types physiques écrits (tous, aucun choix), puis « + » et la magie ; sans type écrit, la magie seule', () => {
  for (const { ae } of toutes) {
    const types = ligneDe(ae).match(/<td class="arme__types">(.*?)<\/td>/)?.[1] ?? '';
    const magie = `<span class="arme-dgt arme-dgt--magie" data-magie="${ae.magie_id}">${echappe(ae.magie)}</span>`;
    assert.ok(types.endsWith(magie), `${ae.id} : ${types}`);
    assert.equal((types.match(/class="arme-dgt /g) ?? []).length, ae.types_degats.length + 1, `${ae.id} : rien d’autre`);
    assert.ok(!types.includes('(au choix)'), `${ae.id} : plus de choix du porteur`);
    for (const t of ae.types_degats) assert.ok(types.includes(`couleur-degats-${t}`), `${ae.id} : ${t}`);
  }
  const ae = { magie_id: 'magies/magie-du-feu', magie: 'Feu', types_degats: [] };
  const m = '<span class="arme-dgt arme-dgt--magie" data-magie="magies/magie-du-feu">Feu</span>';
  assert.equal(htmlDesTypesDeDegatsElementaires(ae), m);
  assert.match(htmlDesTypesDeDegatsElementaires({ ...ae, types_degats: ['estoc', 'taille'] }), /^<span class="arme-dgt arme-dgt--estoc couleur-degats-estoc">Estoc<\/span> <span class="arme-dgt arme-dgt--taille couleur-degats-taille">Taille<\/span> \+ /);
});

test('R401 : un bouton par arme élémentaire dans la case du nom de son arme de base, avec l’écu de sa magie, replié, libellé « Arme élémentaire de <magie> »', () => {
  assert.equal(htmlDesBoutonsElementaires([]), '');
  assert.equal(htmlDesBoutonsElementaires(undefined), '');
  let avecPlusieurs = 0;
  for (const f of armes.familles) {
    for (const a of f.armes) {
      const aes = f.armes_elementaires.filter((ae) => ae.arme_id === a.id);
      const html = htmlDeLigneDArme(a, { ...contexte, elementaires: aes });
      const th = html.slice(html.indexOf('<th scope="row"'), html.indexOf('</th>'));
      assert.equal((th.match(/<button type="button" class="arme__elementaire"/g) ?? []).length, aes.length, `${a.id} : un bouton par arme élémentaire`);
      if (aes.length > 1) avecPlusieurs += 1;
      for (const ae of aes) {
        assert.ok(th.includes(`aria-controls="${ancreDArmeElementaire(ae.id)}" aria-label="Arme élémentaire de ${echappe(ae.magie)}"`), ae.id);
        assert.ok(th.includes('aria-expanded="false"'), `${ae.id} : replié`);
        const classe = icone(`magie:${cleDeMagieConnue(ae.magie)}`).classe;
        assert.ok(th.includes(`<span class="${classe}" aria-hidden="true"></span>`), `${ae.id} : l’icône de sa magie`);
      }
      if (!aes.length) assert.doesNotMatch(html, /arme__elementaire/, `${a.id} : sans arme élémentaire, aucun bouton`);
    }
  }
  assert.ok(avecPlusieurs > 0, 'une arme de base peut porter plusieurs armes élémentaires (magies différentes)');
  // la ligne élémentaire dit son arme de base (le filtre du script la lie à elle)
  for (const { ae } of toutes) assert.equal(attribut(ligneDe(ae), 'base'), ae.arme_id, ae.id);
});
