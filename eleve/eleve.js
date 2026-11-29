/* ============================================================
   Projet : Évaluations (espace élève)  ·  Version : 2.2.0  ·  Date : 29/11/2026
   Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
   Réalisé avec l’aide de l’IA : Claude Sonnet 5.5 (Anthropic)
   Déroulé : code personnel → liste → information (RGPD) → épreuve → correction détaillée.
   La correction est faite sur le serveur : la page ne contient jamais les réponses.
   ============================================================ */
"use strict";
(function () {
  const { el, remplir, lire, ecrire, retirer, appel } = window.Commun;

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
  const E = { minuterie: null, auto: null, blur: null };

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
    appliquerTaille(100);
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
    appliquerTaille(vue.eleve.taille_texte);
    const cartes = vue.evaluations.map(ev => {
      let action;
      if (ev.etat === "rendue") action = el("button", { class: "btn clair", type: "button", onclick: () => voirCorrection(ev) }, "Voir ma correction");
      else if (ev.etat === "en_cours") action = el("button", { class: "btn marque", type: "button", onclick: () => demarrer(ev, true) }, "Reprendre");
      else if (ev.ouverte) action = el("button", { class: "btn marque", type: "button", onclick: () => ecranInfo(ev) }, "Commencer");
      else action = el("span", { class: "etiquette doux" }, "Pas encore ouverte");
      return el("div", { class: "carte accent" }, el("h2", {}, ev.titre), el("p", { class: "doux" }, "Durée : " + ev.duree_min + " minutes · Niveau " + ev.niveau.toUpperCase()), el("p", {}, action));
    });
    remplir(app, titrePage("Bonjour", vue.eleve.prenom + " " + vue.eleve.nom), msg ? message(msg, "info") : null, el("p", { class: "doux" }, "Classe : " + vue.eleve.classe),
      cartes.length ? cartes : el("p", { class: "info" }, "Aucune évaluation n’est prévue pour ta classe pour le moment."),
      el("p", { class: "ligne" }, el("button", { class: "btn clair", type: "button", onclick: () => window.Commun.ouvrirInstallation() }, "Installer l’appli"),
        el("button", { class: "btn clair", type: "button", onclick: () => deconnecter("Tu es déconnecté(e).", true) }, "Me déconnecter (oublier mon code)")));
    window.Commun.proposerInstallation(() => !ep);
  }

  /* ===== SECTION : Information avant de commencer (ce qui est envoyé ou non) ===== */
  function ecranInfo(ev) {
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
          "Tu ne peux faire cette évaluation qu’une seule fois.", "Reste sur la page. Chaque sortie est comptée ; fermer la page puis revenir compte aussi comme une sortie. Trop de sorties rendent ta copie.",
          "Ton écran reste allumé si ton appareil le permet.", "Dès que tu rends ta copie, tu vois ta note et la correction détaillée de chaque question."),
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
      finLocale: performance.now() + r.restant_s * 1000, cache: null, rendue: false, enCours: false, verrouEcran: null };
    afficherEpreuve();
    demarrerChrono();
    garderEcranAllume();
    E.auto = setInterval(() => sauver(), PERIODE_SAUVEGARDE_MS);
    /* Reprise après fermeture de la page : cela compte comme une sortie */
    if (reprise && ep.sorties >= 0) { ep.sorties += 1; sauver(); majSorties(); if (ep.sorties >= ep.seuil) { rendre("sorties"); return; } annoncerSortie(); }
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
      el("small", {}, "Sorties : ", el("b", { id: "sorties" }, String(ep.sorties)), " / " + ep.seuil),
      el("small", { id: "etat-ecran" }, ""));
    const dlgRendre = el("dialog", { id: "dlg-rendre", "aria-labelledby": "dr-titre" }, el("h2", { id: "dr-titre" }, "Rendre ma copie ?"),
      el("p", { id: "dr-texte" }, ""), el("p", { class: "ligne" },
        el("button", { class: "btn marque", type: "button", onclick: () => { dlgRendre.close(); rendre("manuel"); } }, "Oui, je rends ma copie"),
        el("button", { class: "btn clair", type: "button", onclick: () => dlgRendre.close() }, "Non, je continue")));
    const dlgSortie = el("dialog", { id: "dlg-sortie", "aria-labelledby": "ds-titre" }, el("h2", { id: "ds-titre" }, "Tu as quitté la page"),
      el("p", { id: "ds-texte" }, ""), el("p", {}, el("button", { class: "btn marque", type: "button", onclick: () => dlgSortie.close() }, "Je reprends")));
    remplir(app, barre, titrePage(ep.titre, "Évaluation"), consigne, corps,
      el("p", { class: "centre" }, el("button", { class: "btn marque", type: "button", id: "btn-rendre", onclick: demanderRendre }, "Rendre ma copie")),
      el("p", { id: "zone-erreur" }), dlgRendre, dlgSortie);
  }
  /* Encadré de contexte (énoncé commun, tableau, source) */
  function blocContexte(x) {
    const e = el("div", { class: "contexte" }, el("h3", {}, x.titre), el("p", {}, x.texte));
    if (x.tableau) {
      e.append(el("div", { class: "defil" }, el("table", { class: "doc" },
        el("tr", {}, x.tableau.entetes.map(h => el("th", { scope: "col" }, h))),
        x.tableau.lignes.map(l => el("tr", {}, l.map((v, i) => i === 0 ? el("th", { scope: "row" }, v) : el("td", {}, v)))))));
    }
    if (x.source) e.append(el("p", { class: "doux" }, x.source));
    return e;
  }
  /* Une question : QCM (boutons radio) ou valeur à saisir */
  function blocQuestion(q, n) {
    const tete = el("p", {}, el("span", { class: "num" }, String(n)), q.enonce, el("span", { class: "pts" }, q.pts + (q.pts > 1 ? " points" : " point")));
    if (q.type === "qcm") {
      const options = q.choix.map((txt, i) => {
        const radio = el("input", { type: "radio", name: "q-" + q.id, value: String(i) });
        if (ep.reponses[q.id] === i) radio.checked = true;
        const lab = el("label", { class: "option" + (radio.checked ? " choisi" : "") }, radio, el("span", {}, txt));
        radio.addEventListener("change", () => {
          ep.reponses[q.id] = i;
          document.querySelectorAll('input[name="q-' + q.id + '"]').forEach(r => r.closest("label").classList.toggle("choisi", r.checked));
          planifierSauvegarde();
        });
        return lab;
      });
      return el("fieldset", { class: "question", style: null }, el("legend", { class: "doux" }, "Question " + n + " · une seule réponse"), tete, options);
    }
    const champ = el("input", { class: "champ", type: "text", id: "q-" + q.id, autocomplete: "off", autocapitalize: "off", spellcheck: "false", inputmode: "text", maxlength: "40", "aria-label": "Réponse à la question " + n });
    if (typeof ep.reponses[q.id] === "string") champ.value = ep.reponses[q.id];
    champ.addEventListener("input", () => { ep.reponses[q.id] = champ.value; planifierSauvegarde(); });
    return el("div", { class: "question" }, tete, el("label", { class: "etiq", for: "q-" + q.id }, "Ta réponse"), champ);
  }

  /* ===== SECTION : Enregistrement sur le serveur ===== */
  function planifierSauvegarde() { document.getElementById("etat-sauv").textContent = "Enregistrement…"; clearTimeout(E.delaiSauv); E.delaiSauv = setTimeout(sauver, DELAI_SAUVEGARDE_MS); }
  async function sauver() {
    if (!ep || ep.rendue) return;
    try {
      await appel("eval_sauver", { p_token: jeton, p_eval: ep.id, p_rep: ep.reponses, p_sorties: ep.sorties, p_hors_s: Math.round(ep.horsMs / 1000) });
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
    document.getElementById("ds-texte").textContent = "Sortie n°" + ep.sorties + " sur " + ep.seuil + ". Il te reste " + reste + " sortie" + (reste > 1 ? "s" : "") + " avant que ta copie soit rendue.";
    const d = document.getElementById("dlg-sortie"); if (typeof d.showModal === "function" && !d.open) d.showModal();
  }
  function quitter() { if (!ep || ep.rendue || ep.cache) return; ep.cache = Date.now(); sauver(); libererEcran(); }
  function revenir() {
    if (!ep || ep.rendue || !ep.cache) return;
    const duree = Date.now() - ep.cache; ep.cache = null;
    if (duree < DUREE_MINI_SORTIE_MS) { garderEcranAllume(); return; }
    ep.horsMs += duree; ep.sorties += 1; majSorties(); sauver();
    if (ep.sorties >= ep.seuil) { rendre("sorties"); return; }
    annoncerSortie(); garderEcranAllume();
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) quitter(); else revenir(); });
  window.addEventListener("blur", () => { clearTimeout(E.blur); E.blur = setTimeout(() => { if (!document.hasFocus()) quitter(); }, 250); });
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
    clearInterval(E.minuterie); clearInterval(E.auto); clearTimeout(E.delaiSauv);
    try {
      const r = await appel("eval_rendre", { p_token: jeton, p_eval: ep.id, p_rep: ep.reponses, p_sorties: ep.sorties, p_hors_s: Math.round(ep.horsMs / 1000), p_motif: motif });
      ep.rendue = true; libererEcran(); ecranCorrection(r);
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
    try { const r = await appel("eval_correction", { p_token: jeton, p_eval: id }); ecranCorrection(r); } catch (e) { erreur(app, e); }
  }
  function ecranCorrection(r) {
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
        el("p", {}, el("b", {}, d.enonce)),
        el("p", {}, "Ta réponse : ", el("b", {}, rep)),
        d.juste ? null : el("p", {}, "Réponse attendue : ", el("b", {}, d.attendu)),
        d.expl ? el("div", { class: "expl" }, el("b", {}, "Explication. "), d.expl) : null));
      return bloc;
    });
    remplir(app, titrePage(r.titre, "Ta correction"), entete, cartes,
      el("p", { class: "ligne no-print" }, el("button", { class: "btn clair", type: "button", onclick: () => window.print() }, "Imprimer / enregistrer en PDF"),
        el("button", { class: "btn marque", type: "button", onclick: () => { vue = null; ecranListe(); } }, "Retour à mes évaluations"),
        el("button", { class: "btn clair", type: "button", onclick: () => deconnecter("Tu es déconnecté(e).", true) }, "Me déconnecter (oublier mon code)")));
    window.scrollTo(0, 0);
  }

  /* ===== SECTION : Démarrage ===== */
  if (jeton) ouvrirCible(); else { const codeRetenu = lire(CLE_CODE); if (codeRetenu) connexionAuto(codeRetenu); else ecranConnexion(); }
})();
