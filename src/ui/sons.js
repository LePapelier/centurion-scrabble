/**
 * Le bruit du Centurion, synthétisé à la volée.
 *
 * Le jeu n'en fait plus qu'un : deux notes, une quinte, quand le coup joué
 * s'avère le meilleur de la position. Tout le reste — le claquement des
 * tuiles, le froissement du sac, les cadences de fin, le xylophone de la
 * marque — a été retiré, et le bouton qui les coupait avec : il n'y a plus
 * rien à couper, et un seul son qui veut dire quelque chose vaut mieux que
 * vingt qui meublent.
 *
 * Rien n'est téléchargé : la note sort d'un oscillateur. Un fichier pèserait
 * plus que ce fichier.
 */

/** Réglage d'ensemble : rien ne doit dominer la pièce. */
export const VOLUME_MAITRE = 0.85;

/*
 * Un oscillateur ne perd que le temps de son enveloppe. Cette constante
 * remet le `volume` demandé sur une échelle où il se lit comme une
 * intention plutôt que comme un gain.
 */
const GAIN_NOTE = 3.1;

/**
 * Un timbre par décor : la matière du jeu s'entend autant qu'elle se voit.
 *
 * Le seul son qui reste étant une note, seuls les facteurs de la note
 * subsistent — l'intention écrite dans `centurion` reste la même d'un décor
 * à l'autre, et la matière seule change.
 */
export const TIMBRES = {
  // Bois : le son d'origine, laissé tel quel. Tous les facteurs valent un.
  classique: { freq: 1, duree: 1, volume: 1, forme: null },
  // Bronze et pierre : plus grave, ça résonne et ça traîne.
  centurion: { freq: 0.75, duree: 1.6, volume: 0.95, forme: 'triangle' },
  // Vide : une sinusoïde qui s'éteint longtemps, sans la moindre aspérité.
  espace: { freq: 1, duree: 2, volume: 0.9, forme: 'sine' },
  // Verre et eau : court, très clair, cristallin.
  verre: { freq: 1.5, duree: 1.3, volume: 0.85, forme: 'sine' },
};

export class Sons {
  constructor(timbre = 'classique') {
    this.timbre = TIMBRES[timbre] ?? TIMBRES.classique;
    /** @type {AudioContext|null} créé au premier geste, jamais avant. */
    this.ctx = null;
    this.maitre = null;
  }

  /** Change de matière. Le prochain son sonnera du nouveau décor. */
  setTimbre(nom) {
    this.timbre = TIMBRES[nom] ?? TIMBRES.classique;
  }

  /**
   * Les navigateurs refusent tout son tant que la personne n'a pas touché la
   * page : le contexte naît donc au premier geste, et se réveille aux suivants.
   */
  reveiller() {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.maitre = this.ctx.createGain();
      this.maitre.gain.value = VOLUME_MAITRE;
      this.maitre.connect(this.ctx.destination);
    }
    // Tout état autre que « running » demande une reprise. On ne teste pas
    // « suspended » nommément : iOS emploie « interrupted » quand une autre
    // application prend la sortie audio ou qu'on repose le téléphone, et ce
    // cas-là restait muet jusqu'au rechargement de la page.
    if (this.ctx.state !== 'running') this.reprendre();
    return this.ctx;
  }

  /** Relance un contexte endormi, et en refait un s'il ne repart pas. */
  reprendre() {
    const endormi = this.ctx;
    endormi.resume().catch(() => {
      // Un contexte interrompu trop longtemps ne repart parfois jamais.
      // Plutôt que de rester muet jusqu'à ce qu'on recharge la page, on le
      // jette : le prochain son en ouvrira un neuf.
      if (this.ctx !== endormi) return;
      this.ctx = null;
      this.maitre = null;
      endormi.close?.().catch(() => {});
    });
  }

  /**
   * Rallume le son au retour sur la page.
   *
   * Sans cela, le contexte ne repart qu'au son suivant — et c'est lui qui se
   * perd, programmé sur une horloge encore à l'arrêt. Le premier geste sert
   * de session de rattrapage : sur iOS, la reprise n'est parfois autorisée
   * que là.
   */
  surveiller() {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.reveiller();
    });
    for (const nom of ['pointerdown', 'keydown']) {
      document.addEventListener(nom, () => this.reveiller(), { passive: true });
    }
  }

  /** Une note. */
  note({ freq, duree = 0.18, volume = 0.16, retard = 0, forme = 'triangle' }) {
    const ctx = this.ctx;
    const t = ctx.currentTime + retard;
    const timbre = this.timbre;
    freq *= timbre.freq;
    duree *= timbre.duree;
    volume *= timbre.volume;
    forme = timbre.forme ?? forme;

    const osc = ctx.createOscillator();
    osc.type = forme;
    osc.frequency.value = freq;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume * GAIN_NOTE, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duree);

    osc.connect(gain).connect(this.maitre);
    osc.start(t);
    osc.stop(t + duree + 0.02);
  }

  /**
   * Le coup du Centurion : deux notes, une quinte, claires et vite passées.
   * La félicitation doit faire sourire, pas interrompre.
   */
  centurion(retard = 0) {
    if (!this.reveiller()) return;
    this.note({ freq: 880, duree: 0.2, volume: 0.13, retard });
    this.note({ freq: 1318.51, duree: 0.34, volume: 0.11, retard: retard + 0.1 });
  }
}
