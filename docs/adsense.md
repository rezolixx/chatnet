# Google Auto Ads sur le blog de chatnet.fr

## Périmètre

Le compte éditeur est `ca-pub-1468602529103450`. Le fichier public `/ads.txt` et la balise `google-adsense-account` permettent la vérification du domaine avec le chargement publicitaire désactivé.

Google choisit les emplacements et les formats Auto Ads configurés pour le domaine. Le code n’insère aucun bloc manuel et ne demande aucun identifiant d’unité publicitaire.

Le chargeur est limité à l’index canonique du blog lorsqu’il contient des articles et aux pages canoniques des articles publiés. Les URL avec paramètres, les pages indisponibles, l’accueil, le WebChat, les messages privés, l’administration et les parcours de compte restent exclus. Le chargeur attend la vérification de session et reste inactif pour les membres connectés ou en présence d’une restriction de compte.

Après consentement, le script natif s’insère une seule fois, après l’hydratation React, la fin du chargement du document et un moment d’inactivité. Des documents séparés isolent la navigation vers et depuis une page publicitaire. Un retrait confirmé recharge la page et retire les annonces injectées. Le retour à une page publicitaire depuis le cache de navigation recharge aussi le document pour relire le consentement en vigueur. [Discut #56](https://github.com/rezolixx/discut-frontend/pull/56)

## Configuration et vérifications avant activation

| Variable serveur | Défaut | Valeur à fournir pour chatnet.fr |
| --- | --- | --- |
| `CHATNET_ADSENSE_ENABLED` | `false` | `true` après validation finale |
| `ADSENSE_CMP_ID` | vide | Identifiant IAB du CMP certifié réellement installé |

Les valeurs doivent être accessibles pendant le build et l’exécution du site. Le titulaire adulte du compte AdSense doit valider le domaine, les paramètres Auto Ads et le CMP avant tout déploiement ou activation.

- Vérifier chatnet.fr dans le compte éditeur et confirmer le résultat du crawl de `/ads.txt`.
- Vérifier **Auto Ads** pour ce domaine dans AdSense, avec les formats et les exclusions voulus. Les paramètres du compte déterminent les annonces effectivement affichées.
- Installer le snippet indépendant fourni par le CMP certifié par Google, avec TCF 2.3 et une commande accessible pour rouvrir les préférences. Le CMP doit être opérationnel avant le script publicitaire. Utiliser un opt-in mondial pour ce parcours. L’application attend un signal TCF provenant du CMP configuré, avec consentement pour Google 755 et les finalités 1, 3 et 4. Google évalue aussi la chaîne TCF complète. La décision reste gérée par le CMP. Après rechargement, le refus persistant bloque toute nouvelle requête publicitaire. [Exigences CMP Google](https://support.google.com/adsense/answer/13554116?hl=fr) · [Intégration TCF](https://support.google.com/adsense/answer/9804260?hl=fr)
- Vérifier les mentions de confidentialité, les parcours d’accord et de retrait avec le CMP réel, les URL servies et l’admissibilité du contenu. Valider sur mobile et ordinateur en utilisant les outils de prévisualisation appropriés. Les mesures locales avec annonces simulées ne préjugent pas des Core Web Vitals de terrain.

## Vérification locale

```sh
npm test
npm run typecheck
npm run lint
npm run build
node tests/adsense-browser.mjs
```

Le test navigateur requiert Playwright et Chromium. `PLAYWRIGHT_MODULE` et `PLAYWRIGHT_EXECUTABLE_PATH` permettent d’utiliser une installation externe. Le test lance deux builds locaux, remplace les requêtes Google par des réponses simulées et vérifie le séquencement de l’hydratation, le consentement, la navigation, les métadonnées et le rendu mobile et ordinateur. Le double du script simule une insertion Auto Ads dans le DOM géré par React.
