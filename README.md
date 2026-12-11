# Manora Live — application mobile

Application Expo de Manora Live, la borne photo connectée de Manora (SAÉ IoT, BUT MMI 3).

Une seule app, trois modes :

- **Invité** (par défaut) : rejoindre l'événement (code ou QR de la borne), galerie en direct, mes photos, partage de photos dans la galerie.
- **Hôte** (espace organisateur, client qui loue la borne) : capteurs en direct, historique 24 h / 7 jours, commande de la prise connectée, alertes des règles en notification push.
- **Borne** : la tablette posée sur le photobooth. Aperçu caméra en direct, décompte 3-2-1, relecture, puis QR code pour récupérer la photo. Une règle du back-office (appui sur le bouton Zigbee) peut lancer le décompte à distance via le canal temps réel `booth`.

## Installation

```bash
npm install
cp .env.example .env   # renseigner EXPO_PUBLIC_API_URL
npx expo start
```

Sans `EXPO_PUBLIC_API_URL`, la borne fonctionne en mode démo : elle prend les photos sans les envoyer, et le mode invité affiche « serveur non configuré ».

Les notifications push et la caméra demandent un development build :

```bash
npx expo run:android   # ou : eas build --profile development
```

## Mode invité

1. L'invité scanne le QR de la borne (lien `manoralive://join?code=…`) ou saisit le code de l'événement.
2. **Galerie** : toutes les photos, en direct (nouvelles photos et suppressions sans rafraîchir), tirer pour rafraîchir.
3. **Mes photos** : les photos qu'il a partagées.
4. **Partager** : prendre une photo ou en choisir une, aperçu, envoi dans la galerie.
5. Toucher une photo l'ouvre en plein écran : enregistrer sur le téléphone, supprimer si c'est la sienne.

L'en-tête donne accès aux Réglages et à « Quitter l'événement ». Détails : [ADR 0005](docs/adr/0005-mode-invite.md).

## Mode hôte (espace organisateur)

1. Sur l'accueil, toucher **Espace organisateur**, puis se connecter avec le compte fourni par Manora (rôle `host` ou `admin`). Le jeton reste dans expo-secure-store ; au lancement suivant, l'app s'ouvre directement sur les capteurs.
2. **Capteurs** : chaque appareil avec son état en langage métier (« Allumée », « Appui simple », « 46,3 W »), sa connexion et sa batterie, mis à jour en direct sans rafraîchir. Tirer pour rafraîchir.
3. **Fiche capteur** : état actuel, commande des capacités en écriture (la prise : Allumer / Éteindre, avec l'état réel confirmé par l'appareil), historique 24 h ou 7 jours avec minimum, moyenne et maximum.
4. **Compte** : vérifier les notifications, se déconnecter.

Les règles de l'API (action « notifier ») envoient une notification au téléphone de l'hôte ; la toucher ouvre les capteurs. Les widgets sont choisis selon le type et l'unité de chaque capacité, jamais selon le modèle : un nouveau capteur s'affiche sans changer le code. Détails : [ADR 0008](docs/adr/0008-mode-hote.md).

## Passer une tablette en mode borne

1. Ouvrir **Réglages** depuis l'accueil.
2. Activer **Mode borne** et coller la clé d'API de la borne (créée dans le back-office).
3. Enregistrer : l'app démarre désormais directement sur la borne, en paysage et sans mise en veille.

Pour sortir du mode borne : appui long (1,5 s) sur le logo Manora.

## Structure

```
src/app/
  index.tsx            aiguillage au lancement : borne, puis hôte, puis invité
  join.tsx             accueil : rejoindre un événement (code ou lien manoralive://join?code=…)
  host-login.tsx       connexion à l'espace organisateur
  (guest)/
    _layout.tsx        session invitée, temps réel, pile
    (tabs)/            onglets : gallery, mine, share
    photo/[id].tsx     fiche photo plein écran
  (host)/
    _layout.tsx        session hôte, vérification du jeton, inscription push, pile
    (tabs)/            onglets : sensors (capteurs en direct), account (compte, déconnexion)
    sensor/[id].tsx    fiche capteur : état, commande, historique
  kiosk.tsx            la borne
  settings.tsx         réglages (mode borne, clé d'API)
src/components/        boutons, icônes, états, grille de photos, QR, décompte
  host/                carte capteur, widget de capacité, commande, graphique SVG
src/lib/               API, réglages (expo-secure-store), temps réel, galerie, charte
  capabilities.ts      libellés métier et choix du widget (repris du back-office)
  history.ts           historique regroupé par tranches, tracé
  device-list.ts       liste des capteurs tenue à jour par le temps réel
  host-context.tsx     session hôte et capteurs partagés entre les écrans
tests/                 node --test : logique pure (capacités, historique, capteurs, galerie, main levée) et configuration
```

## Contrat avec l'API

| Appel | Usage |
| --- | --- |
| `POST /photos` (multipart `photo`, `source=booth`, `Authorization: Bearer <clé>`) | envoi d'une photo de la borne, réponse `{ id, url }` |
| WebSocket `/ws?token=<clé>` | événements `booth.countdown`, `booth.sleep`, `booth.wake` |
| `POST /auth/guest` `{ code }` | l'invité rejoint l'événement, réponse `{ token, guest, event }` |
| `GET /photos?after=<id>&mine=1` | galerie et mes photos, plus récentes d'abord |
| `POST /photos` (multipart `photo`, `source=guest`) | partage d'une photo par un invité |
| `DELETE /photos/:id` | suppression de sa photo |
| WebSocket `/ws?token=<jeton invité>` | événements `photo.created`, `photo.deleted` |
| `POST /auth/login` `{ email, password }` | connexion de l'hôte, réponse `{ token, user }` (rôles `host` et `admin`) |
| `GET /auth/me` | vérification de la session hôte au lancement |
| `GET /devices`, `GET /devices/:id` | capteurs et actionneurs |
| `GET /devices/:id/readings?capability=&range=24h\|7d` | historique d'une capacité |
| `POST /devices/:id/commands` `{ capability, value }` | commande ; réponse : l'appareil avec son état réel (504 sans confirmation en 5 s) |
| WebSocket `/ws?token=<jeton hôte>` | événements `device.reading`, `device.status` |
| `POST /push-tokens` `{ token }` | inscription aux notifications (invité : nouvelles photos ; hôte : alertes des règles) |

## Vérifications

```bash
npm run lint
npm run typecheck
npm test
```

## Compiler et mettre à jour (EAS)

Projet Expo : `@mana_uca/manora-live`.

| Commande | Effet |
| --- | --- |
| `npm run build:apk` | APK de production, canal de mises à jour **prod** (tablette de la borne) |
| `npm run build:preview` | APK de test, canal **dev** |
| `npm run update:prod -- --message "…"` | Mise à jour over the air des APK de production |
| `npm run update:dev -- --message "…"` | Mise à jour over the air des APK de test |

Les mises à jour ne sont jamais appliquées d'office : l'app vérifie au lancement, au retour au premier plan et toutes les 30 min, puis affiche un bandeau « Une mise à jour est disponible » avec **Installer** et **Plus tard** (`src/components/update-banner.tsx`, `checkAutomatically: NEVER`).

Une mise à jour over the air ne remplace que le JavaScript et les images : un changement de module natif ou de `version` dans `app.json` demande un nouvel APK (`runtimeVersion` suit la version de l'app). L'adresse de l'API (`EXPO_PUBLIC_API_URL`) est une variable d'environnement EAS.

## Suivi d'erreurs (GlitchTip)

L'app utilise `@sentry/react-native` pointant vers GlitchTip (`src/lib/sentry.ts`, `src/lib/sentry-config.ts`) :
- désactivé par défaut en développement (`__DEV__`), actif en production ou si `EXPO_PUBLIC_SENTRY_ENVIRONMENT` est défini ;
- `tracesSampleRate: 0.1`, sans Session Replay ni collecte de données personnelles (`sendDefaultPii: false`) ;
- `SENTRY_DISABLE_AUTO_UPLOAD=true` est défini dans `eas.json` pour éviter l'envoi de sourcemaps sans jeton Sentry lors des builds EAS (à exporter aussi pour un build release local sans jeton).

## Usage de l'IA

Claude Code (Anthropic) a servi d'assistant de développement et de rédaction sur ce dépôt. Les décisions, les choix techniques et la validation du code et des documents sont ceux de l'auteur. Aucun secret (clé d'API, mot de passe, jeton) n'a été communiqué à l'outil.
