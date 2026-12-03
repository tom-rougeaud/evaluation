/* ============================================================
   Projet : Évaluations (espace élève)  ·  Version : 2.3.0  ·  Date : 29/11/2026
   Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
   Réalisé avec l’aide de l’IA : Claude Sonnet 5.5 (Anthropic)
   Déroulé : code personnel → liste → information (RGPD) → épreuve → correction détaillée.
   La correction est faite sur le serveur : la page ne contient jamais les réponses.
   ============================================================ */
"use strict";
(function () {
  const { el, remplir, lire, ecrire, retirer, appel } = window.Commun;

  /* Toujours arriver en haut de page : le navigateur ne doit pas restaurer l’ancienne position de défilement */
  try { history.scrollRestoration = "manual"; } catch (e) { /* non pris en charge : sans effet */ }

  /* ===== SECTION : Constantes ===== */
  const CLE_CODE = "code";                /* code personnel retenu sur CET appareil (stockage local, facultatif) */
  const CLE_SESSION = "session";          /* jeton de connexion (stockage d’onglet, effacé à la fermeture) */
  const DUREE_MINI_SORTIE_MS = 400;       /* ms : en dessous, ce n’est pas une vraie sortie */
  const DELAI_SAUVEGARDE_MS = 1500;       /* ms : enregistrement après la dernière frappe */
  const PERIODE_SAUVEGARDE_MS = 20000;    /* ms : enregistrement de sécurité régulier */
  const app = document.getElementById("app");

  /* ===== SECTION : État ===== */
  /* Adresse du tag NFC : …/eleve/#identifiant-de-l-evaluation → l’élève arrive directement sur cette évaluation (le # n’est jamais envoyé au serveur) */
  let cible = decodeURIComponent((location.hash || "").slice(1)).trim();
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(cible)) cible = "";
  let jeton = lire(CLE_SESSION, true);    /* jeton signé par le serveur */
  let vue = null;                         /* { eleve, evaluations } */
  let ep = null;                          /* épreuve en cours (voir demarrer) */
  const E = { minuterie: null, auto: null, blur: null, champ: 0 };

  /* ===== SECTION : Outils d’affichage ===== */
  function appliquerTaille(pct) { document.documentElement.style.setProperty("--taille", (17 * (pct || 100) / 100) + "px"); }
  function titrePage(sur, titre) { return el("div", { class: "titre-page" }, el("div", { class: "sur" }, sur), el("h1", {}, titre)); }
  function message(texte, classe) { return el("p", { class: classe || "alerte", role: "alert" }, texte); }
  function mmss(s) { s = Math.max(0, s); return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); }
  /* Affiche une erreur ; si la session est perdue, revient à la connexion */
  function erreur(zone, e) {
    if (e && (e.code === "session_invalide" || e.code === "session_expiree")) { deconnecter(); return; }
    zone.prepend(message(e && e.message ? e.message : "Un problème est survenu, recommence."));
  }

  /* ===== SECTION : Connexion par code personnel ===== */
  function ecranConnexion(msg) {
    appliquerTaille(100); window.scrollTo(0, 0);
    /* Code en deux champs de 5 caractères séparés par un tiret : majuscules automatiques, caractères autres que lettres et chiffres retirés */
    const attrs = (id, etiq) => ({ class: "champ champ-code", id, type: "text", autocomplete: "off", autocapitalize: "characters", autocorrect: "off", spellcheck: "false", maxlength: "5", size: "5", "aria-label": etiq, "aria-describedby": "aide-code" });
    const gauche = el("input", attrs("code-a", "Code personnel : 5 premiers caractères (à gauche du tiret)"));
    const droite = el("input", attrs("code-b", "Code personnel : 5 derniers caractères (à droite du tiret)"));
    const nettoyer = t => t.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const repartir = t => { const v = nettoyer(t); gauche.value = v.slice(0, 5); droite.value = v.slice(5, 10); (v.length >= 5 ? droite : gauche).focus(); };
    gauche.addEventListener("input", () => { const v = nettoyer(gauche.value); if (v.length > 5) repartir(v); else { gauche.value = v; if (v.length === 5) droite.focus(); } });
    droite.addEventListener("input", () => { droite.value = nettoyer(droite.value).slice(0, 5); });
    [gauche, droite].forEach(c => c.addEventListener("paste", ev => { ev.preventDefault(); const t = (ev.clipboardData && ev.clipboardData.getData("text")) || ""; repartir(c === droite ? gauche.value + t : t); }));
    droite.addEventListener("keydown", ev => { if (ev.key === "Backspace" && !droite.value) { ev.preventDefault(); gauche.focus(); } });
    const champ = { get value() { return gauche.value + "-" + droite.value; } };   /* valeur envoyée : « XXXXX-XXXXX » (le serveur ignore la casse et le tiret) */
    const zone = el("div", {});
    const bouton = el("button", { class: "btn marque", type: "submit" }, "Me connecter");
    const retenir = el("input", { type: "checkbox", id: "retenir" }); retenir.checked = true;
    const form = el("form", {}, el("label", { class: "etiq", for: "code-a" }, "Mon code personnel"), el("div", { class: "code-duo" }, gauche, el("span", { class: "tiret", "aria-hidden": "true" }, "–"), droite),
      el("p", { class: "doux", id: "aide-code" }, "C’est le code donné par ton professeur(e) : 5 caractères à gauche, 5 à droite. Majuscules ou minuscules, peu importe. Il n’y a jamais la lettre O, le chiffre zéro, la lettre I, le chiffre 1 ni la lettre L. Tu n’as pas besoin de taper ton nom."),
      el("p", { class: "doux" }, "Conseil : recopie ton code à la fin de ton cahier de maths ET dans l’appli Notes de ton téléphone. Si tu changes de téléphone, tu en auras besoin."),
      el("p", {}, el("label", { for: "retenir" }, retenir, " Retenir mon code sur cet appareil (à décocher sur un ordinateur partagé)")),
      el("p", {}, bouton));
    form.addEventListener("submit", async ev => {
      ev.preventDefault(); bouton.disabled = true; zone.textContent = "";
      try {
        const r = await appel("eval_connexion_eleve", { p_code: champ.value });
        if (r.erreur) { zone.append(message(window.Commun.MESSAGES[r.erreur] || "Code incorrect.")); bouton.disabled = false; return; }
        if (retenir.checked) ecrire(CLE_CODE, champ.value.trim().toUpperCase()); else retirer(CLE_CODE);
        jeton = r.token; ecrire(CLE_SESSION, jeton, true); vue = r; ouvrirCible();
      } catch (e) { zone.append(message(e.message)); bouton.disabled = false; }
    });
    remplir(app, titrePage("Évaluations de maths", "Passer une évaluation"), msg ? message(msg, "info") : null,
      el("div", { class: "carte accent" }, form, zone),
      el("p", { class: "doux" }, el("a", { class: "lien", href: "../index.html#confidentialite" }, "Confidentialité : ce qui est envoyé"), " · ", el("a", { class: "lien", href: "../index.html" }, "Accueil")));
  }
  /* Connexion automatique avec le code retenu sur l’appareil ; en cas d’échec, le code retenu est oublié et l’écran de connexion s’affiche */
  async function connexionAuto(code) {
    remplir(app, titrePage("Évaluations de maths", "Connexion…"), el("p", { class: "doux", role: "status" }, "Connexion avec le code retenu sur cet appareil…"));
    try {
      const r = await appel("eval_connexion_eleve", { p_code: code });
      if (r.erreur) { if (r.erreur === "trop_d_essais") { ecranConnexion(window.Commun.MESSAGES.trop_d_essais); return; } retirer(CLE_CODE); ecranConnexion("Ton code retenu n’est plus valable. Saisis ton code."); return; }
      jeton = r.token; ecrire(CLE_SESSION, jeton, true); vue = r; ouvrirCible();
    } catch (e) { ecranConnexion(e && e.message ? e.message : "Connexion impossible pour le moment."); }
  }
  /* Quitte la session (jeton effacé). oublier = true : le code retenu sur l’appareil est aussi effacé (bouton « Me déconnecter »). */
  function deconnecter(msg, oublier) {
    jeton = null; retirer(CLE_SESSION, true); vue = null; ep = null;
    if (oublier) retirer(CLE_CODE);
    const code = lire(CLE_CODE);
    if (code && !oublier) { connexionAuto(code); return; }
    ecranConnexion(msg);
  }
  /* Après connexion : va directement à l’évaluation du tag NFC (une seule fois), sinon à la liste */
  async function ouvrirCible() {
    if (!cible) { ecranListe(); return; }
    if (!vue || !vue.evaluations) { try { vue = await appel("eval_moi", { p_token: jeton }); } catch (e) { return erreur(app, e); } }
    const id = cible; cible = ""; history.replaceState(null, "", location.pathname + location.search);
    const ev = vue.evaluations.find(x => x.id === id);
    if (!ev) { ecranListe("Cette évaluation n’est pas prévue pour ta classe. Voici les évaluations prévues pour toi."); return; }
    appliquerTaille(vue.eleve.taille_texte);
    if (ev.etat === "rendue") voirCorrection(ev);
    else if (ev.etat === "en_cours") demarrer(ev, true);
    else if (ev.ouverte) ecranInfo(ev);
    else ecranListe("Cette évaluation n’est pas encore ouverte. Ton professeur(e) l’ouvrira.");
  }

  /* ===== SECTION : Liste des évaluations ===== */
  async function ecranListe(msg) {
    if (!vue) { try { vue = await appel("eval_moi", { p_token: jeton }); } catch (e) { return erreur(app, e); } }
    appliquerTaille(vue.eleve.taille_texte); window.scrollTo(0, 0);
    const cartes = vue.evaluations.map(ev => {
      let action;
      if (ev.etat === "rendue") action = el("button", { class: "btn clair", type: "button", onclick: () => voirCorrection(ev) }, "Voir ma correction");
      else if (ev.etat === "en_cours") action = el("button", { class: "btn marque", type: "button", onclick: () => demarrer(ev, true) }, "Reprendre");
      else if (ev.ouverte) action = el("button", { class: "btn marque", type: "button", onclick: () => ecranInfo(ev) }, "Commencer");
      else action = el("span", { class: "etiquette doux" }, "Pas encore ouverte");
      const note = ev.etat === "rendue" && ev.note != null ? el("p", { class: "ma-note" }, el("b", {}, "Ta note : " + String(ev.note).replace(".", ",") + " / 20"), el("span", { class: "doux" }, " (" + String(ev.points).replace(".", ",") + " sur " + String(ev.total).replace(".", ",") + " points)")) : null;
      return el("div", { class: "carte accent" }, el("h2", {}, ev.titre), el("p", { class: "doux" }, "Durée : " + ev.duree_min + " minutes · Niveau " + ev.niveau.toUpperCase()), note, el("p", {}, action));
    });
    /* Récapitulatif des notes : visible dès qu’une copie est rendue, à chaque retour sur l’accueil */
    const rendues = vue.evaluations.filter(ev => ev.etat === "rendue" && ev.note != null);
    const moy = rendues.length ? Math.round(10 * rendues.reduce((t, ev) => t + Number(ev.note), 0) / rendues.length) / 10 : null;
    const recap = rendues.length ? el("div", { class: "carte", id: "mes-notes" }, el("h2", {}, "Mes notes"),
      el("table", { class: "doc" }, el("thead", {}, el("tr", {}, el("th", { scope: "col" }, "Évaluation"), el("th", { scope: "col" }, "Note"))),
        el("tbody", {}, rendues.map(ev => el("tr", {}, el("td", {}, ev.titre), el("td", {}, String(ev.note).replace(".", ",") + " / 20"))))),
      rendues.length > 1 ? el("p", { class: "doux" }, "Moyenne : " + String(moy).replace(".", ",") + " / 20") : null) : null;
    remplir(app, titrePage("Bonjour", vue.eleve.prenom + " " + vue.eleve.nom), msg ? message(msg, "info") : null, el("p", { class: "doux" }, "Classe : " + vue.eleve.classe), recap,
      cartes.length ? cartes : el("p", { class: "info" }, "Aucune évaluation n’est prévue pour ta classe pour le moment."),
      el("p", { class: "ligne" }, el("button", { class: "btn clair", type: "button", onclick: () => window.Commun.ouvrirInstallation() }, "Installer l’appli"),
        el("button", { class: "btn clair", type: "button", onclick: () => deconnecter("Tu es déconnecté(e).", true) }, "Me déconnecter (oublier mon code)")));
    window.Commun.proposerInstallation(() => !ep);
  }

  /* ===== SECTION : Information avant de commencer (ce qui est envoyé ou non) ===== */
  function ecranInfo(ev) {
    window.scrollTo(0, 0);
    const liste = (...t) => el("ul", {}, t.map(x => el("li", {}, x)));
    remplir(app, titrePage(ev.titre, "Avant de commencer"),
      el("div", { class: "carte accent" },
        el("h2", {}, "Ce qui sera envoyé à ton professeur(e)"),
        liste("Ton nom, ton prénom et ta classe (ils sont déjà dans sa liste de classe).", "Tes réponses, enregistrées au fur et à mesure.",
          "L’heure de début et de fin de ta copie.", "Le nombre de fois où tu quittes la page, et le temps passé hors de la page.", "Ta note et ta correction."),
        el("h2", {}, "Ce qui n’est PAS envoyé"),
        liste("Rien de ce qu’il y a sur ton téléphone ou ton ordinateur : photos, messages, contacts, applis.", "Aucune photo, aucun son, aucune vidéo : ni caméra ni micro.",
          "Ta position, ton historique de navigation, le contenu des autres onglets.", "Tes réglages (mode silencieux, ne pas déranger…)."),
        el("p", { class: "doux" }, "Comme pour tout site, le serveur voit l’adresse réseau de ta connexion. Elle ne sert qu’à bloquer les essais de code ratés et n’est gardée que 24 heures. Les données sont hébergées dans l’Union européenne. Seul(e) ton professeur(e) y a accès."),
        el("h2", {}, "Comment ça se passe"),
        liste("Durée : " + ev.duree_min + " minutes, comptées par le serveur. Quand le temps est fini, ta copie est rendue toute seule.",
          "Tu ne peux faire cette évaluation qu’une seule fois.", "Reste sur la page. Chaque sortie est comptée ; fermer la page puis revenir compte aussi comme une sortie. Trop de sorties bloquent ta copie : il faudra appeler ton professeur(e).",
          "Valide chaque réponse avec le bouton « Valider ma réponse » : elle est alors envoyée à ton professeur(e) et tu ne peux plus la changer.", "Ton écran reste allumé si ton appareil le permet.", "Dès que tu rends ta copie, tu vois ta note et la correction détaillée de chaque question."),
        el("p", { class: "ligne" }, el("button", { class: "btn marque", type: "button", onclick: () => demarrer(ev, false) }, "Je suis prêt(e), je commence"),
          el("button", { class: "btn clair", type: "button", onclick: ecranListe }, "Retour"))));
  }

  /* ===== SECTION : Démarrage de l’épreuve ===== */
  async function demarrer(ev, reprise) {
    let r;
    try { r = await appel("eval_commencer", { p_token: jeton, p_eval: ev.id }); }
    catch (e) {
      if (e.code === "deja_rendue") { return voirCorrection(ev); }
      return erreur(app, e);
    }
    appliquerTaille(r.taille_texte);
    ep = { id: ev.id, titre: r.titre, contenu: r.contenu, reponses: r.reponses || {}, sorties: r.sorties, horsMs: r.hors_s * 1000, seuil: r.seuil,
      finLocale: performance.now() + r.restant_s * 1000, cache: null, rendue: false, enCours: false, verrouEcran: null,
      validees: Array.isArray(r.validees) ? r.validees.slice() : [], bloquee: false, figer: {} };
    afficherEpreuve(); window.scrollTo(0, 0);
    demarrerChrono();
    garderEcranAllume();
    E.auto = setInterval(() => sauver(), PERIODE_SAUVEGARDE_MS);
    /* Reprise après fermeture de la page : cela compte comme une sortie */
    if (r.bloquee) afficherBlocage();
    else if (reprise && ep.sorties >= 0) { ep.sorties += 1; sauver(); majSorties(); if (ep.sorties >= ep.seuil) { bloquer(); return; } annoncerSortie(); }
  }
  function secondesRestantes() { return Math.max(0, Math.ceil((ep.finLocale - performance.now()) / 1000)); }

  /* ===== SECTION : Construction de la copie ===== */
  function afficherEpreuve() {
    const c = ep.contenu; const corps = []; let n = 0;
    const consigne = el("details", { class: "carte" }, el("summary", {}, "Consignes"), el("ul", {}, (c.consigne || []).map(t => el("li", {}, t))));
    let partie = null;
    c.questions.forEach(q => {
      n += 1;
      if (q.partie && q.partie !== partie) { partie = q.partie; corps.push(el("h2", {}, q.partie)); }
      if (q.contexte) corps.push(blocContexte(q.contexte));
      corps.push(blocQuestion(q, n));
    });
    const barre = el("div", { class: "barre", role: "timer" },
      el("span", {}, el("span", { class: "chrono", id: "chrono" }, "--:--"), " restant"),
      el("small", { id: "etat-sauv", role: "status" }, "Enregistré"),
      el("small", {}, "Validées : ", el("b", { id: "nb-validees" }, String(ep.validees.length)), " / " + c.questions.length),
      el("small", {}, "Sorties : ", el("b", { id: "sorties" }, String(ep.sorties)), " / ", el("span", { id: "seuil" }, String(ep.seuil))),
      el("small", { id: "etat-ecran" }, ""));
    const dlgRendre = el("dialog", { id: "dlg-rendre", "aria-labelledby": "dr-titre" }, el("h2", { id: "dr-titre" }, "Rendre ma copie ?"),
      el("p", { id: "dr-texte" }, ""), el("p", { class: "ligne" },
        el("button", { class: "btn marque", type: "button", onclick: () => { dlgRendre.close(); rendre("manuel"); } }, "Oui, je rends ma copie"),
        el("button", { class: "btn clair", type: "button", onclick: () => dlgRendre.close() }, "Non, je continue")));
    const dlgSortie = el("dialog", { id: "dlg-sortie", "aria-labelledby": "ds-titre" }, el("h2", { id: "ds-titre" }, "Tu as quitté la page"),
      el("p", { id: "ds-texte" }, ""), el("p", {}, el("button", { class: "btn marque", type: "button", onclick: () => dlgSortie.close() }, "Je reprends")));
    const dlgBloc = el("dialog", { id: "dlg-bloc", "aria-labelledby": "db-titre" }, el("h2", { id: "db-titre" }, "Tu as dépassé le nombre de sorties autorisées"),
      el("p", {}, "Ta copie est en pause. Tes réponses sont gardées."), el("p", { class: "gros" }, "Appelle ton professeur(e)."),
      el("p", { class: "doux", id: "bloc-etat", role: "status" }, "Ton professeur(e) a été prévu(e). Reste sur cette page."),
      el("p", {}, el("button", { class: "lien-discret", type: "button", onclick: () => { const f = document.getElementById("bloc-form"); f.hidden = !f.hidden; if (!f.hidden) document.getElementById("bloc-code").focus(); } }, "Réservé à l’enseignant(e)")),
      el("div", { id: "bloc-form", hidden: true }, el("label", { class: "etiq", for: "bloc-code" }, "Code"),
        el("input", { class: "champ", id: "bloc-code", type: "password", inputmode: "numeric", autocomplete: "off", maxlength: "12" }),
        el("p", { id: "bloc-erreur" }), el("p", {}, el("button", { class: "btn clair", type: "button", onclick: debloquerParCode }, "Débloquer"))));
    dlgBloc.addEventListener("cancel", ev => ev.preventDefault());   /* la fenêtre de blocage ne se ferme pas avec Échap */
    remplir(app, barre, titrePage(ep.titre, "Évaluation"), consigne, corps,
      el("p", { class: "centre" }, el("button", { class: "btn marque", type: "button", id: "btn-rendre", onclick: demanderRendre }, "Rendre ma copie")),
      el("p", { id: "zone-erreur" }), dlgRendre, dlgSortie, dlgBloc);
    window.scrollTo(0, 0);
  }
  /* Encadré de contexte (énoncé commun, tableau, source) */
  function blocContexte(x) {
    const e = el("div", { class: "contexte" }, el("h3", { class: "mt" }, x.titre), el("p", { class: "mt" }, x.texte));
    if (x.tableau) {
      e.append(el("div", { class: "defil" }, el("table", { class: "doc" },
        el("tr", {}, x.tableau.entetes.map(h => el("th", { scope: "col", class: "mt" }, h))),
        x.tableau.lignes.map(l => el("tr", {}, l.map((v, i) => i === 0 ? el("th", { scope: "row", class: "mt" }, v) : el("td", { class: "mt" }, v)))))));
    }
    if (x.source) e.append(el("p", { class: "doux mt" }, x.source));
    return e;
  }
  /* Une question : QCM (boutons radio) ou valeur à saisir */
  function blocQuestion(q, n) {
    const tete = el("p", { class: "mt" }, el("span", { class: "num" }, String(n)), q.enonce, el("span", { class: "pts" }, q.pts + (q.pts > 1 ? " points" : " point")));
    if (q.type === "qcm") {
      const options = q.choix.map((txt, i) => {
        const radio = el("input", { type: "radio", name: "q-" + q.id, value: String(i) });
        if (ep.reponses[q.id] === i) radio.checked = true;
        const lab = el("label", { class: "option" + (radio.checked ? " choisi" : "") }, radio, el("span", { class: "mt" }, txt));
        radio.addEventListener("change", () => {
          ep.reponses[q.id] = i;
          document.querySelectorAll('input[name="q-' + q.id + '"]').forEach(r => r.closest("label").classList.toggle("choisi", r.checked));
          planifierSauvegarde();
        });
        return lab;
      });
      return el("fieldset", { class: "question", style: null }, el("legend", { class: "doux" }, "Question " + n + " · une seule réponse"), tete, options,
        ligneValidation(q, () => Array.from(document.querySelectorAll('input[name="q-' + q.id + '"]'))));
    }
    const champ = el("input", { class: "champ", type: "text", id: "q-" + q.id, autocomplete: "off", autocapitalize: "off", spellcheck: "false", inputmode: "text", maxlength: "40", "aria-label": "Réponse à la question " + n });
    if (typeof ep.reponses[q.id] === "string") champ.value = ep.reponses[q.id];
    champ.addEventListener("input", () => { ep.reponses[q.id] = champ.value; planifierSauvegarde(); });
    return el("div", { class: "question" }, tete, el("label", { class: "etiq", for: "q-" + q.id }, "Ta réponse"), champ, ligneValidation(q, () => [champ]));
  }
  /* Bouton « Valider ma réponse » : un seul appui = validation définitive, envoyée tout de suite au serveur (aucune seconde confirmation) ;
     ensuite la question est figée. Le message d’erreur éventuel s’affiche à côté du bouton. */
  function ligneValidation(q, champs) {
    const zone = el("p", { class: "ligne valider" });
    const figer = () => { champs().forEach(c => { c.disabled = true; }); remplir(zone, el("span", { class: "etiquette valide" }, "✔ Réponse validée")); };
    ep.figer[q.id] = figer;
    if (ep.validees.indexOf(q.id) >= 0) { setTimeout(figer, 0); return zone; }
    const bouton = el("button", { class: "btn clair", type: "button", onclick: () => valider(q, bouton, msg) }, "Valider ma réponse");
    const msg = el("span", { class: "doux", role: "alert" });
    remplir(zone, bouton, msg);
    return zone;
  }
  async function valider(q, bouton, msg) {
    const v = ep.reponses[q.id];
    if (v === undefined || v === "") { msg.textContent = " Écris ou choisis d’abord une réponse."; return; }
    msg.textContent = ""; bouton.disabled = true;
    try {
      const r = await appel("eval_valider", { p_token: jeton, p_eval: ep.id, p_q: q.id, p_rep: ep.reponses });
      ep.validees = r.validees; const z = document.getElementById("nb-validees"); if (z) z.textContent = String(ep.validees.length);
      if (ep.figer[q.id]) ep.figer[q.id]();
    } catch (e) {
      if (e.code === "bloquee") afficherBlocage();
      else { msg.textContent = " " + (e.message || "Validation impossible pour le moment. Réessaie."); bouton.disabled = false; }
    }
  }

  /* ===== SECTION : Blocage après trop de sorties =====
     La copie est mise en pause (jamais rendue d’office) ; l’enseignant(e) est prévu(e) dans son suivi en direct et décide de débloquer.
     Le code de déblocage n’est ni dans cette page ni dans le dépôt : il est vérifié par le serveur. */
  function bloquer() { sauver(); afficherBlocage(); }
  function afficherBlocage() {
    if (!ep || ep.rendue) return; ep.bloquee = true;
    const d = document.getElementById("dlg-bloc"); if (d && typeof d.showModal === "function" && !d.open) d.showModal();
    clearInterval(E.poll); E.poll = setInterval(verifierBlocage, 4000);
  }
  async function verifierBlocage() {
    if (!ep || ep.rendue) { clearInterval(E.poll); return; }
    try { const r = await appel("eval_statut", { p_token: jeton, p_eval: ep.id }); if (r.rendue) { clearInterval(E.poll); voirCorrectionId(ep.id); } else if (!r.bloquee) fermerBlocage(r.seuil); }
    catch (e) { const z = document.getElementById("bloc-etat"); if (z) z.textContent = "Connexion en attente… Reste sur cette page."; }
  }
  function fermerBlocage(seuil) {
    clearInterval(E.poll); ep.bloquee = false; if (seuil) { ep.seuil = seuil; const z = document.getElementById("seuil"); if (z) z.textContent = String(seuil); }
    const d = document.getElementById("dlg-bloc"); if (d && d.open) d.close(); garderEcranAllume();
  }
  async function debloquerParCode() {
    const c = document.getElementById("bloc-code"), z = document.getElementById("bloc-erreur"); z.textContent = "";
    try {
      const r = await appel("eval_debloquer_eleve", { p_token: jeton, p_eval: ep.id, p_code: c.value });
      if (r.erreur) { z.textContent = "Code incorrect."; c.value = ""; return; }
      c.value = ""; fermerBlocage(r.seuil);
    } catch (e) { z.textContent = e.message || "Impossible pour le moment."; }
  }

  /* ===== SECTION : Enregistrement sur le serveur ===== */
  function planifierSauvegarde() { document.getElementById("etat-sauv").textContent = "Enregistrement…"; clearTimeout(E.delaiSauv); E.delaiSauv = setTimeout(sauver, DELAI_SAUVEGARDE_MS); }
  async function sauver() {
    if (!ep || ep.rendue) return;
    try {
      const r = await appel("eval_sauver", { p_token: jeton, p_eval: ep.id, p_rep: ep.reponses, p_sorties: ep.sorties, p_hors_s: Math.round(ep.horsMs / 1000) });
      if (r && r.bloquee && !ep.bloquee) afficherBlocage();
      const s = document.getElementById("etat-sauv"); if (s) s.textContent = "Enregistré à " + new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    } catch (e) { const s = document.getElementById("etat-sauv"); if (s) s.textContent = "Enregistrement en attente…"; }
  }

  /* ===== SECTION : Chrono (heure du serveur au départ, puis horloge locale) ===== */
  function tictac() {
    if (!ep || ep.rendue) return;
    const reste = secondesRestantes(); const c = document.getElementById("chrono"); if (!c) return;
    c.textContent = mmss(reste); c.closest(".barre").classList.toggle("tard", reste < 300); /* 5 dernières minutes */
    if (reste === 0) rendre("temps");
  }
  function demarrerChrono() { clearInterval(E.minuterie); tictac(); E.minuterie = setInterval(tictac, 1000); }

  /* ===== SECTION : Écran allumé (Wake Lock) ===== */
  function etatEcran(t) { const z = document.getElementById("etat-ecran"); if (z) z.textContent = "Écran allumé : " + t; }
  async function garderEcranAllume() {
    if (!("wakeLock" in navigator)) { etatEcran("non pris en charge"); return; }
    try { ep.verrouEcran = await navigator.wakeLock.request("screen"); etatEcran("oui"); ep.verrouEcran.addEventListener("release", () => { if (ep && !ep.rendue) etatEcran("non"); }); }
    catch (e) { etatEcran("non"); }
  }
  function libererEcran() { try { if (ep && ep.verrouEcran) ep.verrouEcran.release(); } catch (e) { /* déjà libéré */ } }

  /* ===== SECTION : Détection des sorties de page =====
     Limite connue : cela dissuade et laisse une trace ; cela n’empêche pas d’utiliser un autre appareil.
     Plusieurs signaux (visibilitychange, blur/focus, pagehide/pageshow) ; une absence n’est comptée qu’une fois, au retour. */
  function majSorties() { const s = document.getElementById("sorties"); if (s) s.textContent = String(ep.sorties); }
  function annoncerSortie() {
    const reste = ep.seuil - ep.sorties;
    document.getElementById("ds-texte").textContent = "Sortie n°" + ep.sorties + " sur " + ep.seuil + ". Il te reste " + reste + " sortie" + (reste > 1 ? "s" : "") + " avant que ta copie soit bloquée.";
    const d = document.getElementById("dlg-sortie"); if (typeof d.showModal === "function" && !d.open) d.showModal();
  }
  function quitter() { if (!ep || ep.rendue || ep.cache) return; ep.cache = Date.now(); sauver(); libererEcran(); }
  function revenir() {
    if (!ep || ep.rendue || !ep.cache) return;
    const duree = Date.now() - ep.cache; ep.cache = null;
    if (duree < DUREE_MINI_SORTIE_MS) { garderEcranAllume(); return; }
    ep.horsMs += duree; ep.sorties += 1; majSorties(); sauver();
    if (ep.sorties >= ep.seuil) { bloquer(); return; }
    annoncerSortie(); garderEcranAllume();
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) quitter(); else revenir(); });
  /* Un appui dans un champ de saisie peut faire perdre le focus à la fenêtre (fenêtre de suggestions du navigateur ou du clavier) : ce n’est pas une sortie.
     On retient l’instant de la dernière interaction avec un champ et on ignore une perte de focus qui la suit de près (4 s). Un vrai changement d’onglet ou d’appli
     reste détecté par visibilitychange. */
  const FENETRE_CHAMP_MS = 4000;          /* ms : perte de focus ignorée juste après un appui dans un champ */
  const champActif = t => t && t.matches && t.matches("input, textarea, select");
  ["focusin", "pointerdown", "keydown"].forEach(n => document.addEventListener(n, ev => { if (champActif(ev.target)) E.champ = Date.now(); }, true));
  window.addEventListener("blur", () => {
    clearTimeout(E.blur);
    E.blur = setTimeout(() => { if (!document.hasFocus() && !(E.champ && Date.now() - E.champ < FENETRE_CHAMP_MS && !document.hidden)) quitter(); }, 250);
  });
  window.addEventListener("focus", () => { clearTimeout(E.blur); if (document.hasFocus() && !document.hidden) revenir(); });
  window.addEventListener("pagehide", quitter);
  window.addEventListener("pageshow", revenir);

  /* ===== SECTION : Rendre la copie ===== */
  function demanderRendre() {
    const vides = ep.contenu.questions.filter(q => ep.reponses[q.id] === undefined || ep.reponses[q.id] === "").length;
    document.getElementById("dr-texte").textContent = vides ? "Il reste " + vides + " question" + (vides > 1 ? "s" : "") + " sans réponse. Une fois rendue, ta copie ne peut plus être modifiée." : "Une fois rendue, ta copie ne peut plus être modifiée.";
    document.getElementById("dlg-rendre").showModal();
  }
  async function rendre(motif) {
    if (!ep || ep.rendue || ep.enCours) return;
    ep.enCours = true;
    clearInterval(E.minuterie); clearInterval(E.auto); clearInterval(E.poll); clearTimeout(E.delaiSauv);
    try {
      const r = await appel("eval_rendre", { p_token: jeton, p_eval: ep.id, p_rep: ep.reponses, p_sorties: ep.sorties, p_hors_s: Math.round(ep.horsMs / 1000), p_motif: motif });
      ep.rendue = true; libererEcran(); ecranCorrection(r, ep.id);
    } catch (e) {
      ep.enCours = false;
      if (e.code === "session_invalide" || e.code === "session_expiree" || e.code === "deja_rendue") { ep.rendue = true; return voirCorrectionId(ep.id); }
      const z = document.getElementById("zone-erreur");
      if (z) remplir(z, message(e.message + " Tes réponses sont gardées sur cette page."), el("button", { class: "btn marque", type: "button", onclick: () => rendre(motif) }, "Réessayer de rendre ma copie"));
    }
  }

  /* ===== SECTION : Correction détaillée ===== */
  async function voirCorrection(ev) { return voirCorrectionId(ev.id); }
  async function voirCorrectionId(id) {
    try { const r = await appel("eval_correction", { p_token: jeton, p_eval: id }); ecranCorrection(r, id); } catch (e) { erreur(app, e); }
  }
  function ecranCorrection(r, idEval) {
    ep = null;
    const motifs = { temps: "Le temps était écoulé : ta copie a été rendue automatiquement.", sorties: "Tu as quitté la page trop de fois : ta copie a été rendue automatiquement." };
    const entete = el("div", { class: "carte accent centre" }, el("div", { class: "doux" }, "Ta note"), el("div", { class: "note-grande" }, String(r.note).replace(".", ",") + " / 20"),
      el("p", {}, r.points + " point" + (r.points > 1 ? "s" : "") + " sur " + r.total), motifs[r.motif] ? el("p", { class: "info" }, motifs[r.motif]) : null,
      r.hors_delai ? el("p", { class: "info" }, "Ta copie a été rendue après la fin du temps prévu : ton professeur(e) en sera informé(e).") : null);
    let partie = null;
    const cartes = r.detail.map((d, i) => {
      const bloc = [];
      if (d.partie && d.partie !== partie) { partie = d.partie; bloc.push(el("h2", {}, d.partie)); }
      const badge = d.juste ? el("span", { class: "badge ok" }, "✔ Juste") : el("span", { class: "badge ko" }, "✘ " + (d.repondu ? "Faux" : "Sans réponse"));
      const rep = d.repondu ? (d.donnee == null ? "(réponse non reconnue)" : d.donnee) : "—";
      bloc.push(el("div", { class: "carte corr" + (d.juste ? " juste" : "") },
        el("p", {}, el("span", { class: "badge" }, "Question " + (i + 1)), " ", badge, el("span", { class: "pts" }, d.obtenus + " / " + d.pts)),
        el("p", { class: "mt" }, el("b", {}, d.enonce)),
        el("p", { class: "mt" }, "Ta réponse : ", el("b", {}, rep)),
        d.juste ? null : el("p", { class: "mt" }, "Réponse attendue : ", el("b", {}, d.attendu)),
        d.expl ? el("div", { class: "expl mt" }, el("b", {}, "Explication. "), d.expl) : null));
      return bloc;
    });
    /* Lien vers le chapitre dans le manuel (3e ou 2de, selon l’identifiant de l’évaluation) : seulement ici, une fois la copie rendue (jamais pendant l’évaluation) */
    const nCh = (String(r.titre || "").match(/Chapitre (\d+)/) || [])[1];
    const est2de = String(idEval || "").indexOf("2de-") === 0, estCap = String(idEval || "").indexOf("cap-") === 0;
    /* Le manuel de CAP est une seule page sans adresse par chapitre : le lien ouvre l’accueil du manuel */
    const urlManuel = estCap ? "https://tom-rougeaud.github.io/cap/" : est2de ? "https://tom-rougeaud.github.io/mcv/2de/#/c" : "https://tom-rougeaud.github.io/3eme/#/c";
    const lienManuel = nCh ? el("p", { class: "ligne no-print" }, el("a", { class: "btn clair", href: urlManuel + (estCap ? "" : nCh), target: "_blank", rel: "noopener" }, "📘 Revoir ce chapitre dans le manuel de " + (estCap ? "CAP" : est2de ? "2de" : "3e"))) : null;
    remplir(app, titrePage(r.titre, "Ta correction"), entete, lienManuel, cartes,
      el("p", { class: "ligne no-print" }, el("button", { class: "btn clair", type: "button", onclick: () => window.print() }, "Imprimer / enregistrer en PDF"),
        el("button", { class: "btn marque", type: "button", onclick: () => { vue = null; ecranListe(); } }, "Retour à mes évaluations"),
        el("button", { class: "btn clair", type: "button", onclick: () => deconnecter("Tu es déconnecté(e).", true) }, "Me déconnecter (oublier mon code)")));
    window.scrollTo(0, 0);
  }

  /* ===== SECTION : Démarrage ===== */
  if (jeton) ouvrirCible(); else { const codeRetenu = lire(CLE_CODE); if (codeRetenu) connexionAuto(codeRetenu); else ecranConnexion(); }
})();
