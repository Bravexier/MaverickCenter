// Le portrait d'une carte du bestiaire (lib/bestiaire-rendu.mjs, qui le réexporte). À part du reste du rendu : le script du mode modification
// (src/scripts/edition/bestiaire.mjs) n'importe que lui. S'il importait lib/bestiaire-rendu.mjs, il atteindrait lib/bestiaire-filtres.mjs, que le
// script de la page importe aussi : le build en ferait un module partagé, importé par le script de la page, que la version portable refuse (un seul
// fichier sans import, test/bestiaire-html.test.mjs).
import { cadrageDe, dimensionsDuPortrait, empreinte, styleDuCadrage } from './portrait.mjs';

const ENTITES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const e = (texte) => String(texte ?? '').replace(/[&<>"']/g, (c) => ENTITES[c]);

/**
 * Le portrait d'une carte, ou d'une espèce sans carte (demande du propriétaire : « enregistrer le portrait de la même manière que dans la feuille de
 * personnage », migration 0033) : le carré cadré de l'image, sans script (lib/portrait.mjs#styleDuCadrage : cadre carré, image placée en pourcentages),
 * ou le logo en attendant (`logo` : son adresse). `portrait` : { donnees, x, y, zoom } (lib/bestiaire-db.mjs) ; `adresse(donnees)` : l'adresse de
 * l'image — le fichier publié au build (lib/portraits-publies.mjs), la data URL dans le mode modification ; sans adresse (le service rend
 * la carte d'un monstre créé depuis la construction), le logo, et le mode modification charge l'image (src/scripts/edition/bestiaire.mjs).
 * `data-portrait` : l'empreinte de l'image affichée et son cadrage (vide : le logo), `data-ed-portrait` : la ligne qui le porte.
 */
export function htmlDuPortrait({ table, cle, nom, portrait }, { logo, adresse = null, variantes = null }) {
  const src = portrait && adresse ? adresse(portrait.donnees) : null;
  const ligne = ` data-ed-portrait="${e(JSON.stringify([table, cle]))}" data-logo="${e(logo)}"${variantes ? ` data-variantes="${variantes}"` : ''}`;
  if (!src) {
    return `<figure class="bcarte__portrait" data-portrait="" data-vide${ligne}><div class="bcarte__cadre">`
      + `<img src="${e(logo)}" alt="" width="319" height="320" loading="lazy" decoding="async"></div><figcaption>Portrait à venir</figcaption></figure>`;
  }
  const cadrage = cadrageDe(portrait);
  const style = styleDuCadrage(cadrage, dimensionsDuPortrait(portrait.donnees));
  return `<figure class="bcarte__portrait" data-portrait="${e(empreinteDuPortrait(portrait))}"${ligne}><div class="bcarte__cadre">`
    + `<img src="${e(src)}" alt="${e(`Portrait : ${nom}`)}" style="${e(style)}" loading="lazy" decoding="async"></div></figure>`;
}

/** Ce que montre un portrait : l'empreinte de l'image et son cadrage (« 3f2a…9c:0.5:0.5:1 ») ; '' sans image. */
export const empreinteDuPortrait = (portrait) => {
  if (!portrait?.donnees && !portrait?.empreinte) return '';
  const c = cadrageDe(portrait);
  return `${portrait.empreinte ?? empreinte(portrait.donnees)}:${c.x}:${c.y}:${c.zoom}`;
};
