// GET /api/fiche/regles/ : les règles de la page /fiche/ (lib/fiche-regles.mjs#chargerReglesDeFiche) lues dans la base VIVANTE (R367, chantier 14 : une valeur
// chiffrée du moteur modifiée sur le site de dev doit changer le calcul de la fiche sans attendre la reconstruction des pages). Le site construit garde son
// /fiche/regles.json (src/pages/fiche/regles.json.ts), fabriqué au build : le script de la page essaie cette route d'abord et s'y replie (lib/fiche-regles-source.mjs).
// Le résultat est gardé tant que la base vivante n'a pas changé : sa clé est l'état du journal du contenu (serveur/extrait.mjs#lignesDuJournal : modifications,
// lots, historique, notes — celle que prend aussi l'extrait) et la version du schéma ; une base vivante refaite (mise à jour, recalcul) est un autre objet, donc un
// autre cache. Une écriture, une annulation de ligne et un lot appliqué changent le journal : la clé change, les règles sont relues.
import { createHash } from 'node:crypto';
import { chargerReglesDeFiche } from '../src/lib/fiche-regles.mjs';
import { lignesDuJournal } from './extrait.mjs';

const caches = new WeakMap();

/** La clé de changement des règles de la base vivante : quelques requêtes sur le journal, jamais le contenu. */
export function cleDesReglesDeLaFiche(db) {
  const hachage = createHash('sha256');
  hachage.update(`${db.prepare('PRAGMA user_version').get().user_version}\n`);
  lignesDuJournal(db, hachage);
  return hachage.digest('hex').slice(0, 32);
}

/**
 * Les règles de la fiche de la base vivante, en JSON : { version, texte } (`version` : la clé de changement, l'ETag de la réponse). Refaites seulement si la clé
 * a changé depuis le dernier appel sur cette base.
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function reglesDeLaBaseVivante(db) {
  const cle = cleDesReglesDeLaFiche(db);
  const gardees = caches.get(db);
  if (gardees?.cle === cle) return gardees;
  const texte = JSON.stringify(chargerReglesDeFiche(db));
  const fait = { cle, version: `${cle}-${createHash('sha256').update(texte).digest('hex').slice(0, 12)}`, texte };
  caches.set(db, fait);
  return fait;
}
