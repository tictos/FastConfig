# FastConfig

![Bannière de présentation FastConfig](docs/screenshots/banner.jpeg)

**Générateur interactif de scripts de configuration CLI multi-constructeurs** destiné aux administrateurs réseau, techniciens systèmes et étudiants (Packet Tracer, GNS3, EVE-NG, équipements physiques).

FastConfig permet de composer en temps réel des configurations prêtes à coller pour **Cisco IOS / IOS-XE**, **MikroTik RouterOS v7** et **Huawei VRP**, sur **Routeur** ou **Switch**, avec bascule **thème Clair / Sombre** et sans aucune inscription requise.

---

## Captures d'écran

### Mode Clair — Vue principale (60 % blocs modulaires / 40 % terminal CLI)

![FastConfig en thème clair](docs/screenshots/fastconfig-light.png)

### Mode Sombre — IPv6 Dual-Stack, choix exclusif SSH v2 / Telnet & terminal en direct

![FastConfig en thème sombre avec IPv6 Dual-Stack](docs/screenshots/fastconfig-dark.png)

### Composants matériels Packet Tracer (Ports Série WAN, Fibre / SFP, Loopback)

![Prise en charge des ports Série WAN et Fibre SFP](docs/screenshots/fastconfig-components.png)

### Mode Switch — Passerelle par défaut IPv4 & IPv6 (`ip default-gateway` / `ipv6 route ::/0`)

![Passerelle par défaut IPv4 et IPv6 sur Switch dans FastConfig](docs/screenshots/fastconfig-switch-gateway.png)

---

## Fonctionnalités principales

- **Multi-constructeurs & multi-équipements** :
  - **Cisco IOS / IOS-XE** (`configure terminal`, `enable secret`, `service password-encryption`, `crypto key generate rsa` compatible Packet Tracer, **SSH v2 ou Telnet uniquement**, `ipv6 unicast-routing` / Dual-Stack, `line vty`, `vlan`, `interface range`, `ip default-gateway` sur Switch L2, `ip route`, `end`)
  - **MikroTik RouterOS v7** (`/system identity`, `/system note`, `/user`, `/ip ssh`, `/ip service` exclusif SSH / Telnet, `/ip address` avec **conversion CIDR automatique**, `/ipv6 address add`, `/interface bridge vlan`, `/ip route`)
  - **Huawei VRP** (`system-view`, `sysname`, `super password`, `aaa`, `stelnet server enable` ou Telnet uniquement, `user-interface vty`, `ipv6` / `ipv6 enable`, `undo shutdown`, `port-group`, `ip route-static`, `return`)
  - Adaptation automatique des noms d'interfaces par défaut lors du passage **Routeur ↔ Switch** ou d'un changement de constructeur.
- **6 blocs modulaires activables à la carte** :
  1. **Identité & Système** — Nom d'hôte, domaine DNS, bannière MOTD.
  2. **Sécurité & Mots de passe locaux** — Mot de passe privilégié / Enable, console, option de chiffrement des secrets.
  3. **Accès distant (VTY / SSH / Telnet)** — Compte admin distant, choix strictement exclusif **SSH v2 uniquement (recommandé)** ou **Telnet uniquement** (les commandes RSA/SSH ne sont générées qu'en mode SSH v2).
  4. **Interfaces & Adressage IP (IPv4 / IPv6)** — Liste dynamique avec **IPv4, IPv6 seul ou Dual-Stack**, saisie inline du préfixe (`/0–/128`), détection automatique des adresses **Link-Local (`fe80::`)** et ajout rapide de composants matériels (type Packet Tracer) :
     - **Ethernet (cuivre)** (`GigabitEthernet`, `FastEthernet`, `ether`)
     - **Série WAN (HWIC / WIC)** (`Serial0/1/0`, encapsulation **HDLC / PPP / Frame-Relay**, option **DCE** avec **clock rate / baudrate**)
     - **Fibre optique / SFP** (`GigabitEthernet0/1/0`, `TenGigabitEthernet`, `sfp` / `sfp-sfpplus`, débit 1G/10G, `media-type sfp` / `combo-port fiber`)
     - **Loopback** et **VLAN / SVI**
  5. **VLANs & Segmentation** *(décoché par défaut)* — ID VLAN (`1–4094`), nom, plage de ports en mode accès.
  6. **Passerelle par défaut (Switch) / Routage Statique (Routeur)** *(décoché par défaut)* — En mode **Switch**, configure une passerelle **IPv4**, **IPv6** ou **les deux** (`ip default-gateway <IP>` / `ipv6 route ::/0 <IPv6>` sur Cisco, routes par défaut sur MikroTik et Huawei, avec rappel Link-Local et RA sur 2960 L2) ; en mode **Routeur**, gère une table de routes statiques multiples.
- **Règle de sécurité « Sans sauvegarde finale »** :
  - Aucune commande d'enregistrement permanent (`write memory`, `copy running-config startup-config`, `save`, `/export`) n'est jamais générée, afin que l'administrateur puisse coller, tester et valider ses changements avant de sauvegarder manuellement.
- **Application Desktop 100 % hors-ligne & ergonomie** :
  - **Icône personnalisée embarquée en local** (application, favicon, fenêtre Electron, installeur Windows `.ico` et package macOS `.png`), fonctionnelle même sans connexion Internet.
  - **Raccourcis automatiques** : le Setup Windows (NSIS) crée une icône sur le **Bureau** et dans le **Menu Démarrer**.
  - **Fenêtre & barres de défilement harmonisées** : suppression du cadre/fond blanc par défaut à l'ouverture sur Windows et macOS, barre de titre et scrollbars accordées dynamiquement au thème **Clair / Sombre** (persistant dans `localStorage`).
- **Validation légère & confort** :
  - Vérification instantanée IPv4, masques / préfixes CIDR, adresses et préfixes IPv6, noms d'hôtes, domaines DNS et IDs VLAN.
  - Conversion automatique des masques décimaux pointés (ex. `255.255.255.0`) en notation CIDR (`/24`) pour MikroTik RouterOS v7.
  - Bouton **Copier les commandes** avec retour visuel immédiat (`Commandes copiées !`).

---

## Prérequis & Installation

- **Node.js** `>= 20`
- **npm** `>= 10`

```bash
# 1. Cloner le dépôt
git clone https://github.com/<votre-utilisateur>/fastconfig.git
cd fastconfig

# 2. Installer les dépendances
npm install

# 3. Lancer le serveur de développement (port 3000)
npm run dev
```

Ouvrir ensuite [http://localhost:3000](http://localhost:3000) dans votre navigateur.

---

## Scripts disponibles

| Commande | Description |
| :--- | :--- |
| `npm run dev` | Démarre le serveur Vite sur le port `3000` |
| `npm run build` | Compile le bundle de production dans `dist/` |
| `npm run preview` | Prévisualise le build de production |
| `npm run lint` | Vérifie le typage TypeScript (`tsc --noEmit`) |
| `npx tsx --test src/utils/network.test.ts` | Exécute les 15 tests unitaires du moteur CLI et de validation |

---

## Exécutables Desktop (`.exe` & `.dmg`)

La configuration Electron (`electron/main.cjs`, `electron/preload.cjs` et `electron-builder.yml`) et les icônes offline (`desktop-assets/icon.ico` & `desktop-assets/icon.png`) sont prêtes pour empaqueter l'application en **Windows (`.exe`)** et **macOS (`.dmg`)** via le workflow GitHub Actions `.github/workflows/build-desktop.yml` :

- **Lancement manuel** : onglet **Actions → Exécution du workflow → Artifacts** pour télécharger les exécutables `.exe` et `.dmg`.
- **Publication automatique** : poussez un tag (ex. `git tag v1.0.0 && git push origin v1.0.0`) pour créer une **GitHub Release** contenant les installeurs `.exe` et `.dmg`.
- **Installeur Windows (NSIS)** : utilise l'icône personnalisée `FastConfig` et crée automatiquement un raccourci sur le **Bureau** ainsi que dans le **Menu Démarrer**.

---

## Architecture du projet

```text
├── desktop-assets/
│   ├── icon.ico              # Icône multi-résolutions Windows (.exe & Setup NSIS)
│   └── icon.png              # Icône haute résolution macOS (.dmg)
├── docs/
│   └── screenshots/          # Bannière et captures d'écran utilisées dans ce README
│       ├── banner.jpeg
│       ├── fastconfig-light.png
│       ├── fastconfig-dark.png
│       ├── fastconfig-components.png
│       └── fastconfig-switch-gateway.png
├── electron/
│   ├── icon.png              # Icône embarquée pour la fenêtre Electron
│   ├── main.cjs              # Point d'entrée Electron (thème natif, fenêtre sans cadre blanc)
│   └── preload.cjs           # Bridge IPC sécurisé pour synchroniser le thème
├── public/
│   └── app-icon.png          # Favicon et icône locale (100 % hors-ligne)
├── src/
│   ├── assets/
│   │   └── app-icon.png      # Icône intégrée directement dans la barre supérieure
│   ├── components/
│   │   ├── FormField.tsx     # Champ de saisie accessible avec validation inline
│   │   ├── ModuleCard.tsx    # Carte modulaire dépliable par case à cocher
│   │   ├── TerminalPanel.tsx # Terminal CLI sombre fixe avec bouton Copier
│   │   └── TopBar.tsx        # Barre supérieure (icône, constructeur, équipement, thème, reset)
│   ├── types/
│   │   ├── desktop.d.ts      # Typage TypeScript de l'API Desktop Electron
│   │   └── network.ts        # Types de configuration (IPv4/IPv6, passerelle Switch, CLI)
│   ├── utils/
│   │   ├── cliGenerator.ts   # Moteur de génération Cisco / MikroTik / Huawei
│   │   ├── defaults.ts       # Valeurs par défaut et adaptation multi-constructeurs
│   │   ├── networkValidation.ts # Validation IPv4, IPv6, VLAN, hostname et conversion CIDR
│   │   └── network.test.ts   # Suite de 15 tests unitaires (node:test)
│   ├── App.tsx               # Workspace principal 60/40
│   ├── index.css             # Tailwind CSS v4, thème sombre & scrollbars harmonisées
│   └── main.tsx              # Montage React
├── .npmrc                    # Configuration npm (legacy-peer-deps pour les builds CI)
├── electron-builder.yml      # Configuration NSIS/Portable (.exe) et DMG (.dmg)
├── index.html                # Point d'entrée HTML + initialisation thème sans flash
└── package.json
```

---

## Licence

Sous licence [Apache-2.0](LICENSE) (voir les en-têtes SPDX des fichiers sources).
