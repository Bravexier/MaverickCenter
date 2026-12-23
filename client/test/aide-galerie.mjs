// Le monde d'essai de la galerie : une base SANS contenu (data/schema.sql seul), les comptes et les sessions d'essai, et de quoi y poser des fiches avec
// leur portrait (prétiré, joueur, détachée), un monstre et une magie. Les images sont celles de fixtures/portraits.json ; aucun nom de règle n'est lu.
//   mondeDeLaGalerie(t, { edition = true, depot = false })  → { db, appel, liste, une, journal, service, acces, pretire, joueur, detachee, monstre, magie, portrait }
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { traiter } from '../serveur/api.mjs';
import { ouvrirBaseVivante, preparerBaseVivante } from '../serveur/base-vivante.mjs';
import { appelantDe, enregistrerFiche } from '../serveur/fiches.mjs';
import { ficheVide } from '../src/lib/fiche-format.mjs';
import { poserLAcces } from './aide-acces-d-essai.mjs';
import { poserUnCompte } from './aide-compte-d-essai.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

export const IMAGES = JSON.parse(readFileSync(new URL('./fixtures/portraits.json', import.meta.url), 'utf8'));
export const COMPTES = [['u-createur', 'Créatrice', 'createur'], ['u-mj', 'Maître', 'mj'], ['u-a', 'Alice', 'joueur'], ['u-b', 'Bob', 'joueur']];
const SCHEMA = new URL('../../data/schema.sql', import.meta.url);

export function mondeDeLaGalerie(t, { edition = true, depot = false } = {}) {
  const dossier = dossierTemporaire('galerie', { t });
  const regles = join(dossier, 'maverick.db');
  const schema = new DatabaseSync(regles);
  schema.exec(readFileSync(SCHEMA, 'utf8'));
  schema.close();
  const db = ouvrirBaseVivante(preparerBaseVivante({ regles, dossier: join(dossier, 'db') }).chemin);
  t.after(() => db.close());
  const a = poserLAcces({ prefixe: 'galerie', edition, depot });
  for (const [id, nom, niveau] of COMPTES) poserUnCompte(db, id, nom, undefined, { niveau });
  const journal = [];
  // en production il n'y a ni porte ni clé
  const service = { edition, base: () => db, etat: () => ({ service: 'essai' }), journal: (l) => journal.push(l), dossier, acces: edition ? a.acces : null, connexion: a.connexion };
  const session = (niveau, u) => ({ cookie: a.session(niveau, { u }).cookie });
  const qui = {
    rien: {}, cle: depot ? a.avecDepot() : {}, createur: session('createur', 'u-createur'), mj: session('mj', 'u-mj'), a: session('joueur', 'u-a'), b: session('joueur', 'u-b'),
  };
  // le site de dev est fermé sous le niveau MJ : le lecteur ordinaire y est un MJ, en production un visiteur
  const lecteur = edition ? 'mj' : 'rien';
  const appel = (methode, chemin, { de = lecteur, corps, entetes = {} } = {}) => traiter({
    methode, chemin, entetes: { 'content-type': 'application/json', ...qui[de], ...entetes }, corps: corps === undefined ? undefined : JSON.stringify(corps),
  }, service);
  const liste = (de = lecteur) => {
    const r = appel('GET', '/api/galerie/', { de });
    return JSON.parse(r.brut).images;
  };
  const une = (de, id) => liste(de).find((i) => i.id === id);

  // des fiches de plus en plus récentes : « le premier prétiré » est le premier posé
  let minute = 0;
  const maintenant = () => new Date(Date.UTC(2026, 0, 1, 0, (minute += 1)));
  const fiche = (nom, image) => ({ ...ficheVide(nom), portrait: image, portrait_x: 0.5, portrait_y: 0.5, portrait_zoom: 1, notes: `Notes de ${nom}` });
  // les fiches sont posées comme celles d'avant la galerie : la ligne que leur enregistrement note (R447) est retirée, les essais posent les leurs
  const lignes = () => new Set(db.prepare('SELECT id FROM galerie_image').all().map((l) => l.id));
  const poser = (nom, image, options) => {
    const avant = lignes();
    const { id } = enregistrerFiche(db, fiche(nom, image), { maintenant: maintenant(), ...options }).personnage;
    for (const neuve of lignes()) if (!avant.has(neuve)) db.prepare('DELETE FROM galerie_image WHERE id = ?').run(neuve);
    return id;
  };
  const pretire = (nom, image) => poser(nom, image);
  const joueur = (u, nom, image, visibilite = 'privee') => {
    const id = poser(nom, image, { auCompte: true, appelant: appelantDe({ u, n: 'joueur' }) });
    db.prepare('UPDATE personnage SET visibilite = ? WHERE id = ?').run(visibilite, id);
    return id;
  };
  const detachee = (nom, image) => {
    const id = joueur('u-b', nom, image);
    db.prepare("UPDATE personnage SET nature = 'detachee', proprietaire_id = NULL WHERE id = ?").run(id);
    return id;
  };
  // sans le contenu dont elles dépendent : clés étrangères coupées le temps d'écrire
  const sansCles = (agir) => {
    db.exec('PRAGMA foreign_keys = OFF');
    try {
      agir();
    } finally {
      db.exec('PRAGMA foreign_keys = ON');
    }
  };
  let rang = 0;
  const monstre = (id, image) => sansCles(() => {
    rang += 1;
    db.prepare("INSERT INTO monstre_espece (id, nom, nom_cle, ordre, lettre, ep_brut, origine, source_ref) VALUES (?, ?, ?, ?, 'A', '1', 'monstres', 'essai')")
      .run(`espece-${id}`, `Espèce ${id}`, `espece-${id}`, rang);
    db.prepare("INSERT INTO monstre (id, espece_id, rang, nom, nom_cle, categorie, origine, source_ref, portrait) VALUES (?, ?, 1, ?, ?, 'boss', 'monstres', 'essai', ?)")
      .run(id, `espece-${id}`, `Monstre ${id}`, id, image);
  });
  const magie = (cle, nom, ordre) => sansCles(() => {
    db.prepare("INSERT INTO magie (id, nom, nom_cle, onglet, ordre, origine, source_ref, mono_magie) VALUES (?, ?, ?, 'essai', ?, 'magies', 'essai', 0)").run(`magies/${cle}`, nom, cle, ordre);
  });
  const portrait = (id) => db.prepare('SELECT image FROM personnage_portrait WHERE personnage_id = ?').get(id)?.image ?? null;
  return { db, appel, liste, une, journal, service, acces: a, pretire, joueur, detachee, monstre, magie, portrait };
}
