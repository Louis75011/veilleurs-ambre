# Veilleurs d'Ambre : bible narrative

Tout est original. Aucun nom, lieu, personnage ou texte n'est emprunté à une œuvre existante.

## 0. Pour le moteur : ids de dialogues et flags

Fichiers : `game/src/data/dialogues_fr.json` et `dialogues_es.json` (même structure). Validation : `node story/validate.mjs`.

### Ids obligatoires (contrat)
`intro_hero`, `npc_gaspard_intro`, `npc_gaspard_after`, `fox_sniff`, `fox_wait`, `brumeron_first`, `ring_tutorial`, `zone_marais_sel_enter`, `lamp_weak`, `lamp_restored`.

### Ids bonus (à brancher par le moteur quand il le souhaite)
| id | rôle | déclencheur conseillé |
|---|---|---|
| `npc_gaspard_lamp_done` | Gaspard réagit à la lanterne rallumée, propose la traversée (requiert `lamp_lit`, pose `ferry_ready`) | Parler à Gaspard quand `lamp_lit` est posé (remplace `npc_gaspard_after`) |
| `hero_idle_1`, `hero_idle_2`, `hero_idle_3` | Pensées d'une réplique de Orso | Tirage aléatoire si le joueur reste immobile ~20 s |
| `intro_snooze`, `intro_perche` | Suite de `intro_hero` | Chaînés par `next`, rien à brancher |
| `gaspard_lanterns`, `gaspard_coffee`, `gaspard_mist`, `gaspard_hint` | Branches de `npc_gaspard_intro` | Chaînés par `next` |
| `gaspard_tip`, `gaspard_why`, `gaspard_bye` | Branches de `npc_gaspard_after` | Chaînés par `next` |
| `ring_recipes`, `ring_done` | Suite de `ring_tutorial` | Chaînés par `next` |

Tous les nœuds chaînés se terminent seuls (pas de `next` ni de `choices` = fin de dialogue).

### Flags
Contrat : `intro_done` (fin de l'intro), `met_gaspard`, `seen_brumeron`, `lamp_lit`.

Ajoutés (posés par les dialogues, le moteur peut les ignorer ou s'en servir) :
- `ring_seen` : le tutoriel de l'anneau a été vu.
- `gaspard_mist_told` : le joueur a demandé à Gaspard ce qu'il sait de la Brume (utile pour des échos plus tard).
- `ferry_ready` : Gaspard propose la traversée vers le marais de sel (bon moment pour activer la transition de zone).
- `marais_entered` : le joueur est arrivé au marais (posé par `zone_marais_sel_enter`).

Flags prévus pour les actes 2 et 3 (pas encore dans les fichiers) : `met_zelie`, `zelie_apprentice`, `defeated_aurele`, `lamps_marais_3`, `learned_pact`, `fox_truth`, `ending_choice`.

### Conventions de texte
- Speakers : `hero`, `fox`, `gaspard`, `narrator`. Futurs : `zelie`, `aurele`, `octavie`, `eusebe`.
- `fox` ne parle jamais : ses lignes sont des sons courts (« Wip. », « Grrr. », « Hmf. »). Ce qu'elle « répond » passe par le narrateur (actions : renifler, s'asseoir, tirer la couverture).
- Lignes ≤ 90 caractères. Orso et Gaspard se tutoient (tuteo en espagnol).
- Termes ES : lanterne = *farol*, perche = *pértiga*, allumeur = *farolero*, Brume = *Bruma*, brumeron = *brumerón*, marais de sel = *marisma de sal*, passeur = *barquero*.

---

### Ce qui est joué (version 0.4)
La version jouable resserre l'arc en une seule aventure : le port, la lanterne-sœur du marais, puis le Phare Nord. Le boss est **le Souffleur** (§7, déplacé au phare). La fin reprend le mot de veille et la révélation de Brindille ; Zélie, Aurèle et Octavie restent en réserve. Flags ajoutés : `marsh_lamp_lit`, `memory_pole`, `memory_coffee`, `memory_night`.

---

## 1. Ton et thèmes

**Mélancolie chaleureuse, humour sec.** Le monde vieillit, les choses s'éteignent, mais on y rit en chuchotant et il y a toujours une tasse chaude quelque part. Le narrateur est pince-sans-rire : il observe Orso avec une tendresse moqueuse (« Il ouvre un œil. L'autre suit, par politesse »).

**Héros de 47 ans.** Orso n'est pas un élu, c'est un homme qui a arrêté et qu'on dérange. Il dit « moi », il se moque de ses genoux, il est lent à l'effort et rapide à comprendre. Sa force : les mains qui savent. Sa faille : il a arrêté de *raconter*.

**Thèmes**
1. **Transmettre.** Un savoir-faire n'est vivant que s'il passe à quelqu'un. Orso a un geste et une histoire à léguer.
2. **Mémoire contre oubli.** Ce qu'on raconte tient. Ce qu'on tait s'éteint.
3. **Vieillir sans disparaître.** On n'est pas fini à 47 ans, on est autre.
4. **L'ennemi qui a ses raisons.** La Brume et ceux qui la combattent ont tous raison d'une certaine façon.

**Règles d'écriture.** Phrases courtes. Une image par réplique, pas trois. Orso fait un mot d'esprit pour cacher qu'il est touché. Gaspard assène des proverbes de bateau qu'il invente. Brindille a le dernier mot sans en dire un.

---

## 2. Univers

### Ambrelune
Port de sel bâti sur une baie étroite, entre des falaises claires. Canaux, quais de bois, entrepôts à sel, toits de tuiles rouges. La ville vit de la saline, de la pêche et de la nuit : le soir, **les lanternes d'ambre** s'allument de la jetée au beffroi et dessinent un collier doré. Les gens s'y fient comme à une cloche.

### Les lanternes d'ambre
Une cuve de verre épais, une pierre d'ambre en cœur, une flamme qui n'en est pas une. Elles éclairent peu mais *franchement* : la lumière ne trompe pas. Les **allumeurs** les entretiennent à la perche (une longue hampe de bois à crochet). Tradition : on allume en disant un **mot de veille**, une phrase à soi, une histoire minuscule. Avec le temps, le rite est devenu geste mécanique, puis formalité. Les mots se sont perdus.

### La Brume
Elle monte de la mer le soir, épaisse, tiède, avec une odeur de sel mouillé et de pièce fermée. Pour les habitants, c'est une menace : on y perd son chemin, ses mots, parfois ses noms. De la Brume sortent les **brumerons** : formes pâles à deux yeux et sans visage, qui cherchent un hôte.

### Le secret (révélé en plusieurs fois)
- La Brume n'est pas un monstre. C'est **l'oubli de la mer** : tout ce que la baie a vécu avant la ville, et tout ce que la ville oublie en grandissant. Elle cherche à *être racontée*.
- **L'ambre est de la Brume qui a accepté d'être racontée.** Quand un habitant donne volontairement un souvenir à une lanterne, la Brume se fige autour et devient ambre : une mémoire solide, qui éclaire et repousse l'oubli. C'est le **Pacte de veille**, conclu par les fondateurs.
- Les lanternes faiblissent parce que plus personne ne donne un souvenir en les allumant. Le rite a dégénéré. L'ambre s'épuise, la Brume revient réclamer ce qui lui est dû.
- Les **brumerons** sont des souvenirs orphelins, jamais racontés, qui cherchent à être portés. Les frapper les calme un temps. Les écouter les dissoudrait.
- **Brindille** a été fabriquée par **Eusèbe** : le dernier souvenir qu'il a donné, fixé dans l'ambre et couché dans un renardeau. Elle ne parle pas parce qu'elle est un souvenir, pas encore une histoire. Elle a retrouvé Orso car c'est à lui qu'Eusèbe pensait. (Révélation acte 3.)

### Lieux
| zone (id) | ambiance | contenu |
|---|---|---|
| `ambrelune` | ville portuaire, matin de brume, doré | boutique de lampes d'Orso, quai de Gaspard, place des Sels, jetée et sa lanterne faible |
| `marais_sel` | plat, blanc et gris, miroirs d'eau, roseaux, cristaux | saunières, cabane de Zélie, trois lanternes-sœurs, tour des sels, vieux entrepôt d'ambre |
| `phare_nord` | falaise battue, vent, froid net | le phare, la Grande Lanterne en chantier, la salle des Pactes (archives murales) |

---

## 3. Personnages

### Orso Valdane (héros)
47 ans, ancien allumeur d'Ambrelune. A rangé sa perche il y a six ans, la nuit où son maître **Eusèbe Marnat** a disparu dans la Brume en allumant une lanterne. Boutiquier de lampes malgré lui. Grand, un peu voûté, moustache grise, gilet de laine. Humour sec, autodérision. Ne dit pas qu'il a peur. Évite de raconter, car raconter c'est se souvenir d'Eusèbe. **Arc :** reprendre la perche, apprendre à dire le mot de veille, transmettre à Zélie, et choisir de donner un souvenir plutôt que de brûler la Brume.

### Brindille (la renarde)
Renarde rousse, queue qui luit d'ambre comme une petite lanterne. Ne parle pas. « Répond » par des actions : renifle, s'assoit, tire la couverture, repousse la perche du museau, se met devant en cas de danger. Indispensable en jeu (flair, alerte, attaque). Grande tendresse, obstination. **Secret :** voir §2, c'est le souvenir d'Eusèbe.

### Gaspard (le passeur)
La soixantaine, barbe en broussaille, barge noircie par trente ans de sel. Bourru, drôle, pense à voix haute en proverbes de bateau. Ancien ami d'Eusèbe. Sait plus qu'il ne dit sur la Brume (son grand-père lui racontait). Paye ses services en histoires (« je collectionne »). **Rôle :** mentor sec, passeur vers le marais puis vers le phare. Mort ? Non. Il reste le feu de camp du joueur.

### Octavie Sallanche (antagoniste nuancée)
Intendante des Sels, maire de fait d'Ambrelune. 52 ans, élégante, ordonnée, jamais en retard. Elle seule se souvient de **Lucie**, sa sœur jumelle avalée par la Brume : tous les autres l'ont oubliée, jusqu'au nom. Elle conclut que le Pacte est un piège (« on donne un souvenir, on perd quelqu'un »). Son plan : la **Grande Lanterne** du phare, qui consumerait toute l'ambre pour chasser la Brume pour toujours. Prix : la ville oublierait tout ce que l'ambre garde. Elle l'accepte : « Un monde sans oubli et sans souvenir est un monde sans deuil. » **Nuance :** elle a raison que la Brume prend, tort sur le remède. Elle offre un poste à Zélie, aide la ville, et ne ment jamais. Se termine par un choix, pas par un meurtre.

### Zélie Rochepin (la jeune apprentie)
15 ans, fille de sauniers du marais, alchimiste autodidacte, bavarde et trop sûre d'elle. Possède le **Carnet des sels** de sa grand-mère (recettes oubliées, dont la résine de mémoire). Rêve d'être allumeuse. Orso la rabroue (« je ne prends plus d'élèves ») puis cède. **Rôle :** reçoit l'héritage d'Orso ; contrepoint vif de Brindille ; fournit les recettes de l'acte 2.

### Aurèle Quillon (l'ancien rival)
49 ans. Autrefois allumeur lui aussi, meilleur technicien qu'Orso, mais Eusèbe a choisi Orso comme successeur. Il l'a mal pris pendant vingt ans. Devenu capitaine de la **Veille** (la garde de la ville) sous les ordres d'Octavie, il croit sincèrement la protéger. Moqueur, fier, bras raide. Duel de perche au marais. Se rallie à Orso à l'acte 3 en découvrant que le Pacte était la vraie vocation des allumeurs.

### Secondaires
- **Eusèbe Marnat** : maître d'Orso, disparu il y a six ans. Voix dans l'ambre (flashs de souvenirs). Joyeux, malicieux, jamais pressé.
- **Mère Tourbe** : herboriste du marais, vend mousses et cendres, parle en devinettes. Marchande d'ingrédients.
- **Pétrone la crieuse** : annonce les nouvelles sur la place des Sels, exagère tout. Source de rumeurs et de quêtes secondaires.

---

## 4. Alchimie : l'anneau

Un anneau de poche relie quatre **ingrédients**. On en choisit deux pour fabriquer une **résine**. Chaque ingrédient a un sens dans l'histoire.

| ingrédient | icône (`ring_icons`) | où le trouver | sens narratif |
|---|---|---|---|
| Sel | `salt` | saunières, quai | ce qui conserve : la mémoire gardée |
| Cendre | `ash` | foyers, brûlés, brumerons vaincus | ce qui est fini : la perte acceptée |
| Mousse | `moss` | marais, vieux murs | ce qui pousse lentement : le temps qui adoucit |
| Ambre | `amber` | veines du marais, miettes de brumeron | un souvenir figé : le Pacte |

| recette | icône | effet de jeu | histoire |
|---|---|---|---|
| Ambre + Sel = **résine de clarté** | `resin_light` | rallume les lanternes, éclaire les zones sombres | « raconter pour que ça tienne » |
| Mousse + Sel = **résine de lenteur** | `resin_slow` | ralentit ennemis et pièges | « laisser le temps faire » |
| Cendre + Ambre = **résine de garde** | `resin_ward` | bouclier temporaire | « se protéger par ce qu'on a perdu » |

Résine prévue acte 3 (non encore dans l'anneau) : **résine de mémoire** (sel + ambre + un souvenir donné), qui permet d'apaiser un brumeron au lieu de le frapper et d'entrer dans la salle des Pactes.

---

## 5. Arc en trois actes

### Acte 1 : Ambrelune (`ambrelune`) : « Une tournée, une seule »
Orso se réveille, reprend la perche avec réticence, rencontre Gaspard, affronte le premier brumeron, redécouvre l'anneau d'Eusèbe, fabrique la première résine de clarté et rallume la lanterne de la jetée. Dans l'ambre, un flash d'Eusèbe. Gaspard propose la traversée vers le marais de sel. Détail : `story/script_acte1.md`.

### Acte 2 : Marais de sel (`marais_sel`) : « Ce qui reste dans le sel »
Orso rencontre Zélie, qui l'adopte d'office. Ensemble : trois lanternes-sœurs à rallumer, des recettes oubliées. Aurèle et la Veille arrivent, envoyés par Octavie pour « sécuriser » les lanternes (en réalité les vider). Duel de perche. Révélation partielle : l'ambre est de la Brume racontée. Brindille réagit à l'ambre d'une façon que personne ne comprend. Fin d'acte : le boss du marais tombé, une carte mène au phare.

### Acte 3 : Phare nord (`phare_nord`) : « Le mot de veille »
Montée au phare avec Gaspard, Zélie et Brindille. Octavie expose son plan et son deuil. Salle des Pactes : Orso lit le premier mot de veille et comprend la vérité. Brindille se révèle être le souvenir d'Eusèbe. Boss final. Choix final : (a) laisser Octavie brûler l'ambre, (b) donner un souvenir à la Grande Lanterne et refaire le Pacte, au prix d'un souvenir personnel d'Orso. L'épilogue montre Orso qui apprend le mot de veille à Zélie sur le quai.

---

## 6. Quêtes et jalons (8)

| # | titre | acte | description | flag de fin |
|---|---|---|---|---|
| 1 | **Une tournée, une seule** | 1 | Rallumer la lanterne de la jetée | `lamp_lit` |
| 2 | **Sel et ambre** | 1 | Fabriquer la première résine (tutoriel de l'anneau) | `ring_seen` |
| 3 | **Le prix de la traversée** | 1 | Convaincre Gaspard de passer au marais | `ferry_ready` |
| 4 | **Le carnet des sels** | 2 | Récupérer le carnet volé à Zélie par des brumerons | `met_zelie` |
| 5 | **Trois lanternes-sœurs** | 2 | Rallumer les trois lanternes du marais ; la dernière révèle le Pacte | `lamps_marais_3` |
| 6 | **Duel de perche** | 2 | Vaincre Aurèle dans les saunières | `defeated_aurele` |
| 7 | **Le mot de veille** | 3 | Lire la salle des Pactes, obtenir la résine de mémoire | `learned_pact` |
| 8 | **La Grande Lanterne** | 3 | Affronter Octavie, choisir | `ending_choice` |

Secondaires (idées) : le conte de Pétrone (retrouver un nom oublié sur la place), la dette de Gaspard (lui raconter trois traversées), la boutique de lampes (la remettre en état, signe qu'Orso reprend sa vie).

---

## 7. Boss (idées)

1. **Le Souffleur** (acte 1, optionnel, jetée) : brumeron épais qui aspire la lumière des lanternes. Faible aux résines de clarté. Sert de test du système d'anneau.
2. **La Veuve des roselières** (acte 2) : grand brumeron à forme de silhouette de femme en deuil, dans les roseaux. Se dédouble dans le miroir d'eau. Dilemme : la tuer ou l'écouter (indice de la mécanique « apaiser » plus tard).
3. **Aurèle Quillon** (acte 2) : duel de perche humain. Garde, esquive, estoc. Peu d'ennemis à la fois, haute précision. Prime : la résine de garde.
4. **Le Chœur gris** (acte 3, couloir) : essaim de petits brumerons qui parlent à voix basse, imitent la voix d'Eusèbe.
5. **La Grande Lanterne** (acte 3, boss final) : l'appareil d'Octavie, un phare-machine qui brûle l'ambre des alentours. Trois cuves à ranimer en alternance avec des résines. Variante selon le choix.
