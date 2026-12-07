# Google AdSense sur le blog de chatnet.fr

## Périmètre

Le compte éditeur est `ca-pub-1468602529103450`. Le fichier public `/ads.txt` et la balise `google-adsense-account` permettent la vérification du domaine avec le chargement publicitaire désactivé.

Un seul emplacement **Display** manuel peut s’afficher par page. L’index canonique du blog doit présenter au moins six articles, et l’emplacement arrive après trois cartes. Un article publié doit compter au moins 600 mots de texte et disposer d’une limite de section H2 avec au moins 300 mots avant et 200 après. Les résultats de recherche, les URL avec paramètres, les pages indisponibles, l’accueil, le chat et les parcours de compte sont hors périmètre. Le chargeur attend la vérification de session et reste inactif pour les membres connectés ou en présence d’une restriction de compte.

L’emplacement réserve une hauteur de 250 px, avec une largeur adaptée à sa colonne et les couleurs du thème. Si une annonce reste indisponible ou que le consentement est retiré, la zone réservée reste vide. Après consentement, le script s’insère une seule fois, depuis un effet React après le chargement du document et à un moment d’inactivité. Quitter une page qui a chargé le script via un lien ouvre un nouveau document. La politique de navigation reprend la séparation des documents employée sur Discut. [Discut #56](https://github.com/rezolixx/discut-frontend/pull/56) · [Tchat #1](https://github.com/rezolixx/tchat-chat/pull/1)

## Configuration et vérifications avant activation

| Variable serveur | Défaut | Valeur à fournir pour chatnet.fr |
| --- | --- | --- |
| `CHATNET_ADSENSE_ENABLED` | `false` | `true` après validation finale |
| `ADSENSE_CMP_ID` | vide | Identifiant IAB du CMP certifié réellement installé |
| `ADSENSE_SLOT_BLOG_LIST` | vide | Identifiant à 10 chiffres de l’unité Display de l’index |
| `ADSENSE_SLOT_ARTICLE` | vide | Identifiant distinct de l’unité Display des articles |

Les valeurs doivent être accessibles pendant le build et l’exécution du site. Un emplacement absent, invalide ou dupliqué reste désactivé.

- Vérifier chatnet.fr dans le compte éditeur et confirmer le résultat du crawl de `/ads.txt`.
- Créer les deux unités Display pour ce domaine et désactiver **Auto Ads** pour ce site dans AdSense, y compris les vignettes et les annonces d’ancrage. Le script partagé peut appliquer automatiquement des réglages du compte.
- Installer le snippet indépendant fourni par le CMP certifié par Google, avec TCF 2.3 et une commande accessible pour rouvrir les préférences. Le CMP doit être opérationnel avant le script publicitaire. Utiliser un opt-in mondial pour ce parcours. L’application attend un signal TCF provenant du CMP configuré, avec consentement pour Google 755 et les finalités 1, 3 et 4. Google évalue aussi la chaîne TCF complète. La décision reste gérée par le CMP. Un retrait masque l’emplacement et bloque les nouvelles initialisations. [Exigences CMP Google](https://support.google.com/adsense/answer/13554116?hl=fr) · [Intégration TCF](https://support.google.com/adsense/answer/9804260?hl=fr)
- Vérifier les mentions de confidentialité, les parcours d’accord et de retrait avec le CMP réel, les URL servies et l’admissibilité du contenu. Valider sur mobile et ordinateur en utilisant les outils de prévisualisation appropriés. Les mesures locales avec annonces simulées ne préjugent pas des Core Web Vitals de terrain.

## Vérification locale

```sh
npm test
npm run typecheck
npm run lint
npm run build
node tests/adsense-browser.mjs
```

Le test navigateur requiert Playwright et Chromium. `PLAYWRIGHT_MODULE` et `PLAYWRIGHT_EXECUTABLE_PATH` permettent d’utiliser une installation externe. Le test lance deux builds locaux, remplace les requêtes Google par des réponses simulées et vérifie le séquencement de l’hydratation, le consentement, la navigation, les métadonnées, la géométrie et le CLS.
