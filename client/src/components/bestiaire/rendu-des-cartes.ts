// Le HTML de chaque carte du bestiaire, pour ce qui le publie à part de la page (pages/bestiaire/cartes/ : son fichier, le texte de la recherche) et pour
// la version portable, qui le garde dans la page : la fiche d'une espèce par lib/bestiaire-rendu.mjs#htmlDeFiche (le même HTML que le mode modification
// du site de dev), la carte d'une créature invoquée par CarteInvoquee.astro.
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import CarteInvoquee from './CarteInvoquee.astro';
import { htmlDeFiche } from '../../lib/bestiaire-rendu.mjs';
import { chargerBestiaire } from '../../lib/bestiaire-db.mjs';
import { ouvrirBase } from '../../lib/donnees.mjs';
import { adresseDuPortrait } from '../../lib/portraits-publies.mjs';
import { url } from '../../lib/wiki';

/** Les cartes entières dans la page (version portable, tools/build-artifact.mjs) : ni fichier à part, ni requête. */
export const CARTES_DANS_LA_PAGE = process.env.INLINE_CSS === '1';

type Monstres = ReturnType<typeof chargerBestiaire>['monstres'];
export const optionsDesFiches = ({ echelles, glossaire, elements, magiesDesCibles, liens }: Monstres) =>
  ({ logo: url('logo.webp'), adresseDuPortrait: adresseDuPortrait(url), echelles, glossaire, elements, magiesDesCibles, liens });

let promesse: Promise<{ ancre: string; html: string }[]> | null = null;
/** Toutes les cartes, monstres puis invoquées : [{ ancre, html }], rendues une fois par processus. */
export const cartesDuBestiaire = () =>
  (promesse ??= (async () => {
    const { monstres, invocations } = chargerBestiaire(ouvrirBase());
    const options = optionsDesFiches(monstres);
    const fiches = monstres.fiches.map((f) => ({ ancre: f.ancre, html: htmlDeFiche(f, options) }));
    const conteneur = await AstroContainer.create();
    const invoquees = [];
    for (const ligne of invocations.lignes) {
      const html = await conteneur.renderToString(CarteInvoquee, { props: { ligne, liens: invocations.liens } });
      invoquees.push({ ancre: ligne.ancre, html: html.trim() });
    }
    return [...fiches, ...invoquees];
  })());
