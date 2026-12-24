import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { adresseAuSitemap, avecDescription, couper, ecrireLeReferencement, estExclue, estIndexable, texteDeLaPage, titreDOnglet, TITRE_DE_L_ACCUEIL } from '../src/lib/referencement.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const prod = { SITE_MODE: 'prod' };
const page = ({ adresse, noindex = false, main = '<p>Un texte.</p>', description = '' }) =>
  `<html><head><meta name="description" content="${description}">${noindex ? '<meta name="robots" content="noindex, follow">' : ''}<link rel="canonical" href="${adresse}"><meta property="og:description" content="${description}"></head><body><main>${main}</main></body></html>`;

test('R475 : seule la production est indexable, sans les comptes, les listes, les données ni les capacités', () => {
  for (const chemin of ['', 'fiche/', 'mj/', 'races/orios/', 'regles/fiche-de-personnage/']) assert.ok(estIndexable(prod, chemin), chemin);
  for (const chemin of ['profil/', 'parametres/', 'connexion/', 'personnages/', 'pretires/', 'recherche/', 'donnees/', 'donnees/x/', 'mise-a-jour/', 'pages/', 'debug/', 'maintenance/', '404/', '404.html', 'capacites/x/', 'capacites/']) assert.ok(estExclue(chemin), chemin);
  for (const env of [{}, { SITE_MODE: 'test' }, { SITE_MODE: 'prod', INLINE_CSS: '1' }]) assert.equal(estIndexable(env, 'fiche/'), false);
});

test('R475 : le type de page distingue les titres en double', () => {
  assert.equal(titreDOnglet('Accueil', ''), TITRE_DE_L_ACCUEIL);
  assert.equal(titreDOnglet('Nom', 'races/nom/'), 'Nom, race — Maverick JDR');
  assert.equal(titreDOnglet('Nom', 'classes/nom/'), 'Nom, classe — Maverick JDR');
  assert.equal(titreDOnglet('Nom', 'regles/nom/'), 'Nom, règles — Maverick JDR');
  assert.equal(titreDOnglet('Nom', 'lore/nom/'), 'Nom — Maverick JDR');
  assert.equal(titreDOnglet('Races', 'races/'), 'Races — Maverick JDR');
});

test('R475 : la description reprise est le texte de la page, sans titre, menu ni élément caché', () => {
  const html = '<body><main id="m"><style>/* <p> dans un commentaire */</style><p class="muted guide-fil"><a>Accueil</a> › <a>Fil</a></p><nav><p>Fil</p></nav><h1>Titre</h1><p hidden>Caché</p><p data-x="a hidden b">Le <strong>début</strong>, puis l&#39;été &amp; la suite du texte.</p><ul><li>Une entrée.</li></ul></main></body>';
  assert.equal(texteDeLaPage(html), 'Le début, puis l\'été & la suite du texte. Une entrée.');
  const notion = '<main><p>La définition de la notion.</p><dl class="guide-notion__infos"><dt>Type</dt><dd>Objet</dd></dl><p class="guide-notion__recherche"><a>Voir dans la Recherche</a></p></main>';
  assert.doesNotMatch(texteDeLaPage(notion), /Type|Voir dans/);
  assert.match(texteDeLaPage(notion.replace('<p>La définition de la notion.</p>', '')), /Type Objet/);
  assert.equal(couper('court'), 'court');
  assert.equal(couper('un deux, trois', 10), 'un deux…');
  const complete = avecDescription(page({ adresse: 'x', main: '<p>Dit &quot;ceci&quot; et rien d’autre, assez long pour compter.</p>' }));
  assert.equal(complete.match(/content="Dit &quot;ceci&quot; et rien/g).length, 2);
  assert.match(avecDescription(page({ adresse: 'x' }).replace(/content=""/g, 'content')), /name="description" content="Un texte\."/);
  const propre = page({ adresse: 'x', description: 'La sienne' });
  assert.equal(avecDescription(propre), propre);
});

test('R475 : au sitemap, les seules pages sans noindex à leur adresse canonique ; aucun sitemap hors production', (t) => {
  const a = 'https://maverick-jdr.com/a/';
  assert.equal(adresseAuSitemap(page({ adresse: a }), a), a);
  assert.equal(adresseAuSitemap(page({ adresse: a, noindex: true }), a), null);
  assert.equal(adresseAuSitemap(page({ adresse: a }), 'https://maverick-jdr.com/b/'), null);
  for (const env of [prod, { SITE_MODE: 'test' }]) {
    const dossier = dossierTemporaire('referencement-', { t });
    for (const [nom, contenu] of [['a', page({ adresse: a })], ['b', page({ adresse: a })], ['_serveur', page({ adresse: 'https://maverick-jdr.com/_serveur/' })]]) {
      mkdirSync(join(dossier, nom));
      writeFileSync(join(dossier, nom, 'index.html'), contenu);
    }
    ecrireLeReferencement(dossier, { env });
    assert.match(readFileSync(join(dossier, 'a', 'index.html'), 'utf8'), /name="description" content="Un texte\."/);
    const sitemap = join(dossier, 'sitemap.xml');
    assert.equal(existsSync(sitemap), env === prod);
    if (env === prod) assert.deepEqual(readFileSync(sitemap, 'utf8').match(/<loc>[^<]*/g), [`<loc>${a}`]);
  }
});
