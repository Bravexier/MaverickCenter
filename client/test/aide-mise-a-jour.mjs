// Aide des tests qui écrivent une note de version dans une base du site de dev, ou posent un lancement de mise à jour. Convention (docs/serveur.md, « Mise à jour ») : un test ne suppose rien des notes
// que la base porte : les notes en attente et les versions prises sont lues. Module sans test (n'est pas un *.test.mjs).
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { controlerLeLancement, dossierDesLots, ecrireLancement, fichierPaquet, lireBrouillon } from '../serveur/notes-de-version.mjs';
import { trierVersions } from '../src/lib/notes-de-version.mjs';

/**
 * Une version X.Y qu'aucune note de la base `db` ne porte, au-dessus de toutes et au moins `plancher` : la note qu'un test écrit ne heurte jamais une note déjà
 * livrée ou en attente de livraison (clé primaire note_version.version).
 */
export function versionLibre(db, plancher = '0.2') {
  const prises = db.prepare('SELECT version FROM note_version').all().map((n) => n.version);
  const haute = trierVersions([...prises, plancher])[0];
  if (!prises.includes(haute)) return haute;
  const [x, y] = haute.split('.').map(Number);
  return `${x}.${y + 1}`;
}

/**
 * Fige un lancement d'essai comme le fait le service pour un paquet (serveur/paquet.mjs#figerPaquet), sans fabriquer de vrai paquet : les contrôles du lancement
 * (serveur/notes-de-version.mjs#controlerLeLancement : confirmation, place libre, cadence, adresse), un fichier `<id>.db` d'octets d'essai, le brouillon verrouillé,
 * l'état du lancement (`paquet`, `mode`, `empreinte` des octets). Pour les tests de la machine d'états du lancement. Rend l'état du lancement.
 */
export function figerLot(db, dossier, { versionDev, versionCible, instant, confirmation, adresse, etat = 'envoi', simulation = false, aLivrer = null, limites }) {
  const { recents } = controlerLeLancement(db, dossier, { instant, confirmation, adresse, simulation, aLivrer, ...(limites ? { limites } : {}) });
  const id = randomUUID();
  const octets = Buffer.from(`paquet d'essai ${id} (${versionDev})\n`);
  mkdirSync(dossierDesLots(dossier), { recursive: true });
  writeFileSync(fichierPaquet(dossier, id), octets);
  const brouillon = lireBrouillon(db);
  db.prepare(`INSERT INTO note_version_brouillon (id, texte, modifie_le, livraison_id) VALUES (1, NULL, NULL, ?)
              ON CONFLICT (id) DO UPDATE SET livraison_id = excluded.livraison_id`).run(id);
  return ecrireLancement(dossier, {
    lot: id, paquet: true, mode: simulation ? 'simulation' : 'mise-a-jour', empreinte: createHash('sha256').update(octets).digest('hex'), lance_le: instant, version_cible: versionCible,
    majeure: brouillon.majeure, modifications: 0, adresse: `${adresse}/api/mise-a-jour/lots/${id}/`, etat, simulation: Boolean(simulation), run: null, erreur: null, suivi_le: null,
    lancements_recents: recents,
  });
}
