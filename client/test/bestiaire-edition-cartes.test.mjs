// Mode modification et cartes chargées à la demande (src/scripts/edition/bestiaire.mjs) : une carte arrivée après le démarrage de l'éditeur reçoit les
// lignes en attente et celles enregistrées dans la session avant d'être montrée (sinon une valeur périmée serait montrée, puis réenregistrée).
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { attributEd } from '../src/lib/edition-modele.mjs';
import { el, fauxDocument } from './aide-faux-dom.mjs';

// les feuilles de style que Vite importe en texte (`?raw`) : vides ici
registerHooks({ load: (url, contexte, suite) => (url.includes('.css') ? { format: 'module', source: "export default '';", shortCircuit: true } : suite(url, contexte)) });

const CLE = { monstre_id: 'monstres/a', rang: 3 };
const carte = () => el('article', { class: 'bcarte', id: 'carte-a', 'data-fragment': '/c/a.json' },
  el('div', { 'data-ed-lecture': attributEd('monstre_rubrique', CLE, 'texte') }, 'construit'));

test('une carte chargée après le démarrage reçoit les lignes en attente, puis les enregistrements de la session', async () => {
  const document = fauxDocument();
  globalThis.document = document;
  const { bestiaire } = await import('../src/scripts/edition/bestiaire.mjs');
  const ed = { enEdition: false, editeurs: new Map(), rendre: (e, ligne) => (e.textContent = ligne.texte), cadres() {} };
  await bestiaire.surcouche(ed, [{ table: 'monstre_rubrique', cle: CLE, ligne: { texte: 'en attente' } }]);

  const charger = async () => {
    const c = carte();
    document.body.append(c);
    const attentes = [];
    document.dispatchEvent(new CustomEvent('bestiaire:carte-chargee', { detail: { carte: c, attendre: (p) => attentes.push(p) } }));
    assert.equal(attentes.length, 1, 'la page attend la préparation avant de montrer la carte');
    await Promise.all(attentes);
    const texte = c.textContent;
    c.remove();
    return texte;
  };
  assert.equal(await charger(), 'en attente');
  bestiaire.ligne(ed, 'monstre_rubrique', CLE, { texte: 'enregistré' });
  assert.equal(await charger(), 'enregistré');
});
