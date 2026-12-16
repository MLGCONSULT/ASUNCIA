# Meet and Go KOOS

Application de composition de petits groupes de rencontre mensuels pour les clubs KOOS.
Chaque mois, chaque team leader anime un groupe de 3 à 5 membres. Le tirage évite les rencontres déjà faites pour que tous les membres se croisent.

## Rôles

| Rôle | Qui | Droits |
|---|---|---|
| Super administrateur | Responsable départemental | Tous les clubs : création de clubs, invitation d'animateurs, tout ce que fait un animateur |
| Animateur (`admin`) | Animateur du club | Son club : membres, team leaders, tirage du mois, statuts, absents, invitation des team leaders |
| Team leader (`tl`) | Team leader du club | Consultation (groupes, membres, couverture) et nouveau tirage de **son** groupe uniquement |

Les droits sont vérifiés côté serveur dans `lib/actions.js` (`assertAccess`) et dans `lib/auth.js`.

## Démarrage

```bash
cd meetgo
cp .env.example .env     # renseigner DATABASE_URL et SESSION_SECRET
npm install
npm run create-super -- email@exemple.fr "motdepasse" "Prénom Nom"
npm run dev              # http://localhost:3100
```

- `DATABASE_URL` : Postgres (Neon fonctionne tel quel). Les tables sont créées au premier accès.
- `SESSION_SECRET` : 32 caractères aléatoires minimum.
- Aucun email n'est envoyé : une invitation génère un lien à copier depuis l'onglet « Accès ».

## Tests

`npm run test:engine` vérifie le moteur de tirage (sans base de données).
