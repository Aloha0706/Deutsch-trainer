# Fil d'Ariane — Deutsch Trainer (De A1 à C1 Médical)

> **Statut :** Document de référence et feuille de route à moyen/long terme.
> **Instruction pour l'agent (Antigravity) :** Ce document décrit la vision complète et les évolutions futures (V1, V2, V3) du projet. **Ne code jamais une phase sans instruction explicite de l'utilisateur.** Utilise ce fichier comme boussole architecturale pour garantir que chaque ajout reste compatible avec la suite.

---

## 1. Vision & Philosophie

Construire une **salle de sport linguistique personnelle** (PWA 100 % hors-ligne, mobile + desktop) qui complète les manuels (*Begegnungen A1+/A2+*, *A-Grammatik*) et **Anki**, sans jamais chercher à les remplacer.

* **Rôle d'Anki :** mémoire à long terme (répétition espacée).
* **Rôle du Deutsch Trainer :** transpiration active (15 à 20 min/jour) sur les 3 muscles que les livres et flashcards travaillent mal :
  1. **Les réflexes grammaticaux sous pression** (genres, cas, *Satzbau*).
  2. **L'oreille active** (dictée et *shadowing*).
  3. **La production forcée** (construire une phrase entière depuis une intention en français).
* **Règle d'or d'évolution :** on n'implémente une nouvelle version que lorsque la précédente est réellement utilisée au quotidien.

---

## 2. Principes d'architecture (Non négociables)

1. **Séparation stricte Moteur / Contenu :** toute la logique d'interface et de correction vit dans le moteur (`React + TypeScript strict + Vite + Tailwind + Vitest`). Les exercices vivent exclusivement dans des fichiers JSON indépendants (`src/data/`).
2. **Zéro backend, zéro compte, 100 % hors-ligne :** tout tourne en local (`localStorage` uniquement pour la progression et les préférences). Compatibilité Android et iOS (bouton Retour explicite dans l'UI, `safe-area`, zéro CDN/police externe).
3. **Ergonomie zéro friction (AZERTY & mobile) :**
   * Mode sombre par défaut.
   * Navigation 100 % clavier sur PC (`Entrée` valider → `Entrée` suivant) et au pouce sur mobile.
   * Barre d'insertion rapide `ä` `ö` `ü` `ß` à la position du curseur.
4. **Correction intelligente :**
   * Support des variantes valides (`acceptedAnswers`).
   * Avertissement orange (au lieu d'un échec brutal) si la réponse est juste au mot près mais comporte une faute de majuscule ou d'Umlaut.
   * Mini-explication grammaticale en français (1 ligne max) après chaque validation.
5. **Passerelle Anki native :** bouton d'export des erreurs en `.tsv` (`Recto \t Verso \t Tag`) à la fin de chaque session.
6. **Vérification déterministe :** aucun contenu ni code n'est considéré comme valide tant que `scripts/validate_content.py`, `tsc`, `vitest` et `npm run build` ne passent pas au vert.

---

## 3. Extension du schéma de données (Préparer l'avenir sans casser la Phase 0)

Pour que le même moteur absorbe les niveaux A1, A2, B1, B2 puis le C1 médical sans refonte, le schéma JSON des chapitres et items doit rester rétrocompatible en ajoutant simplement des champs optionnels :

```json
{
  "bookId": "begegnungen_a1",
  "bookTitle": "Begegnungen A1+",
  "chapterId": "kap05",
  "title": "Alltag — Teil C",
  "level": "A1",
  "track": "alltag",
  "verifiedByHuman": false,
  "exercises": [
    {
      "id": "C1",
      "title": "Trennbare Verben",
      "instruction": "Complétez avec le verbe approprié.",
      "type": "fill_blank",
      "wordBank": ["abfahren", "zumachen", "aufhören"],
      "items": [
        {
          "id": "C1_1",
          "prompt": "Heinz ___ das Licht ___.",
          "acceptedAnswers": [["macht"], ["aus"]],
          "explanation": "ausmachen est un verbe séparable : le préfixe 'aus' part en fin de phrase.",
          "audioUrl": "/audio/begegnungen_a1/kap05/C1_1.mp3",
          "tags": ["verbes_separables", "A1"]
        }
      ]
    }
  ]
}
```

* **`track` (optionnel, défaut `"alltag"`) :** `"alltag"` | `"b2_exam"` | `"medizin"`. Permettra de filtrer les parcours plus tard.
* **`audioUrl` (optionnel) :** chemin relatif vers le `.mp3` généré localement. S'il est présent, le lecteur audio et le mode Dictée s'activent automatiquement sur l'item.
* **Types d'exercices supportés à terme :** `fill_blank`, `choice`, `reorder`, `transform`, `dictation` (V1), `speed_drill` (V1), `translation_fr_de` (V2).

---

## 4. Feuille de route détaillée

### V1 — Réflexes & Oreille *(Consolidation A1 → A2)*
*Déclencheur : à lancer une fois le squelette Phase 0 rodé et le Kapitel 5 pratiqué sur le terrain.*

#### 1. Pipeline Python de génération audio (`scripts/generate_audio.py`)
* Parcourt les fichiers JSON de `src/data/` et génère un fichier `.mp3` propre pour chaque phrase complète corrigée.
* Moteur privilégié : **`edge-tts`** (voix neuronales allemandes naturelles, ex. `de-DE-ConradNeural` / `de-DE-KatjaNeural`, gratuit) ou **`Piper`** pour du 100 % local hors-ligne.
* Mise à jour automatique du champ `audioUrl` dans le JSON (idempotent : ne régénère pas un fichier déjà existant).

#### 2. Mode Dictée (*Hörverstehen*) & Shadowing
* **Mode Dictée :** masque l'énoncé texte, joue l'audio (sélecteur de vitesse `0.85x` / `1.0x`, touche raccourci pour réécouter). L'utilisateur tape ce qu'il entend. À la validation, le moteur affiche un **diff mot par mot** (mots manqués ou mal déclinés surlignés en couleur).
* **Mode Shadowing :** lecture en boucle d'une phrase courte suivie d'une pause configurable (ex. 3 secondes) pour répéter à voix haute en imitant le rythme et l'accent tonique.

#### 3. Mode « Gym » — Speed-Drills chronométrés (Sessions de 2 minutes)
Des séries courtes et intenses dédiées aux 5 vrais verrous de l'allemand pour un francophone :
* **Genres & Pluriels :** défilement rapide `der` / `die` / `das` avec rappel des suffixes prédictifs (`-ung`, `-heit`, `-keit`, `-chen`, `-ik`, `-tion`…).
* **Cas & *Wechselpräpositionen* :** choisir *Akkusativ* vs *Dativ* en < 3 secondes sur des mini-contextes (*Wo?* statique vs *Wohin?* dynamique).
* **Architecture de phrase (*Satzbau*) :** transformer instantanément une principale en subordonnée (*weil*, *dass*, *obwohl*, *wenn*) pour automatiser le rejet du verbe conjugué en fin de phrase.
* **Verbes forts & Verbes à prépositions fixes :** *warten auf + Akk*, *leiden unter + Dat*, *sich erinnern an + Akk*, etc.

---

### V2 — Production active & Contenu réel *(Transition A2 → B1)*
*Déclencheur : à lancer à la fin de `Begegnungen A1+` / début de `Begegnungen A2+`.*

#### 1. Mode Production forcée (`translation_fr_de`)
* Affiche une intention concrète en français (basée sur les *Redemittel* du manuel ou des structures clés).
* L'utilisateur construit la phrase allemande entière de zéro (sans trous).
* Validation souple via `acceptedAnswers` + indication des mots-clés attendus (*chunks*).

#### 2. Pipeline externe « Mineur de contenu `i+1` » (`scripts/mine_subtitles.py`)
Pour sortir du cadre purement scolaire et entraîner l'oreille sur de l'allemand authentique (séries, vidéos, podcasts) :
* **Entrées :** une vidéo/audio + son fichier de sous-titres allemands (`.srt`) + un export texte de la liste des mots déjà connus dans Anki.
* **Traitement :** le script filtre les phrases pour ne garder que les phrases **`i+1`** (où l'utilisateur connaît tous les mots sauf **un seul**).
* **Sortie :** découpe automatiquement l'extrait audio correspondant via `FFmpeg` (3 à 6 secondes) et exporte au choix :
  * un fichier JSON directement lisible par le Deutsch Trainer (mode Dictée),
  * ou un paquet `.apkg` prêt à importer dans Anki.

---

### V3 — Passerelle B2 & C1 Médical *(Objectif FSP / FaMed / Internat)*
*Déclencheur : une fois le socle B1/B2 atteint.*

#### 1. Track `"medizin"` (Zéro code UI supplémentaire)
Utilisation directe des moteurs existants (Speed-Drill, Dictée, Production FR → DE) avec des fichiers JSON dédiés :
* **Paires *Fachsprache ↔ Laiensprache* :** entraînement réflexe dans les deux sens (*Pneumonie ↔ Lungenentzündung*, *Appendizitis ↔ Blinddarmentzündung*, *Myokardinfarkt ↔ Herzinfarkt*, *Dyspnoe ↔ Atemnot*, *Ikterus ↔ Gelbsucht*).
* **Scripts d'anamnèse (*Anamnesegespräch*) :** questions types (douleur OPQRST, antécédents, allergies, traitements, consommation) en mode production forcée et dictée.
* **Vocabulaire d'anesthésie-réanimation & urgences.**

#### 2. Sparring oral 100 % local (Module PC optionnel)
* Pipeline local branché sur **`Whisper`** (voix → texte en local) + un modèle local via **`Ollama`**.
* Permet des simulations de dialogues courts (5 min) ou d'anamnèses à l'oral, suivies d'un **débriefing grammatical structuré** (erreurs de cas, verbe mal placé, tournures plus naturelles).

---

## 5. Hors-périmètre explicite (Anti-usine à gaz)

Pour que le projet reste léger, rapide et maintenable :
* **Pas de moteur de répétition espacée (SRS) interne :** Anki le fait déjà infiniment mieux avec synchronisation cloud. On exporte les erreurs vers Anki.
* **Pas de gamification lourde** (ligues, badges, avatars, streaks culpabilisants).
* **Pas de base de données serveur ni d'authentification.**
* **Pas d'ingestion massive d'un livre entier en un coup :** on ajoute les chapitres au rythme réel de l'apprentissage, avec validation humaine (`verifiedByHuman: true`).

---

## 6. Protocole d'exécution pour Antigravity (Le jour J)

Lorsqu'une nouvelle étape de cette feuille de route sera déclenchée :
1. **Un chat = une fonctionnalité précise** (ex. *« Implémente uniquement le script `generate_audio.py` et le lecteur audio de la V1 »*).
2. **Lire d'abord `AGENTS.md` et `PROGRESS.md`** pour connaître l'état exact du dépôt.
3. **Proposer un plan en 5 à 8 lignes** avant de modifier le moindre fichier et attendre le feu vert.
4. **Verrouiller par les tests :** mettre à jour `scripts/validate_content.py` et les tests `vitest` à chaque ajout de format d'exercice.
5. **Mettre à jour `PROGRESS.md`** en fin de session avant le `git commit`.
