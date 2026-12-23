// Le recalcul puis l'ancrage après chaque installation (R348, serveur/apres-installation.mjs) : une fois par version, appliqués aussitôt avec la clé de dépôt posée,
// proposés sinon ; ce qui n'a pas pu aller au bout recommence au démarrage suivant. Le recalcul et l'ancrage eux-mêmes sont testés ailleurs
// (serveur-edition-lots*, serveur-edition-ancrage*) : ici, des remplaçants qui notent leurs appels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { creerApresInstallation, derniereVersionTraitee, FICHIER_APRES_INSTALLATION, PAR_L_INSTALLATION } from '../serveur/apres-installation.mjs';
import { ErreurEdition } from '../serveur/edition.mjs';
import { MOTIF_DU_GEL } from '../serveur/edition-ancrage-lots.mjs';
import { dossierTemporaire } from './aide-dossier-temporaire.mjs';

const RESULTAT_D_ANCRAGE = { lots: [{ id: 'a1' }], arret: null, suite: false, a_trancher: [{ nom: 'x' }], ecartees: [], comptes: {} };

/** Un travail d'après installation avec des remplaçants ; `appels` note dans l'ordre ce qui a été lancé et avec quelles options. */
function preparer(t, { version = '1.2.3', direct = true, gele = false, base = {}, recalcul = null, ancrage = null } = {}) {
  const dossier = dossierTemporaire('apres-installation', { t });
  const appels = [];
  const journal = [];
  const travail = creerApresInstallation({
    dossier, version, delai: 0, journal: (m) => journal.push(m),
    base: () => base,
    acces: { depotDirectPose: () => direct },
    gel: { refus: () => (gele ? { statut: 503 } : null) },
    recalculer: async (_base, options) => {
      appels.push(['recalcul', options]);
      if (recalcul instanceof Error) throw recalcul;
      return recalcul ?? { lot: { id: 'r1', etat: direct ? 'applique' : 'propose' }, recalcul: { ecarts: 2, pages_examinees: 40 } };
    },
    ancrer: (_base, options, surFin) => {
      appels.push(['ancrage', options]);
      if (ancrage instanceof Error) throw ancrage;
      setImmediate(() => surFin(ancrage ?? { resultat: RESULTAT_D_ANCRAGE, erreur: null }));
    },
  });
  return { dossier, appels, journal, travail };
}

test('après installation : le recalcul, puis l’ancrage, appliqués aussitôt avec la clé de dépôt ; la version est retenue', async (t) => {
  const { dossier, appels, travail } = preparer(t);
  const r = await travail.passer();
  assert.equal(r.fait, true);
  assert.deepEqual(appels.map(([quoi]) => quoi), ['recalcul', 'ancrage']);
  assert.equal(appels[0][1].par, PAR_L_INSTALLATION);
  assert.equal(appels[1][1].par, PAR_L_INSTALLATION);
  assert.equal(derniereVersionTraitee(dossier), '1.2.3');
  const retenu = JSON.parse(readFileSync(join(dossier, FICHIER_APRES_INSTALLATION), 'utf8'));
  assert.deepEqual(retenu.recalcul, { ecarts: 2, pages_examinees: 40, lot: 'r1', etat: 'applique' });
  assert.equal(retenu.ancrage.a_trancher, 1);
});

test('après installation : une version déjà traitée ne refait rien ; une nouvelle version, si', async (t) => {
  const { dossier, appels, travail } = preparer(t);
  writeFileSync(join(dossier, FICHIER_APRES_INSTALLATION), JSON.stringify({ version: '1.2.3' }));
  assert.deepEqual(await travail.passer(), { fait: false, raison: 'deja_fait' });
  assert.equal(appels.length, 0);
  writeFileSync(join(dossier, FICHIER_APRES_INSTALLATION), JSON.stringify({ version: '1.2.2' }));
  assert.equal((await travail.passer()).fait, true);
  assert.equal(appels.length, 2);
});

test('après installation : sans clé de dépôt posée, les lots sont déposés en proposition (aucun `par`)', async (t) => {
  const { appels, travail } = preparer(t, { direct: false });
  assert.equal((await travail.passer()).fait, true);
  assert.equal(appels[0][1].par, undefined);
  assert.equal(appels[1][1].par, undefined);
});

test('après installation : base absente ou écritures gelées, rien n’est lancé ni retenu', async (t) => {
  for (const reglage of [{ base: null }, { gele: true }]) {
    const { dossier, appels, travail } = preparer(t, reglage);
    assert.equal((await travail.passer()).fait, false);
    assert.equal(appels.length, 0);
    assert.equal(existsSync(join(dossier, FICHIER_APRES_INSTALLATION)), false);
  }
});

test('après installation : une panne du recalcul ou de l’ancrage remet le travail au démarrage suivant', async (t) => {
  const panne = preparer(t, { recalcul: new Error('disque plein') });
  assert.deepEqual(await panne.travail.passer(), { fait: false, raison: 'recalcul' });
  assert.equal(panne.appels.length, 1, 'l’ancrage ne part pas après une panne du recalcul');
  assert.equal(derniereVersionTraitee(panne.dossier), null);

  const ancrage = preparer(t, { ancrage: { resultat: null, erreur: { statut: 500, message: 'panne' } } });
  assert.equal((await ancrage.travail.passer()).raison, 'ancrage');
  assert.equal(derniereVersionTraitee(ancrage.dossier), null);

  const deja = preparer(t, { ancrage: new ErreurEdition(409, 'La préparation de l’ancrage tourne déjà : attendez sa fin.') });
  assert.equal((await deja.travail.passer()).raison, 'ancrage');
  assert.equal(derniereVersionTraitee(deja.dossier), null);
});

test('après installation : un recalcul refusé (409) n’empêche pas l’ancrage, et la version est retenue', async (t) => {
  const { dossier, appels, travail } = preparer(t, { recalcul: new ErreurEdition(409, 'Le lot est refusé, rien n’est écrit : …') });
  const r = await travail.passer();
  assert.equal(r.fait, true);
  assert.deepEqual(appels.map(([quoi]) => quoi), ['recalcul', 'ancrage']);
  assert.match(r.recalcul.refus, /refusé/);
  assert.equal(derniereVersionTraitee(dossier), '1.2.3');
});

test('après installation : un ancrage arrêté par le gel recommence au démarrage suivant ; arrêté par un refus, il est retenu', async (t) => {
  const gel = preparer(t, { ancrage: { resultat: { ...RESULTAT_D_ANCRAGE, arret: { titre: 'Lot 2', motif: MOTIF_DU_GEL } }, erreur: null } });
  assert.equal((await gel.travail.passer()).raison, 'gel');
  assert.equal(derniereVersionTraitee(gel.dossier), null);

  const refus = preparer(t, { ancrage: { resultat: { ...RESULTAT_D_ANCRAGE, arret: { titre: 'Lot 2', motif: 'ligne 3 du lot : refusée' } }, erreur: null } });
  assert.equal((await refus.travail.passer()).fait, true);
  assert.equal(derniereVersionTraitee(refus.dossier), '1.2.3');
});

test('après installation : deux passages simultanés n’en font qu’un ; arreter rend la main', async (t) => {
  const { appels, travail } = preparer(t);
  const [a, b] = await Promise.all([travail.passer(), travail.passer()]);
  assert.equal(a, b);
  assert.equal(appels.length, 2);
  assert.equal(await travail.arreter(), null);
});
