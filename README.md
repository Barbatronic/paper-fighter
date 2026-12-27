# Paper Fighter

On dessine un combattant sur une feuille de cahier, puis il se bat.

**[Jouer dans le navigateur](https://barbatronic.github.io/paper-fighter/)** : à deux en ligne avec un code, à deux sur le même clavier, ou contre un robot. Rien à installer.

[![Un chevalier et une sorcière dessinés au feutre se battent sur une feuille de cahier](public/partage.jpg)](https://barbatronic.github.io/paper-fighter/)

> **Prototype.** Il sert à essayer le combat. Tout peut encore changer.

## Une partie

| Manche | Les deux joueurs ont |
| --- | --- |
| 1 | leurs poings |
| 2 | une arme qu'ils viennent de dessiner |
| 3 | un sort qu'ils viennent de dessiner, et qui s'envole vers l'autre |
| 4 et 5 | leur arme ou leur sort, au choix |

Le premier à trois manches gagne. Peu de crayon donne une arme rapide mais faible ; beaucoup de pastel, une arme forte mais lente. Une jauge le montre pendant qu'on dessine. Après chaque coup, l'arme ou le sort se redessine.

En ligne ou seul : Q et D pour bouger, espace pour sauter, S pour se baisser, Maj pour se protéger, clic gauche pour l'attaque rapide, clic droit pour l'attaque lourde.

Tout ce qui est haut, coup ou sort, passe au-dessus de quelqu'un d'accroupi ; un sort bas s'évite en sautant. Accroupi, on frappe en bas et on se protège en bas : une garde haute n'arrête pas un coup bas. Un coup donné en sautant touche même quelqu'un d'accroupi. L'attaque lourde perce toutes les gardes. Un coup bien placé renvoie un sort.

## Lancer le projet

```bash
npm install
npm run dev      # version de travail
npm test         # tests des règles
npm run build    # version à publier, dans dist/
```

Chaque envoi sur `main` lance les tests, construit le site et le met en ligne (**Settings > Pages**, source **GitHub Actions**).

## Où modifier Paper Fighter

| Pour changer… | Fichier |
| --- | --- |
| L'ordre des manches, durées, vie, vitesse, force des coups, quantité de crayon | `src/rules.ts` |
| Les couleurs de la trousse, l'épaisseur des traits | `src/drawing/ink.ts` |
| La feuille à dessin et son modèle en pointillé | `src/drawing/desk.ts` |
| Le choix entre l'arme et le sort | `src/drawing/chooser.ts` |
| Les dessins du robot | `src/drawing/doodles.ts` |
| Les gestes (marche, garde, coups, chute) | `src/fight/poses.ts` |
| Le squelette caché sous le dessin | `src/fight/skeleton.ts` |
| Comment un dessin devient un combattant | `src/fight/figure.ts` |
| Les armes et les sorts | `src/fight/tools.ts` |
| Les règles du combat | `src/fight/world.ts` |
| L'enchaînement des manches | `src/match.ts` |
| Le trait de crayon, le papier découpé | `src/render/pencil.ts` |
| Le décor | `src/render/page.ts` |
| Les confettis et les « SBAM ! » | `src/render/effects.ts` |
| Le robot | `src/players/bot.ts` |
| Le jeu en ligne | `src/duo/` : `link.ts` relie les navigateurs, `messages.ts` dit ce qu'on s'envoie, `remote.ts` est l'ami vu de l'hôte, `guest.ts` la partie vue de l'invité |
| Les touches et leur rappel à l'écran | `src/input.ts` |
| Les sons et la boîte à musique | `src/audio.ts` |

## Comment ça s'emboîte

- **`Player`** (`src/players/player.ts`) : quelqu'un qui dessine et qui se bat. Clavier, ami à distance et robot sont trois versions de la même chose.
- **`Audience`** (`src/match.ts`) : quelqu'un qui regarde. L'écran d'ici et celui de l'ami.
- **`Match`** relie deux joueurs à des spectateurs. Il tourne chez celui qui invite.
- **`step()`** (`src/fight/world.ts`) avance le combat d'un battement, sans écran ni réseau. L'invité s'en sert pour jouer ses propres gestes sans attendre.

En ligne, les deux navigateurs se parlent directement : chacun peut techniquement voir l'adresse internet de l'autre.

Polices : Caveat Brush et Patrick Hand (SIL Open Font License). Liaison : [PeerJS](https://peerjs.com) (MIT).
