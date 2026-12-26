// Le mode modification d'une page dans un faux navigateur (test/aide-faux-dom.mjs) : le vrai éditeur (src/scripts/edition/editeur.mjs) et le vrai script de la
// page, face à un faux service qui lit et réécrit des lignes d'essai.
import { registerHooks } from 'node:module';
import { setImmediate as laisserFaire } from 'node:timers/promises';
import { attributEd, cleDeLigne } from '../src/lib/edition-modele.mjs';
import { cliquer, el, Element, fauxDocument } from './aide-faux-dom.mjs';

// les feuilles de style que Vite importe en texte (`?raw`) : vides ici
registerHooks({ load: (url, contexte, suite) => (url.includes('.css') ? { format: 'module', source: "export default '';", shortCircuit: true } : suite(url, contexte)) });
const { demarrer } = await import('../src/scripts/edition/editeur.mjs');
let numero = 0;

/** Le service, réduit à ce que l'éditeur demande : les lignes de la base, lues à l'entrée en mode modification et réécrites par un enregistrement. */
function fauxService(lignes) {
  const base = new Map(lignes.map(({ table, ligne }) => [cleDeLigne(table, { id: ligne.id }), ligne]));
  const lire = ({ table, cle }) => ({ table, cle, ligne: base.get(cleDeLigne(table, cle)) });
  const reponses = {
    '/api/edition/listes/': () => ({ motsCles: [] }),
    '/api/edition/en-attente/': () => ({ lignes: [] }),
    '/api/edition/lignes/': (corps) => ({ lignes: corps.lignes.map(lire) }),
    '/api/edition/': ({ operations }) => {
      for (const { table, cle, valeurs } of operations) base.set(cleDeLigne(table, cle), { ...lire({ table, cle }).ligne, ...valeurs });
      return { lignes: operations.map(lire), modifications: operations.length };
    },
  };
  return async (adresse, { body }) => ({ ok: true, status: 200, json: async () => reponses[adresse](body && JSON.parse(body)) });
}

/**
 * Ouvre une page d'essai et son script, puis l'éditeur ; rend de quoi lire ses cases et faire les gestes du mode modification.
 * @param {import('node:test').TestContext} t  le test : son horloge est figée, l'éditeur retirant ses annonces au bout de 6 s
 * @param {{ script: string, evenement: string, racine: Element, lignes: { table: string, ligne: object }[] }} page  le script de la page
 *   (`src/scripts/<script>.mjs`), l'évènement qui lui fait refaire ses calculs, la page et les lignes de la base que ses cases affichent
 */
export async function ouvrirLaPage(t, { script, evenement, racine, lignes }) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const edition = el('div', { 'data-edition': '', 'data-api': '/api/', 'data-page': 'essai', 'data-base': '/' });
  const document = fauxDocument(racine, edition);
  Object.assign(globalThis, {
    document, Element, window: new EventTarget(), location: new URL('http://site/essai/'), history: { state: null, replaceState() {} }, fetch: fauxService(lignes),
    CSS: { escape: (t) => String(t).replace(/["\\]/g, '\\$&') },
    Option: class extends Element {
      constructor(texte, valeur) { super('option', { value: valeur }, [texte]); }
    },
  });
  await import(`../src/scripts/${script}.mjs?essai=${(numero += 1)}`);
  document.dispatchEvent(new CustomEvent(evenement));
  demarrer(edition);
  await laisserFaire();
  const cliquerSur = async (bouton) => {
    cliquer(document.querySelector(bouton));
    await laisserFaire();
  };
  return {
    textes: (cases) => racine.querySelectorAll(cases).map((c) => c.textContent.replace(/\s/g, ' ')),
    saisie: (table, id, colonne) => racine.querySelectorAll('[data-ed]').find((c) => c.dataset.ed === attributEd(table, { id }, colonne)).querySelector('.ed-saisie'),
    choisir: (bouton) => cliquer(racine.querySelector(bouton), racine),
    enModification: () => document.body.classList.contains('ed-mode'),
    crayon: () => cliquerSur('.ed-crayon'),
    enregistrer: () => cliquerSur('.ed-confirmer'),
  };
}
