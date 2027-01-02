// Le personnage que lance /roll (décision R526 ; docs/serveur.md, « Commandes du robot ») : un compte → un personnage au plus (table `personnage_choisi`, migration
// 0208). Seuls ses propres personnages comptent (nature `joueur`, `proprietaire_id` = le compte) : jamais un prétiré, une fiche détachée, ni une fiche qu'il voit
// sans la posséder. La base ne vérifie pas la propriété : elle est vérifiée ici, à l'écriture ET à chaque lecture. Une base restée à un ancien schéma n'a pas la
// table : aucun choix n'est lu ni écrit, rien ne casse.

const SIENS = "p.nature = 'joueur' AND p.proprietaire_id = ?";

const aLaTable = (db) => Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'personnage_choisi'").get());

/** Le compte du site du titulaire Discord `discordId` : `{ id, niveau }`, ou null (jamais connecté au site). Jamais créé ici. */
export function compteDuDiscord(db, discordId) {
  const c = db.prepare('SELECT id, niveau FROM utilisateur WHERE discord_id = ?').get(String(discordId));
  return c ? { id: c.id, niveau: c.niveau } : null;
}

/** Les personnages du compte, par ordre alphabétique : [{ id, nom }]. */
export function personnagesDuCompte(db, compte) {
  return db.prepare(`SELECT p.id, p.nom FROM personnage p WHERE ${SIENS}`).all(compte)
    .map((p) => ({ id: p.id, nom: p.nom ?? '' }))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || String(a.id).localeCompare(String(b.id)));
}

/** L'identifiant du personnage choisi par le compte, s'il est toujours à lui, sinon null. */
export function personnageChoisi(db, compte) {
  if (!aLaTable(db)) return null;
  return db.prepare(`SELECT c.personnage_id AS id FROM personnage_choisi c JOIN personnage p ON p.id = c.personnage_id WHERE c.utilisateur_id = ? AND ${SIENS}`)
    .get(compte, compte)?.id ?? null;
}

/** Enregistre le choix du compte. Faux : le personnage n'est pas à lui, ou la base n'a pas la table ; rien n'est alors écrit. */
export function choisirPersonnage(db, compte, personnageId) {
  if (!aLaTable(db) || !db.prepare(`SELECT 1 FROM personnage p WHERE p.id = ? AND ${SIENS}`).get(personnageId, compte)) return false;
  db.prepare('INSERT INTO personnage_choisi (utilisateur_id, personnage_id) VALUES (?, ?) ON CONFLICT (utilisateur_id) DO UPDATE SET personnage_id = excluded.personnage_id')
    .run(compte, personnageId);
  return true;
}

/** Le personnage d'un jet : celui choisi ; sans choix, l'unique ; sinon null (il faut choisir). `liste` : personnagesDuCompte. */
export const personnageDuJet = (db, compte, liste) => personnageChoisi(db, compte) ?? (liste.length === 1 ? liste[0].id : null);
