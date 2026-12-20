# Séquencier de l'acte 1 : « Une tournée, une seule »

Zone : `ambrelune`, puis seuil de `marais_sel`. Durée visée : 20 à 30 minutes. Les ids entre `code` sont ceux des dialogues (voir `story/bible.md` §0). Les flags sont posés à la fin du nœud, ou par le choix indiqué.

Principe de rythme : jamais plus de trois minutes sans geste de jeu. L'ordre est conseillé, le joueur peut le dévier : tout dialogue se vérifie par ses flags, pas par sa position dans la liste.

| # | moment | ce que vit le joueur | dialogue / id | flags posés |
|---|---|---|---|---|
| 1 | Réveil | Écran noir, bruit de sel sur la vitre. Orso dans son lit au-dessus de la boutique de lampes. Brindille sur la couverture. | `intro_hero` | `intro_done` |
| 1b | Choix | Se lever ou rester : deux manières d'arriver à la perche. | `intro_snooze` (si « cinq minutes ») puis `intro_perche` | `intro_done` |
| 2 | Première liberté | Le joueur contrôle Orso dans la boutique. Il apprend à marcher. La perche s'équipe à la fin du dialogue. Tutoriel : déplacement, interaction avec la porte. | (aucun, texte d'écran) | |
| 3 | Sortie en ville | Matin de brume sur Ambrelune. Les lanternes clignotent. Brindille suit. Pétrone crie des nouvelles (décor). | `hero_idle_1..3` si inactivité | |
| 4 | Brindille flaire | Au hasard d'un tas de cordages, Brindille s'arrête. Tutoriel du compagnon : elle indique des endroits à fouiller. | `fox_sniff` | |
| 5 | Si le joueur traîne | Brindille s'assoit au milieu du chemin et attend. | `fox_wait` | |
| 6 | Le quai de Gaspard | Orso arrive au quai, Gaspard astique sa barge. Conversation à choix : lanternes, café ou Brume. Les trois branches se rejoignent. | `npc_gaspard_intro` -> `gaspard_lanterns` / `gaspard_coffee` / `gaspard_mist` -> `gaspard_hint` | `met_gaspard` (`gaspard_mist_told` si choix Brume) |
| 7 | Reparler à Gaspard | Il relance, donne un conseil, rappelle pourquoi Orso fait ça. | `npc_gaspard_after` -> `gaspard_tip` / `gaspard_why` / `gaspard_bye` | (requiert `met_gaspard`) |
| 8 | Première menace | Sur la place des Sels, la brume se condense. Un brumeron se lève. Brindille gronde. | `brumeron_first` | `seen_brumeron` |
| 9 | Premier combat | Tutoriel de combat : frapper avec la perche, esquiver. Brindille attaque sur les flancs. Le brumeron laisse des miettes d'ambre et un peu de cendre. | (aucun) | |
| 10 | L'anneau | En ramassant l'ambre, Orso sent l'anneau d'Eusèbe dans sa poche. Il l'ouvre. Tutoriel de l'anneau radial : choisir deux ingrédients, obtenir une résine. | `ring_tutorial` -> `ring_recipes` -> `ring_done` | `ring_seen` |
| 11 | Collecte | Le joueur ramasse du sel (quai, saunière) et de l'ambre (miettes). Brindille signale les sources avec `fox_sniff`. | `fox_sniff` | |
| 12 | La jetée | Orso arrive au bout de la jetée. La lanterne tousse. Tant que le joueur n'a pas de résine de clarté, il ne peut que la regarder. | `lamp_weak` | |
| 13 | Fabrication | Le joueur compose ambre + sel dans l'anneau : résine de clarté. | (feedback UI) | |
| 14 | La lanterne | Orso verse la résine dans la cuve. La flamme d'ambre revient. Un flash : Eusèbe allumant cette même lanterne. | `lamp_restored` | `lamp_lit` |
| 15 | Option : le Souffleur | Dès la lumière revenue, un brumeron épais surgit de la mer pour éteindre la lanterne. Mini-boss facultatif (voir bible §7). Il est faible aux résines de clarté. | (aucun) | |
| 16 | Retour au quai | Gaspard a vu la lumière de sa barge. Il propose la traversée contre une histoire. Fin de l'acte. | `npc_gaspard_lamp_done` | `ferry_ready` |
| 17 | Départ | Orso et Brindille montent sur la barge. Fondu sur la brume. Arrivée au marais. | `zone_marais_sel_enter` | `marais_entered` |

## Notes de mise en scène

- **Humour sec dosé :** une réplique drôle par scène, jamais deux d'affilée. Les moments sentimentaux (étape 14) sont courts, Orso les coupe par une blague.
- **Brindille :** à chaque étape, elle a au moins une action visible (suit, flaire, s'assoit, gronde). Elle ne parle jamais. Ses `fox` lignes sont des sons courts.
- **Gaspard et le marché des histoires :** « Tu me racontes la traversée au retour » est le fil qui ramènera Orso à *raconter*. Chaque fois qu'il rentre, le moteur peut proposer un court récit (voir bible §1, thème transmettre).
- **Ambre et mémoire :** la vision d'Eusèbe à l'étape 14 est le premier indice du Pacte. Aucun joueur ne doit en comprendre le sens à ce stade.
- **Ordre libre :** si le joueur arrive à la jetée avant d'avoir parlé à Gaspard, `lamp_weak` reste valide (il ne requiert aucun flag). Si `lamp_lit` est posé avant `met_gaspard`, Gaspard utilise `npc_gaspard_intro` normalement, puis `npc_gaspard_lamp_done` à la visite suivante.
- **Moteur :** `ring_tutorial` doit se déclencher au premier ramassage d'ambre ou à la première ouverture de l'anneau. `lamp_restored` s'enchaîne à l'usage de la résine de clarté sur la lanterne.

## Flags de l'acte 1 (récapitulatif)

| flag | posé par | utilisé pour |
|---|---|---|
| `intro_done` | `intro_hero` (et ses choix) | fin du prologue |
| `met_gaspard` | `npc_gaspard_intro`, `gaspard_hint` | débloque `npc_gaspard_after` |
| `gaspard_mist_told` | choix « Parle-moi de la Brume » | écho en acte 2 |
| `seen_brumeron` | `brumeron_first` | ne plus rejouer la première rencontre |
| `ring_seen` | `ring_tutorial` | ne plus rejouer le tutoriel |
| `lamp_lit` | `lamp_restored` | lanterne rallumée, Gaspard propose la barge |
| `ferry_ready` | `npc_gaspard_lamp_done` | débloque la transition vers `marais_sel` |
| `marais_entered` | `zone_marais_sel_enter` | début de l'acte 2 |
