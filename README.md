# Évaluations de maths (version 2.9.0)

Évaluations en ligne pour la voie professionnelle : **3PM**, **CAP**, **2de pro**, **1re pro**, **Tle pro**.

👉 En ligne : https://tom-rougeaud.github.io/evaluation/

## Ce que fait la version 2
- Questions **QCM** ou **valeur à écrire**, corrigées automatiquement par le serveur (la page ne contient jamais les réponses).
- Unité facultative mais contrôlée : « 50 », « 50 € », « 50 euros », « 50 EURO » acceptés ; « 50 % » refusé. Virgule ou point acceptés. Fraction irréductible exigée quand la question le demande.
- Correction **détaillée et complète** (réponse donnée, réponse attendue, explication) affichée dès que la copie est rendue.
- L’élève entre un **code personnel** (liste de classe importée par l’enseignant(e)) : son nom s’affiche automatiquement.
- Espace **enseignant(e)** (`admin/`) : classes, import de la liste, codes, différenciation par élève (temps majoré, taille du texte, sorties tolérées), durée et ouverture par classe, résultats, copie détaillée, export CSV, purge RGPD.
- Direction artistique du manuel : Nunito Sans + Outfit, couleur de chapitre (nombre = bleu).

## Mise en route (une seule fois, par Tom)
1. Dans Supabase (projet « flash-maths ») : les fonctions `eval_*` et le schéma `evaluation` sont déjà créés. Coller `supabase/05_suppressions.sql` dans l’éditeur SQL (fonctions de suppression).
2. Remplir `config.js` : adresse du projet et clé **publique** (publishable / anon). Jamais de clé « service_role ».
3. Se connecter dans `admin/` avec l’identifiant et le mot de passe provisoire, puis choisir son mot de passe.
4. Publier l’évaluation (onglet « Évaluations »), créer la classe, importer la liste, imprimer les codes, ouvrir l’évaluation.

## Limites connues
- Le comptage des sorties dissuade et laisse une trace ; il n’empêche pas d’utiliser un autre appareil.
- Il faut une connexion internet pour passer l’évaluation.

## Fichiers
`index.html` (accueil) · `eleve/` · `admin/` · `contenus/` (un fichier JSON par chapitre + `index.json`, publiés vers la base depuis l’onglet « Évaluations ») · `commun.js` · `style.css` · `polices/` · `sw.js` · `supabase/`.

Tom Rougeaud · Réalisé avec l’aide de l’IA : Claude Sonnet 5.5 (Anthropic) · licence CC BY-NC 4.0.

## Tags NFC (une carte par chapitre)
- Évaluation : écrire sur le tag l’adresse `https://tom-rougeaud.github.io/evaluation/eleve/#IDENTIFIANT` où IDENTIFIANT est l’identifiant de l’évaluation (champ `id` du fichier JSON, ex. `3pm-diviseurs`). Le # n’est jamais envoyé au serveur.
- L’élève arrive directement sur cette évaluation (code demandé une seule fois par appareil si « Retenir mon code » reste coché).
- Si l’évaluation n’est pas affectée à sa classe ou pas ouverte, un message l’explique et la liste de ses évaluations s’affiche.

## Suivi en direct, blocage et validation (v2.3.0)
- **Valider ma réponse** : bouton sur chaque question ; la réponse est envoyée tout de suite et ne peut plus changer (même en rechargeant ou en forçant l’envoi).
- **Suivi en direct** (espace enseignant(e)) : questions validées, progression en %, temps restant, sorties, élèves bloqués ; actualisation toutes les 4 s, alerte (titre de l’onglet, son et notification facultatifs).
- **Blocage** : au dépassement du nombre de sorties, la copie est mise en pause (plus rendue d’office). L’élève voit « Appelle ton professeur(e) ». Déblocage depuis le suivi, ou par un code réservé saisi sur le téléphone de l’élève. Le code est vérifié par le serveur et n’apparaît que dans l’espace enseignant(e) connecté(e), jamais dans les fichiers du site.
- L’ouverture d’une évaluation place toujours en haut de page.

## Nombre de questions, notes et durée (v2.6.1)
- Une évaluation peut avoir autant de questions que nécessaire (pas forcément 20). Chaque question vaut `pts` points (1 par défaut) ; la note est toujours ramenée sur 20 : `points obtenus ÷ total des points × 20`.
- Durée conseillée, calculée automatiquement à la publication puis proposée dans l’onglet « Évaluations » (modifiable par classe) : QCM 0,75 min, question à valeur 1,5 min, marge de 10 %, arrondi aux 5 minutes supérieures (calé sur le chapitre 1 : 20 questions en 25 min). Pour imposer une autre valeur, ajouter `"duree_min": 60` dans le fichier JSON du chapitre.
- Accueil élève : après avoir rendu une copie, l’élève retrouve sa note (sur 20 et en points) sur la carte de l’évaluation, un tableau « Mes notes » avec la moyenne, et le bouton « Voir ma correction ».

## Évaluations de 3PM (10 chapitres)
Un fichier par chapitre dans `contenus/` : `3pm-diviseurs` (ch. 1), `3pm-fractions-puissances`, `3pm-calcul-litteral`, `3pm-proportionnalite`, `3pm-fonctions`, `3pm-statistiques`, `3pm-probabilites`, `3pm-pythagore-trigo`, `3pm-echelles-thales`, `3pm-espace-transformations`. Chacun : 20 questions (10 QCM, 10 valeurs), 25 minutes, note sur 20. L’identifiant du fichier sert dans l’adresse du tag NFC : `…/eleve/#3pm-fonctions`.

## Formules en LaTeX (v2.6.1)
Fractions, puissances, racines et formules s’affichent avec **KaTeX** (dossier `katex/`, fichiers locaux, licence MIT, aucun CDN).
Dans les textes des évaluations : `$\dfrac{3}{4}$`, `$2^{5}\times 5^{2}$`, `$\sqrt{49}$` ; les écritures simples `3/4` (entiers), `2³`, `m²`, `√49` sont converties automatiquement (voir `mathtex.js`). Une date comme 30/11/2026 reste du texte.

## Lien vers le manuel de 3e (v2.7.0)
- Accueil : bouton vers le manuel de 3e.
- Écran de correction (après la copie rendue seulement) : bouton vers le chapitre du manuel. Aucun lien pendant l’évaluation.

## Version 2.7.1 : audit des fenêtres et des formules
- Testé de 240 à 1920 px avec les 10 évaluations de 3PM affichées en copie d’élève (base simulée) : aucune formule coupée, aucune erreur KaTeX, aucune erreur de console.
- Corrigé : exposants négatifs (10⁻²), mots accentués (côté², hypoténuse²), racines de sommes, puissances de parenthèses et polynômes écrits d’un bloc, qui s’affichaient en partie en texte ordinaire.
- Corrigé : les tableaux des énoncés défilent maintenant sur petit écran au lieu de dépasser (la règle d’empilement des tableaux ne concerne plus que l’espace enseignant(e)).
- Mise à jour du cache hors ligne : evaluation-v2.7.1.

## Version 2.9.0 : évaluations de CAP
- 9 évaluations de CAP (une par chapitre du manuel « Maths · CAP »), au même format que 2de : 20 questions de 1 point (10 QCM et 10 valeurs), partie A « Automatismes » puis partie B « Situations professionnelles », 25 minutes.
- Fichiers `contenus/cap-<chapitre>.json`, listés dans `contenus/index.json` (boutons de l’admin).
- Lien « Manuel de CAP » sur l’accueil et dans la correction (le manuel de CAP est une seule page).
- Mise à jour du cache hors ligne : evaluation-v2.9.0.

## Version 2.8.0 : évaluations de 2de Bac Pro
- 8 évaluations de 2de, une par chapitre du manuel « Maths et MCV · 2de » : `contenus/2de-<chapitre>.json` (prix-marges-tva, statistique, premier-degre, reductions-factures, fonctions-courbes, fluctuation-probabilites, geometrie, tableaux-double-entree).
- Même format que 3PM : 20 questions (10 QCM, 10 valeurs), 1 point chacune, 25 minutes, note sur 20, correction détaillée. Toutes les réponses sont recalculées par un script indépendant et passent le validateur.
- `contenus/index.json` liste les 18 évaluations (10 de 3PM, 8 de 2de) : un bouton par évaluation dans l’espace enseignant(e).
- Après la copie rendue, le bouton de manuel renvoie vers le manuel de 3e ou de 2de (https://tom-rougeaud.github.io/mcv/2de/#/cN) selon l’évaluation.
- Mise à jour du cache hors ligne : evaluation-v2.8.0.
- À faire par Tom : dans l’espace enseignant(e), onglet Évaluations, cliquer sur chaque évaluation de 2de pour la publier (rien à changer dans Supabase : le champ niveau est libre).
