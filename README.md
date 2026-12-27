# FastConfig

![Bannière de présentation FastConfig](docs/screenshots/banner.jpeg)

**Générateur interactif de scripts de configuration CLI multi-constructeurs** destiné aux administrateurs réseau, techniciens systèmes et étudiants (Packet Tracer, GNS3, EVE-NG, équipements physiques).

FastConfig permet de composer en temps réel des configurations prêtes à coller pour **Cisco IOS / IOS-XE**, **MikroTik RouterOS v7** et **Huawei VRP**, sur **Routeur** ou **Switch**, avec bascule **thème Clair / Sombre** et sans aucune inscription requise.

---

## Captures d'écran

### Mode Clair — Vue principale (60 % blocs modulaires / 40 % terminal CLI)

![FastConfig en thème clair](docs/screenshots/fastconfig-light.png)

### Mode Sombre — Interface complète et terminal en direct

![FastConfig en thème sombre](docs/screenshots/fastconfig-dark.png)

### Composants matériels Packet Tracer (Ports Série WAN, Fibre / SFP, Loopback)

![Prise en charge des ports Série WAN et Fibre SFP](docs/screenshots/fastconfig-components.png)

---

## Fonctionnalités principales

- **Multi-constructeurs & multi-équipements** :
  - **Cisco IOS / IOS-XE** (`configure terminal`, `enable secret`, `service password-encryption`, RSA 2048 + SSH v2, `line vty`, `vlan`, `interface range`, `ip route`, `end`)
  - **MikroTik RouterOS v7** (`/system identity`, `/system note`, `/user`, `/ip ssh`, `/ip service`, `/ip address` avec **conversion CIDR automatique**, `/interface bridge vlan`, `/ip route`)
  - **Huawei VRP** (`system-view`, `sysname`, `super password`, `aaa`, `stelnet server enable`, `user-interface vty`, `undo shutdown`, `port-group`, `ip route-static`, `return`)
  - Adaptation automatique des noms d'interfaces par défaut lors du passage **Routeur ↔ Switch** ou d'un changement de constructeur.
- **6 blocs modulaires activables à la carte** :
  1. **Identité & Système** — Nom d'hôte, domaine DNS, bannière MOTD.
  2. **Sécurité & Mots de passe locaux** — Mot de passe privilégié / Enable, console, option de chiffrement des secrets.
  3. **Accès distant (VTY / SSH)** — Compte admin distant, choix **SSH v2 uniquement** ou **SSH + Telnet**.
  4. **Interfaces & Adressage IP** — Liste dynamique avec ajout rapide de composants matériels (type Packet Tracer) :
     - **Ethernet (cuivre)** (`GigabitEthernet`, `FastEthernet`, `ether`)
     - **Série WAN (HWIC / WIC)** (`Serial0/1/0`, encapsulation **HDLC / PPP / Frame-Relay**, option **DCE** avec **clock rate / baudrate**)
     - **Fibre optique / SFP** (`GigabitEthernet0/1/0`, `TenGigabitEthernet`, `sfp` / `sfp-sfpplus`, débit 1G/10G, `media-type sfp` / `combo-port fiber`)
     - **Loopback** et **VLAN / SVI**
  5. **VLANs & Segmentation** *(décoché par défaut)* — ID VLAN (`1–4094`), nom, plage de ports en mode accès.
  6. **Routage Statique / Passerelle** *(décoché par défaut)* — Réseau cible, masque / CIDR, passerelle / Next-Hop.
- **Règle de sécurité « Sans sauvegarde finale »** :
  - Aucune commande d'enregistrement permanent (`write memory`, `copy running-config startup-config`, `save`, `/export`) n'est jamais générée, afin que l'administrateur puisse coller, tester et valider ses changements avant de sauvegarder manuellement.
- **Validation légère & ergonomie** :
  - Vérification instantanée IPv4, masques / préfixes CIDR, noms d'hôtes, domaines DNS et IDs VLAN.
  - Conversion automatique des masques décimaux pointés (ex. `255.255.255.0`) en notation CIDR (`/24`) pour MikroTik RouterOS v7.
  - Bouton **Copier les commandes** avec retour visuel immédiat (`Commandes copiées !`).
  - **Thème Clair / Sombre** persistant dans `localStorage`.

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
| `npx tsx --test src/utils/network.test.ts` | Exécute les tests unitaires du moteur CLI et de validation |

---

## Exécutables Desktop (`.exe` & `.dmg`)

La configuration Electron (`electron/main.cjs` et `electron-builder.yml`) est prête pour empaqueter l'application en **Windows (`.exe`)** et **macOS (`.dmg`)** via un workflow GitHub Actions à créer dans `.github/workflows/build-desktop.yml` depuis l'interface GitHub :

- **Lancement manuel** : onglet **Actions → Run workflow** pour télécharger les artefacts générés.
- **Publication automatique** : poussez un tag (ex. `git tag v1.0.0 && git push origin v1.0.0`) pour créer une **GitHub Release** contenant les fichiers `.exe` et `.dmg`.

---

## Architecture du projet

```text
├── docs/
│   └── screenshots/          # Captures d'écran utilisées dans ce README
├── electron/
│   └── main.cjs              # Point d'entrée Electron pour les builds desktop
├── electron-builder.yml      # Configuration NSIS/Portable (.exe) et DMG (.dmg)
├── index.html                # Point d'entrée HTML + initialisation thème sans flash
├── src/
│   ├── components/
│   │   ├── FormField.tsx     # Champ de saisie accessible avec validation inline
│   │   ├── ModuleCard.tsx    # Carte modulaire dépliable par case à cocher
│   │   ├── TerminalPanel.tsx # Terminal CLI sombre fixe avec bouton Copier
│   │   └── TopBar.tsx        # Barre supérieure (constructeur, équipement, thème, reset)
│   ├── types/
│   │   └── network.ts        # Types TypeScript de configuration et sortie CLI
│   ├── utils/
│   │   ├── cliGenerator.ts   # Moteur de génération Cisco / MikroTik / Huawei
│   │   ├── defaults.ts       # Valeurs par défaut et adaptation multi-constructeurs
│   │   ├── networkValidation.ts # Validation IPv4, VLAN, hostname et conversion CIDR
│   │   └── network.test.ts   # Suite de tests unitaires (node:test)
│   ├── App.tsx               # Workspace principal 60/40
│   ├── index.css             # Tailwind CSS v4 + variante @custom-variant dark
│   └── main.tsx              # Montage React
└── package.json
```

---

## Licence

Sous licence [Apache-2.0](LICENSE) (voir les en-têtes SPDX des fichiers sources).
