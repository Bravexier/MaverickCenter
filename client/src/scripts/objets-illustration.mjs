// Le dessin de la fiche d'un objet légendaire : lu dans la galerie du site, seulement si la fiche en désigne un. La figure reste cachée, et le texte garde
// toute la largeur, sans image à montrer ou sans service. À part de scripts/objets-legendaires.mjs : ses imports sont ceux de la galerie, et la version
// portable (sans service) le remplace par un module vide (astro.config.mjs).
import { altDuDessin, imageDuDessin, legendeDuDessin } from '../lib/objets-legendaires-illustration.mjs';

const DELAI = 8000; // un service muet : pas de dessin

async function montrer(figure) {
  const { objDessin: id, nom, api } = figure.dataset;
  try {
    const reponse = await fetch(`${api}galerie/`, { signal: AbortSignal.timeout(DELAI) });
    if (!reponse.ok) return;
    const image = imageDuDessin((await reponse.json()).images, id);
    if (!image) return;
    const img = figure.querySelector('img');
    img.addEventListener('load', () => { figure.hidden = false; }, { once: true });
    img.alt = altDuDessin(image, nom);
    figure.querySelector('figcaption').textContent = legendeDuDessin(image.tag);
    img.src = `${api}galerie/${encodeURIComponent(image.id)}/image/?v=${image.empreinte}`;
  } catch { /* service absent ou réponse illisible : la figure reste cachée */ }
}

const figure = document.querySelector('[data-obj-dessin]');
if (figure) montrer(figure);
