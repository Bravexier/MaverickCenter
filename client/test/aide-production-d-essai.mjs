// Une « production » d'essai pour les tests de la page Mise à jour : le dossier que le site de production publie (donnees/maverick.db et _serveur/version.json),
// son attestation dans le dossier partagé des métriques (sans elle, un paquet n'est pas figé) et la référence qu'un service reçoit (`{ production, propre }`,
// serveur/notes-de-version.mjs#lireReference). Module sans test (n'est pas un *.test.mjs).
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ecrireAttestation, fabriquerAttestation } from '../serveur/attestation.mjs';

/**
 * Pose sous `dossier` une production qui publie la base `regles` à la version X.Y.Z `version`, et son attestation (aucune fiche citée).
 * Rend { production, base, attestations, reference } : `reference` va dans le champ `reference` du service, `attestations` dans son champ du même nom.
 * @param {string} dossier
 * @param {string} regles la base que la production publie (une copie)
 * @param {{ version?: string, modifier?: (db: DatabaseSync) => void }} [o] `modifier` : un changement fait à la copie avant son attestation (ce que dev a changé depuis)
 */
export function produireUneProduction(dossier, regles, { version = '0.1.0', modifier = null } = {}) {
  const production = join(dossier, 'prod');
  const base = join(production, 'donnees', 'maverick.db');
  mkdirSync(join(production, 'donnees'), { recursive: true });
  mkdirSync(join(production, '_serveur'), { recursive: true });
  copyFileSync(regles, base);
  writeFileSync(join(production, '_serveur', 'version.json'), `${JSON.stringify({ version })}\n`);
  if (modifier) {
    const ecriture = new DatabaseSync(base);
    try {
      modifier(ecriture);
    } finally {
      ecriture.close();
    }
  }
  const attestations = join(dossier, 'metriques');
  const p = new DatabaseSync(base, { readOnly: true });
  try {
    ecrireAttestation(attestations, { ...fabriquerAttestation({ db: p, regles: base, version: { version }, preparation: { appliquee: true } }), citations: [] });
  } finally {
    p.close();
  }
  return { production, base, attestations, reference: { production, propre: regles } };
}
