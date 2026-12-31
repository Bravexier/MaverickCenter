// Objets légendaires (R523) : la lecture pour les pages (lib/objets-legendaires-db.mjs), la découpe des textes (lib/objets-legendaires.mjs) et les filtres
// de la liste (lib/objets-legendaires-filtre.mjs). Objets et textes inventés ; la base est le schéma seul, garni de lignes d'essai.
//   node --test test/objets-legendaires.test.mjs
import assert from 'node:assert/strict';
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { A_COMPLETER } from '../serveur/edition.mjs';
import { ADRESSES_FIXES } from '../src/lib/adresses-db.mjs';
import { trouverRacine, cheminBase } from '../src/lib/donnees.mjs';
import { TABLES } from '../src/lib/edition-modele.mjs';
import {
  armesDOrigine, bonusDegatsDuModeSuper, chargerObjetsLegendaires, PAGE_DU_MODE_SUPER, reglesDuModeSuper,
} from '../src/lib/objets-legendaires-db.mjs';
import {
  avecCapitale, caracteristiquesRemplies, COLONNES_DES_CARACTERISTIQUES, decouperUnEffet, formeDuBloc, LORE_A_ECRIRE, magieDuTitre, magiesCitees, pasDeLore,
  structurerLesEffets,
} from '../src/lib/objets-legendaires.mjs';
import { objetGarde } from '../src/lib/objets-legendaires-filtre.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const MAGIES = [{ id: 'm/a', nom: 'Sang' }, { id: 'm/b', nom: 'Espace/Temps' }, { id: 'm/c', nom: 'Glace' }];

test('« pas de lore » : vide ou le texte d’attente du service', () => {
  assert.equal(LORE_A_ECRIRE, A_COMPLETER);
  for (const corps of [null, '', '  \n', `${A_COMPLETER}\n`]) assert.equal(pasDeLore(corps), true, JSON.stringify(corps));
  assert.equal(pasDeLore('Un récit.'), false);
});

test('un effet « Titre : suite » ; une phrase à deux-points n’a pas de titre ; la magie que nomme le titre', () => {
  assert.deepEqual(decouperUnEffet('Titre d’essai : une suite'), { titre: 'Titre d’essai', suite: 'une suite' });
  assert.equal(decouperUnEffet('Une phrase. Puis : la suite').titre, null);
  assert.equal(decouperUnEffet(`${'mot '.repeat(20)}: suite`).titre, null);
  assert.equal(decouperUnEffet('Sans titre').suite, 'Sans titre');
  assert.equal(magieDuTitre('Sang/Pierre', MAGIES).id, 'm/a');
  assert.equal(magieDuTitre('Espace/Temps/Pierre', MAGIES).id, 'm/b');
  assert.equal(magieDuTitre('{{glace|Glace}}', MAGIES).id, 'm/c');
  assert.equal(magieDuTitre('Sangsue/Pierre', MAGIES), null);
});

test('au moins huit puces à titre d’affilée passent sur deux colonnes, les autres gardent la largeur', () => {
  const titrees = (n) => Array.from({ length: n }, (_, i) => `- ${i ? `Titre ${i}` : 'Sang/Pierre'} : valeur`).join('\n');
  const morceaux = structurerLesEffets(`Intro.\n\n- avant\n${titrees(8)}\n- après`, MAGIES);
  assert.deepEqual(morceaux.map((m) => [m.type, m.puces?.length]), [['paragraphe', undefined], ['puces', 1], ['colonnes', 8], ['puces', 1]]);
  assert.equal(morceaux[2].puces[0].magie.id, 'm/a');
  assert.equal(morceaux[2].puces[1].magie, null);
  assert.deepEqual(structurerLesEffets(titrees(7), MAGIES).map((m) => [m.type, m.puces.length]), [['puces', 7]]);
  assert.deepEqual(structurerLesEffets(null), []);
});

test('carte ou étape, magies de la magie requise, caractéristiques dans l’ordre de la fiche', () => {
  assert.equal(formeDuBloc({ titre: 'Phase' }), 'etape');
  assert.equal(formeDuBloc({ titre: 'Forme', poids: '2' }), 'carte');
  assert.deepEqual(magiesCitees('glace et {{sang|Sang}}', MAGIES).map((m) => m.id), ['m/c', 'm/a']);
  assert.deepEqual(magiesCitees(null, MAGIES), []);
  const remplies = caracteristiquesRemplies({ alignement: 'bon', degats: '+1', competence: 'les-deux' });
  assert.deepEqual(remplies.map((c) => c.colonne), ['degats', 'competence', 'alignement']);
  assert.deepEqual(remplies.map((c) => c.affichee), ['+1', 'Lourde / Légère', 'Bon']);
  for (const c of COLONNES_DES_CARACTERISTIQUES) assert.ok(TABLES.objet_legendaire_bloc.colonnes[c], c);
  assert.equal(avecCapitale('{{cle|une}} chose'), '{{cle|Une}} chose');
  assert.equal(avecCapitale('{{cle}} chose'), '{{cle}} chose');
});

test('filtres de la liste : tous les mots, sans accent ni casse ; lore à écrire, Mode Super manquant', () => {
  const objet = { cherche: "epee d'essai sang", sans_lore: true, sans_mode_super: false };
  assert.ok(objetGarde(objet, { q: ' ÉPÉE  Sang ' }));
  assert.ok(objetGarde(objet, { q: 'd’essai', filtre: 'lore' }));
  assert.ok(!objetGarde(objet, { q: 'sang glace' }));
  assert.ok(!objetGarde(objet, { filtre: 'super' }));
});

const vide = () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  db.exec(readFileSync(join(trouverRacine(), 'data', 'schema.sql'), 'utf8'));
  return db;
};

test('tables vides : aucune erreur ; l’adresse de la rubrique est une route où un mot-clé peut mener', () => {
  const db = vide();
  const { objets, comptes } = chargerObjetsLegendaires(db);
  assert.deepEqual(objets, []);
  assert.equal(comptes.total, 0);
  assert.deepEqual(armesDOrigine(db), []);
  assert.equal(bonusDegatsDuModeSuper(db), null);
  assert.equal(reglesDuModeSuper(db), null);
  assert.ok(ADRESSES_FIXES.includes('/objets-legendaires/'));
});

// Une copie jetable de la base du contenu fourni, où l'on ajoute des objets d'essai.
let numero = 0;
const dossier = dossierTemporaire('objets-legendaires');
const copie = () => {
  const chemin = join(dossier, `copie-${(numero += 1)}.db`);
  copyFileSync(cheminBase({ sansExemples: false }), chemin);
  return new DatabaseSync(chemin);
};
const inserer = (db, table, o) => db.prepare(`INSERT INTO ${table} (${Object.keys(o).join(', ')}) VALUES (${Object.keys(o).map(() => '?').join(', ')})`).run(...Object.values(o));

test('les objets : ordre alphabétique, Armes et Autres, blocs et magies triés par rangs discontinus, texte cherché sans balises', () => {
  const db = copie();
  db.exec('DELETE FROM objet_legendaire_bloc; DELETE FROM objet_legendaire_magie; DELETE FROM objet_legendaire');
  const [p1, p2] = db.prepare("SELECT id FROM page WHERE type = 'lore' ORDER BY id LIMIT 2").all().map((p) => p.id);
  db.prepare('UPDATE page SET titre = ?, corps_md = ? WHERE id = ?').run('Zeste d’essai', 'Un récit.', p1);
  db.prepare('UPDATE page SET titre = ?, corps_md = ? WHERE id = ?').run('Écharde d’essai', `${A_COMPLETER}\n`, p2);
  const [a, b] = db.prepare('SELECT id, nom FROM magie ORDER BY ordre LIMIT 2').all();
  inserer(db, 'objet_legendaire', { page_id: p1, categorie: 'arme', figure: 'epee', arme_origine: 'Choix d’essai', mode_super_effet: 'Effet **unique**' });
  inserer(db, 'objet_legendaire', { page_id: p2, categorie: 'autre' });
  inserer(db, 'objet_legendaire_magie', { page_id: p1, rang: 7, magie_id: a.id });
  inserer(db, 'objet_legendaire_magie', { page_id: p1, rang: 3, magie_id: b.id });
  inserer(db, 'objet_legendaire_bloc', { page_id: p1, rang: 9, titre: 'Forme du super', mode_super: 1 });
  inserer(db, 'objet_legendaire_bloc', { page_id: p1, rang: 5, titre: 'Phase' });
  inserer(db, 'objet_legendaire_bloc', { page_id: p1, rang: 1, type_objet: 'Lame d’essai', magie_requise: a.nom, texte: '- Titre : suite' });

  const { objets, armes, autres, comptes } = chargerObjetsLegendaires(db);
  assert.deepEqual(objets.map((o) => o.id), [p2, p1]);
  assert.deepEqual([armes.map((o) => o.id), autres.map((o) => o.id)], [[p1], [p2]]);
  assert.deepEqual(comptes, { total: 2, armes: 1, autres: 1, sans_lore: 1, sans_mode_super: 1 });
  const o = armes[0];
  assert.deepEqual(o.magies.map((m) => m.id), [b.id, a.id]);
  assert.deepEqual(o.blocs.map((x) => x.rang), [1, 5, 9]);
  assert.deepEqual([o.principal.rang, o.suite.map((x) => x.rang), o.formes_super.map((x) => x.rang)], [1, [5], [9]]);
  assert.deepEqual(o.principal.magies.map((m) => m.id), [a.id]);
  assert.equal(o.type_objet, 'Lame d’essai');
  assert.match(o.adresse, /^\/lore\/[^/]+\/$/);
  assert.ok(objetGarde(o, { q: 'effet unique phase lame' }));
  assert.equal(autres[0].principal, null);
  db.close();
});

test('arme d’origine : les familles à maîtrise, sans les armes de monstres ; règles du Mode Super sans la partie « Objets »', () => {
  const db = copie();
  const familles = armesDOrigine(db);
  assert.ok(familles.length);
  const proposees = familles.flatMap((f) => f.armes.map((x) => x.id));
  const attendues = db.prepare('SELECT count(*) AS n FROM arme a JOIN arme_famille f ON f.id = a.famille_id WHERE f.maitrisable = 1 AND a.de_monstre = 0').get().n;
  assert.equal(proposees.length, attendues);
  db.prepare('UPDATE arme SET de_monstre = 1 WHERE id = ?').run(proposees[0]);
  assert.ok(!armesDOrigine(db).some((f) => f.armes.some((x) => x.id === proposees[0])));

  const corps = 'Début.\n\n## Bonus\n\nReste.\n\n## Objets\n\n| Objet |\n| --- |\n| retiré |\n\n### Détail retiré\n\n## Après\n\nGardé.';
  if (!db.prepare('SELECT 1 FROM page WHERE id = ?').get(PAGE_DU_MODE_SUPER)) return void db.close();
  db.prepare('UPDATE page SET corps_md = ? WHERE id = ?').run(corps, PAGE_DU_MODE_SUPER);
  assert.equal(reglesDuModeSuper(db).markdown.replace(/\n+/g, '\n'), 'Début.\n## Bonus\nReste.\n## Après\nGardé.');
  db.close();
});
