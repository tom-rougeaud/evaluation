# Évaluations de maths (version 2.0.0)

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
`index.html` (accueil) · `eleve/` · `admin/` · `contenus/3pm-diviseurs.json` (contenu, publié vers la base) · `commun.js` · `style.css` · `polices/` · `sw.js` · `supabase/`.

Tom Rougeaud · Réalisé avec l’aide de l’IA : Claude Sonnet 5.5 (Anthropic) · licence CC BY-NC 4.0.

## Tags NFC (une carte par chapitre)
- Évaluation : écrire sur le tag l’adresse `https://tom-rougeaud.github.io/evaluation/eleve/#IDENTIFIANT` où IDENTIFIANT est l’identifiant de l’évaluation (champ `id` du fichier JSON, ex. `3pm-diviseurs`). Le # n’est jamais envoyé au serveur.
- L’élève arrive directement sur cette évaluation (code demandé une seule fois par appareil si « Retenir mon code » reste coché).
- Si l’évaluation n’est pas affectée à sa classe ou pas ouverte, un message l’explique et la liste de ses évaluations s’affiche.
