// L'onglet /objets-legendaires/ et les fiches construites (dist/, R523), d'après la base qui les a construites : vide ou remplie d'objets. Aucun texte du
// contenu. Se saute sans dist/ (npm run build) ; la CI le lance après le build.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { adresseDeLaPageEnBase } from '../src/lib/adresses-db.mjs';
import { ouvrirBase } from '../src/lib/donnees.mjs';
import { attributEd } from '../src/lib/edition-modele.mjs';
import { fichierDeLEcuDObjet } from '../src/lib/ecus.mjs';
import { chargerObjetsLegendaires } from '../src/lib/objets-legendaires-db.mjs';
import { LORE_A_ECRIRE } from '../src/lib/objets-legendaires.mjs';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const onglet = join(dist, 'objets-legendaires', 'index.html');
const options = existsSync(onglet) ? {} : { skip: 'site non construit (npm run build)' };
const lire = (chemin) => readFileSync(join(dist, chemin), 'utf8');
const main = (html) => html.slice(html.indexOf('<main'), html.indexOf('</main>'));
const enAttribut = (t) => t.replaceAll('&', '&amp;').replaceAll('"', '&quot;');

test('l’onglet : la rubrique est le titre ; sans objet il le dit, sinon la liste compte ses deux groupes et montre le premier objet', options, () => {
  const { objets, armes, autres } = chargerObjetsLegendaires(ouvrirBase());
  const html = main(lire('objets-legendaires/index.html'));
  assert.match(html, /<h1[^>]*>Objets légendaires<\/h1>/);
  if (!objets.length) {
    assert.ok(html.includes('Aucun objet pour l’instant.'));
    assert.ok(!html.includes('data-obj-liste') && !html.includes('data-obj-fiche'));
    return;
  }
  assert.equal(html.match(/<li data-obj[ >]/g).length, objets.length);
  for (const [ancre, liste] of [['armes', armes], ['autres', autres]]) {
    assert.equal(html.includes(`id="${ancre}"`), liste.length > 0, ancre);
  }
  assert.equal(html.match(/aria-current="page"/g).length, 1);
  assert.match(html, /<h2[^>]*class="obj-fiche__nom"/);
  for (const o of objets) assert.ok(existsSync(join(dist, 'ecus', fichierDeLEcuDObjet(o.id))), `écu de ${o.id}`);
});

test('chaque fiche : son nom en titre, la liste avec elle marquée, ses champs modifiables et l’encart du Mode Super ; les autres pages du Codex ne changent pas', options, () => {
  const db = ouvrirBase();
  const { objets } = chargerObjetsLegendaires(db);
  for (const o of objets) {
    const html = main(lire(join(adresseDeLaPageEnBase(db, o.id), 'index.html')));
    assert.match(html, /<h1[^>]*class="obj-fiche__nom"/, o.id);
    assert.equal(html.match(/aria-current="page"/g).length, 1, o.id);
    for (const colonne of ['mode_super_effet', 'lore_origine']) assert.ok(html.includes(enAttribut(attributEd('objet_legendaire', { page_id: o.id }, colonne))), `${o.id} ${colonne}`);
    if (o.principal) assert.ok(html.includes(enAttribut(attributEd('objet_legendaire_bloc', { page_id: o.id, rang: 1 }, 'texte'))), o.id);
    assert.ok(html.includes(`data-ed-corps="${o.id}"`), o.id);
    assert.equal(html.includes('data-obj-invite'), o.sans_lore, `${o.id} : lore à écrire`);
    assert.equal(html.includes(`data-obj-attente="${LORE_A_ECRIRE}"`), o.sans_lore, `${o.id} : le texte que la surcouche ne montre pas`);
    // le dessin : une figure seulement si l'objet désigne une image, cachée tant que la galerie ne l'a pas rendue
    const figure = html.match(/<figure class="obj-dessin"[^>]*>/)?.[0];
    assert.equal(Boolean(figure), Boolean(o.illustration), `${o.id} : dessin`);
    if (figure) {
      assert.ok(figure.includes(`data-obj-dessin="${o.illustration}"`), o.id);
      assert.match(figure, /\shidden[\s=>]/, `${o.id} : cachée au départ`);
    }
    if (o.figure) assert.match(html, new RegExp(`class="[^"]*obj-fiche--figure-${o.figure}[ "]`), `${o.id} : les teintes de sa figure, même avec des magies`);
  }
  const autre = db.prepare("SELECT id FROM page WHERE id LIKE 'lore/%' AND id NOT IN (SELECT page_id FROM objet_legendaire) ORDER BY id").all()
    .find((p) => existsSync(join(dist, adresseDeLaPageEnBase(db, p.id), 'index.html')));
  assert.ok(!lire(join(adresseDeLaPageEnBase(db, autre.id), 'index.html')).includes('data-obj-fiche'), autre.id);
});
