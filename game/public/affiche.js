/*
 * Bande-annonce : des vues du jeu, mises en mouvement par le lecteur commun (bande.js).
 */
if (window.SalleBande) {
  window.SalleBande.init(Object.assign({
    "titre": "Veilleurs d'Ambre",
    "album": {
      "lignes": [
        "VEILLEURS D'AMBRE"
      ],
      "devise": "Lux in tenebris lucet",
      "vues": [
        [
          "img/bande/2.jpg",
          "Le réveil d'Orso, ancien allumeur de réverbères : l'introduction"
        ],
        [
          "img/bande/3.jpg",
          "Gaspard, le passeur, en sait plus qu'il n'en dit"
        ],
        [
          "img/bande/4.jpg",
          "Une lanterne d'ambre rallumée avec une résine de lumière"
        ],
        [
          "img/bande/5.jpg",
          "Le marais de sel, dans la Brume"
        ],
        [
          "img/bande/6.jpg",
          "Dialogues en français et en espagnol : on change de langue avec L"
        ],
        [
          "img/bande/7.jpg",
          "Le Souffleur, gardien du Phare Nord"
        ]
      ]
    }
  },
  { titreVisible: () => document.body.dataset.titre === '1' }));
}
