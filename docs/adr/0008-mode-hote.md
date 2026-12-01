# ADR 0008 — Mode hôte (espace organisateur)

- Statut : accepté
- Date : 2026-12-01

## Contexte

Le sujet exige, dans l'app mobile : connexion et déconnexion avec le jeton dans expo-secure-store, la liste des capteurs mise à jour en temps réel sans rafraîchir, une fiche capteur avec l'historique 24 h / 7 jours, la commande de l'actionneur (la prise connectée) avec l'état réel renvoyé, et des notifications push déclenchées par les règles. Les modes invité et borne (ADR 0001) n'y répondent pas : ils ne voient ni les capteurs ni les règles.

Un bug empêchait aussi les alertes d'arriver : l'action « notifier » d'une règle n'envoie qu'aux jetons push des rôles `admin` et `host` (`notifyStaff` dans l'API), alors que l'app ne s'inscrivait qu'en mode invité, avec un jeton `guest`.

## Décision

Un troisième mode, **Hôte** (client qui loue la borne ; les comptes `host` et `admin` sont acceptés), à côté d'Invité et Borne.

- **Accès** : lien « Espace organisateur » sur l'accueil (`src/app/join.tsx`) vers `src/app/host-login.tsx`. `POST /auth/login { email, password }` ; un compte d'un autre rôle est refusé. La réponse `{ token, user }` est stockée dans expo-secure-store (`manora.hostSession`). Au montage du groupe, `GET /auth/me` vérifie la session : 401 ou 403 renvoie à la connexion (« session expirée ») ; hors ligne, la session est gardée.
- **Aiguillage** (`src/app/index.tsx`) : borne d'abord (priorité absolue), puis hôte connecté → `/sensors`, puis invité → `/gallery`, sinon `/join`.
- **Navigation** : `src/app/(host)/_layout.tsx` (pile + `HostProvider`) contient `(tabs)/` — Capteurs (`sensors`) et Compte (`account`, déconnexion) — et la fiche `sensor/[id]`. Pas d'onglet Journal : `GET /events` est réservé à l'administrateur.
- **Temps réel** : une WebSocket `/ws?token=` par session (`useLiveSocket`, partagé avec la borne et l'invité). `device.reading` et `device.status` mettent à jour la liste partagée par tous les écrans (`src/lib/device-list.ts`, testé) ; après une coupure, `GET /devices` est rappelé pour rattraper les mesures manquées.
- **Affichage générique** : le widget dépend du `type` et de l'`unit` de la capacité, jamais du modèle (pastille pour un état binaire, jauge pour un %, nombre avec unité, étiquette pour une énumération). Le vocabulaire métier (« Porte ouverte », « Présence détectée », « Allumée ») vient du nom de la capacité, avec un repli lisible pour un capteur inconnu. Logique copiée et adaptée du back-office (`src/lib/capabilities.ts`, testée), pas importée : chaque brique reste un dépôt autonome.
- **Historique** : `GET /devices/:id/readings?capability=&range=24h|7d`, regroupé par tranches (30 min sur 24 h, 3 h sur 7 jours ; moyenne pour une mesure, « actif dans la tranche » pour un état binaire) dans `src/lib/history.ts` (testé). Graphique dessiné avec react-native-svg, déjà présent pour les QR : pas de nouvelle dépendance native, donc pas de nouvel APK pour ce choix. Le lecteur d'écran lit un résumé (minimum, maximum, moyenne).
- **Commande** : chaque capacité en écriture a sa commande (bouton Allumer / Éteindre pour un binaire, choix pour une énumération, saisie pour un nombre). L'interface n'anticipe pas l'état : elle attend la réponse de `POST /devices/:id/commands`, qui renvoie l'état réel confirmé par l'appareil (jusqu'à 5 s), et affiche « Confirmé par l'appareil : Allumée » ou le message d'erreur de l'API (504 si le terminal ne confirme pas).
- **Notifications** : le groupe hôte inscrit le jeton Expo Push avec le JWT de l'hôte (`POST /push-tokens`), ce qui rattache le téléphone au rôle `host` et corrige le bug. Les alertes de règles n'ont pas de `data.url` : toucher une notification sans `url` ouvre `/sensors` si un hôte est connecté (`useNotificationRouting`).
- **États** : chargement, liste vide, erreur, hors ligne et serveur non configuré ont chacun leur message (`StateView`) ; chaque élément interactif a un `accessibilityLabel`.

## Conséquences

- L'API rattache un jeton push à un seul compte (`ON CONFLICT (token)`). Un téléphone connecté en hôte ne réinscrit donc pas son jeton comme invité : les alertes de règles passent avant les notifications « nouvelles photos ». Après la déconnexion de l'hôte, le jeton redevient invité au retour dans la galerie.
- Il n'existe pas de route pour retirer un jeton push : un téléphone déconnecté de l'espace organisateur, sans session invitée, peut encore recevoir les alertes jusqu'à ce que le jeton soit réattribué. À ajouter côté API (`DELETE /push-tokens`).
- L'API pourrait ajouter `data: { url: '/sensors' }` aux alertes de règles ; l'app le suit déjà.
- Push : Android uniquement, development build ou APK (voir ADR 0007).
