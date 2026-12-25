/**
 * L'adversaire Claude, dont le coup arrive par la base de l'artefact.
 *
 * Le jeu publié en artefact ne peut pas ouvrir de liaison directe : le cadre
 * d'un artefact refuse WebRTC. Mais il dispose d'une petite base partagée, et
 * c'est assez pour un jeu au tour par tour — la page y dépose la position,
 * Claude y dépose sa décision.
 *
 * Rien de tout cela ne s'allume sur le site ordinaire : `window.claude`
 * n'existe que dans un artefact, et sans lui l'adversaire reste celui que la
 * machine calcule.
 */

/** La page tourne-t-elle dans un artefact, avec de quoi joindre Claude ? */
export const dansArtefact = () => typeof window !== 'undefined' && typeof window.claude?.use === 'function';

const DEMANDE = 'partie/demande';
const REPONSE = 'partie/reponse';

/** Résolu une seule fois : `use` est mémorisé, mais pas la branche nulle. */
let socle = null;

async function base() {
  if (!socle) socle = window.claude.use('db');
  return socle;
}

/**
 * Pose la position devant Claude et attend sa décision.
 *
 * @param {{numero: number, board: object, rack: number[], bagCount: number}} position
 * @returns {Promise<object|null>} la décision, ou `null` si la base est hors
 *   d'atteinte — l'appelant se rabat alors sur le moteur embarqué.
 */
export async function demanderCoup(position) {
  const db = await base();
  if (!db) return null;

  // La demande porte un numéro de tour : la réponse qui ne lui correspond pas
  // est celle d'un tour précédent, restée là, et on l'ignore.
  await db.doc(DEMANDE).set({
    numero: position.numero,
    letters: [...position.board.letters],
    blanks: [...position.board.blanks],
    rack: [...position.rack],
    bagCount: position.bagCount,
    pose: new Date().toISOString(),
  });

  return new Promise((resolve) => {
    let fini = false;
    const arreter = db.doc(REPONSE).onSnapshot((snap) => {
      if (fini || !snap.exists) return;
      const data = snap.data();
      if (data.numero !== position.numero) return;
      fini = true;
      arreter?.();
      resolve(data.decision ?? { type: 'pass' });
    });
  });
}
