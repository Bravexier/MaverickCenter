// Injections HTML (audit de sécurité) : une adresse venue d'une donnée ou de l'API ne devient jamais un lien exécutable, et les rendus qui reçoivent un texte de
// la base ou d'un visiteur l'échappent (& < > " ' dans le texte et dans les attributs). Fonctions pures : pas de DOM, pas de base.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { echapperHtml } from '../src/lib/edition-rendu.mjs';
import { adresseWebSure as adresseDuRun } from '../src/lib/maintenance-retour.mjs';
import { adresseDuMotCle } from '../src/lib/mots-cles-balises.mjs';
import { htmlDuMenuDuProfil, htmlDeLEntreeDuMenu } from '../src/lib/menu-rendu.mjs';
import { adresseWebSure, echapper } from '../src/lib/notes-de-version-rendu.mjs';
import { htmlDeLaBarre, htmlDuGroupe } from '../src/lib/onglets-groupe.mjs';

const HOSTILE = `"><img src=x onerror=alert(1)>'&<script>`;

test('adresse d’un mot-clé : une adresse du site seulement, jamais un schéma ni un autre hôte', () => {
  assert.equal(adresseDuMotCle({ url: '/races/elfe/' }), '/races/elfe/');
  assert.equal(adresseDuMotCle({ url: '/races/elfe/' }, '/MaverickCenter/'), '/MaverickCenter/races/elfe/');
  assert.equal(adresseDuMotCle({ url: '/regles/#ancre:x' }), '/regles/#ancre:x');
  for (const url of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'java\tscript:alert(1)', 'data:text/html,x', 'vbscript:x', 'https://autre.exemple/', '//autre.exemple/', '\\\\autre.exemple/']) {
    assert.equal(adresseDuMotCle({ url }), null, url);
    assert.equal(adresseDuMotCle({ url }, '/MaverickCenter/'), null, url);
  }
  assert.equal(adresseDuMotCle({ url: '' }), null);
  assert.equal(adresseDuMotCle({}), null);
});

test('adresse web d’un lien reçu du service (run GitHub) : http(s) seulement', () => {
  for (const f of [adresseWebSure, adresseDuRun]) {
    assert.equal(f('https://github.com/x/y/actions/runs/1'), 'https://github.com/x/y/actions/runs/1');
    assert.equal(f('http://exemple.org/a'), 'http://exemple.org/a');
    for (const a of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,x', 'vbscript:x', '/relatif', '', null, undefined, 'pas une adresse']) assert.equal(f(a), null, String(a));
  }
});

test('échappement : & < > " \' sont tous remplacés', () => {
  for (const f of [echapper, echapperHtml]) {
    const sortie = f(HOSTILE);
    assert.ok(!/[<>"']/.test(sortie), sortie);
    assert.equal(sortie, '&quot;&gt;&lt;img src=x onerror=alert(1)&gt;&#39;&amp;&lt;script&gt;');
    assert.equal(f(null), '');
  }
});

test('menu du profil et du site : un libellé ou une classe hostiles restent du texte', () => {
  const profil = htmlDuMenuDuProfil([[{ libelle: HOSTILE, href: 'profil/', niveau: HOSTILE }, { libelle: HOSTILE, externe: 'https://a.b/"x' }]], { adresse: (h) => `/${h}` });
  const site = htmlDeLEntreeDuMenu({ libelle: HOSTILE, href: 'a/', classe: HOSTILE }, { rubrique: 'r', adresse: (h) => `/${h}` });
  for (const html of [profil, site]) {
    assert.ok(!/<img|<script/.test(html), html);
    assert.ok(!/ onerror=/.test(html.replace(/&quot;[^<]*/g, '')), html);
  }
});

test('onglets : titre et identifiant hostiles échappés dans le texte et dans les attributs', () => {
  const onglets = [{ id: HOSTILE, titre: HOSTILE, classe: null, couleur: HOSTILE, html: '<p>x</p>' }];
  for (const html of [htmlDeLaBarre(onglets), htmlDuGroupe({ onglets })]) {
    assert.ok(!/<img|<script/.test(html), html);
  }
});
