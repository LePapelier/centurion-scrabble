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

/* ------------------------------------------------------------------ */
/* Le tchat                                                            */
/* ------------------------------------------------------------------ */

/*
 * Les messages vivent un par document dans la collection `tchat` : une base
 * plafonne la taille d'un document, et un fil de discussion n'a pas de fin
 * connue. Chaque document porte l'horodatage dans son nom, ce qui les range.
 */
const FIL = 'tchat';

/** Dit quelque chose à Claude. */
export async function envoyerMessage(texte) {
  const db = await base();
  if (!db) return false;
  const quand = Date.now();
  await db.doc(`${FIL}/${quand}-${Math.random().toString(36).slice(2, 8)}`).set({
    de: 'joueur',
    texte,
    quand,
  });
  return true;
}

/**
 * Écoute ce que Claude répond.
 *
 * Les messages déjà connus sont écartés par leur identifiant : un abonnement
 * rejoue tout le fil à l'ouverture, et sans cela chaque message réapparaîtrait
 * à chaque rechargement.
 */
export async function ecouterMessages(surMessage) {
  const db = await base();
  if (!db) return;
  const vus = new Set();
  let premierPassage = true;
  db.collection(FIL).onSnapshot((snap) => {
    const messages = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.quand ?? 0) - (b.quand ?? 0));
    for (const m of messages) {
      if (vus.has(m.id)) continue;
      vus.add(m.id);
      // Au premier passage on ne fait que prendre connaissance du fil : le
      // rejouer afficherait des notifications pour des messages déjà lus.
      if (!premierPassage && m.de === 'claude') surMessage(m.texte);
    }
    premierPassage = false;
  });
}
