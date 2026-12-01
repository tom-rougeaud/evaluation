/* ============================================================
   Projet : Évaluations · outils communs  ·  Version : 2.0.0  ·  Date : 29/11/2026
   Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
   Réalisé avec l’aide de l’IA : Claude Sonnet 5.5 (Anthropic)
   Partagé par l’accueil, l’espace élève et l’espace enseignant(e).
   ============================================================ */
"use strict";
(function () {
  /* ===== SECTION : Constantes ===== */
  const PREFIXE = "evaluation-v2:";                  /* préfixe de toutes les clés de stockage (appli + version) */
  const RACINE = new URL(".", document.currentScript.src).href; /* dossier de l’appli (compatible sous-dossier GitHub Pages) */
  const DELAI_AFFICHAGE_MS = 8000;                   /* 8 s d’usage avant de proposer l’installation */
  const DELAI_PLUS_TARD_MS = 3 * 24 * 3600 * 1000;   /* « Plus tard » : la fenêtre revient après 3 jours */

  /* ===== SECTION : Construction d’éléments (jamais d’innerHTML) ===== */
  /* el("p", {class:"doux"}, "texte", autreElement) */
  function el(balise, attrs, ...enfants) {
    const e = document.createElement(balise);
    Object.keys(attrs || {}).forEach(k => {
      if (k === "class") e.className = attrs[k];
      else if (k.indexOf("on") === 0) e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== false && attrs[k] != null) e.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
    });
    antiAutoremplissage(e);
    enfants.flat(Infinity).forEach(c => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return e;
  }
  /* Champs de saisie : aucune autocomplétion (nom, carte bancaire, identifiant…). Le navigateur ouvre sinon une fenêtre qui fait perdre le focus à la page
     et pourrait être prise pour une sortie. Seuls les champs de connexion (identifiant / mot de passe) gardent le comportement normal du gestionnaire de mots de passe. */
  function antiAutoremplissage(e) {
    const t = (e.tagName || "").toLowerCase(); if (t !== "input" && t !== "textarea" && t !== "select") return;
    const ac = e.getAttribute("autocomplete") || "";
    if (/username|current-password|new-password/.test(ac)) return;
    e.setAttribute("autocomplete", "off");
    if (!e.getAttribute("name")) e.setAttribute("name", "champ-" + Math.random().toString(36).slice(2, 8));  /* nom neutre : aucun indice « prénom », « email »… */
    ["data-lpignore", "data-1p-ignore", "data-bwignore"].forEach(k => e.setAttribute(k, "true")); e.setAttribute("data-form-type", "other");
  }
  /* Vide un conteneur puis y place les enfants */
  function remplir(conteneur, ...enfants) { conteneur.textContent = ""; enfants.flat(Infinity).forEach(c => { if (c != null && c !== false) conteneur.append(c.nodeType ? c : document.createTextNode(String(c))); }); if (window.MathTex) window.MathTex.rendre(conteneur); /* formules LaTeX (KaTeX) dans les éléments « mt » */ }

  /* ===== SECTION : Stockage protégé (try/catch + repli en mémoire) ===== */
  const memoire = { local: {}, session: {} };
  function lire(cle, session) {
    const zone = session ? "session" : "local";
    try { const v = (session ? sessionStorage : localStorage).getItem(PREFIXE + cle); return v == null ? null : JSON.parse(v); }
    catch (e) { return memoire[zone][cle] === undefined ? null : memoire[zone][cle]; }
  }
  function ecrire(cle, valeur, session) {
    const zone = session ? "session" : "local";
    memoire[zone][cle] = valeur;
    try { (session ? sessionStorage : localStorage).setItem(PREFIXE + cle, JSON.stringify(valeur)); } catch (e) { /* stockage indisponible : mémoire seule */ }
  }
  function retirer(cle, session) {
    const zone = session ? "session" : "local";
    delete memoire[zone][cle];
    try { (session ? sessionStorage : localStorage).removeItem(PREFIXE + cle); } catch (e) { /* rien à retirer */ }
  }

  /* ===== SECTION : Accès à la base (fonctions « eval_* » de Supabase, via https) ===== */
  /* La configuration (adresse du projet + clé publique) est dans config.js, remplie par Tom ; jamais dans le code. */
  const MESSAGES = {
    config: "L’espace en ligne n’est pas encore relié. Prévenez votre professeur(e).",
    reseau: "Pas de connexion à internet. Vérifie ta connexion puis recommence.",
    code_inconnu: "Ce code n’existe pas. Vérifie-le (sans espace) ou demande-en un nouveau.",
    identifiants: "Identifiant ou mot de passe incorrect.",
    trop_d_essais: "Trop d’essais. Attends 15 minutes puis recommence.",
    session_invalide: "Ta session n’est plus valable. Reconnecte-toi.",
    session_expiree: "Ta session a expiré. Reconnecte-toi.",
    fermee: "Cette évaluation n’est pas ouverte pour le moment.",
    deja_rendue: "Cette copie est déjà rendue.",
    bloquee: "Ta copie est en pause : appelle ton professeur(e).",
    reponse_vide: "Écris ou choisis d’abord une réponse.",
    introuvable: "Élément introuvable.",
    changer_mdp: "Il faut d’abord changer le mot de passe.",
    mdp_faible: "Mot de passe trop faible : 8 caractères au moins, avec une minuscule, une majuscule et un caractère spécial.",
    ancien_incorrect: "L’ancien mot de passe est incorrect.",
    contenu_invalide: "Le fichier d’évaluation n’est pas valide.",
    liste_invalide: "La liste n’est pas valide (80 élèves au plus)."
  };
  function config() {
    const c = window.EVAL_CONFIG || {};
    return (c.url && c.cle) ? { url: String(c.url).replace(/\/+$/, ""), cle: c.cle } : null;
  }
  /* Appelle une fonction eval_* ; renvoie le résultat JSON ou lève une Error dont .code est le motif */
  async function appel(nom, args) {
    const c = config();
    if (!c) { const e = new Error(MESSAGES.config); e.code = "config"; throw e; }
    let rep;
    try {
      rep = await fetch(c.url + "/rest/v1/rpc/" + nom, {
        method: "POST",
        headers: { "apikey": c.cle, "Authorization": "Bearer " + c.cle, "Content-Type": "application/json" },
        body: JSON.stringify(args || {}),
        cache: "no-store"
      });
    } catch (x) { const e = new Error(MESSAGES.reseau); e.code = "reseau"; throw e; }
    let corps = null;
    try { corps = await rep.json(); } catch (x) { /* corps vide */ }
    if (!rep.ok) {
      const code = corps && corps.message ? String(corps.message) : "erreur";
      const e = new Error(MESSAGES[code] || "Un problème est survenu, recommence."); e.code = code; throw e;
    }
    return corps;
  }

  /* ===== SECTION : Installation (PWA) ===== */
  let invite = null;
  let dlg = null;
  const estIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const dejaInstallee = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

  /* Schéma du bouton « Partager » (SVG construit sans innerHTML) */
  function schemaIOS() {
    const ns = "http://www.w3.org/2000/svg";
    const f = (nom, attrs) => { const n = document.createElementNS(ns, nom); Object.keys(attrs).forEach(k => n.setAttribute(k, attrs[k])); return n; };
    const svg = f("svg", { viewBox: "0 0 240 70", class: "schema", role: "img", "aria-label": "Schéma : le bouton Partager est un carré avec une flèche vers le haut." });
    svg.append(f("rect", { x: 20, y: 22, width: 36, height: 38, rx: 6, fill: "none", stroke: "#1D2240", "stroke-width": 3 }));
    svg.append(f("path", { d: "M38 40 V6 M26 18 L38 6 L50 18", fill: "none", stroke: "#1D2240", "stroke-width": 3, "stroke-linecap": "round" }));
    const t = f("text", { x: 72, y: 44, "font-size": 15, fill: "#1D2240" }); t.textContent = "Partager → Sur l’écran d’accueil"; svg.append(t);
    return svg;
  }
  /* Crée la fenêtre d’installation (une seule fois) */
  function creerFenetre() {
    if (dlg) return;
    const zoneIOS = el("div", { hidden: true }, el("p", {}, el("b", {}, "Sur iPhone ou iPad :")), el("p", {}, "1. Appuie sur « Partager ». 2. Choisis « Sur l’écran d’accueil ». 3. Appuie sur « Ajouter »."), schemaIOS());
    const zoneMenu = el("div", { hidden: true }, el("p", {}, "Ton navigateur ne propose pas l’installation en un appui. Ouvre son menu, puis choisis « Installer l’appli » ou « Ajouter à l’écran d’accueil »."));
    const bInst = el("button", { class: "btn marque", type: "button" }, "Installer l’appli");
    const bPlus = el("button", { class: "btn clair", type: "button" }, "Plus tard");
    const bJamais = el("button", { class: "btn clair", type: "button" }, "Ne plus proposer");
    dlg = el("dialog", { "aria-labelledby": "dlg-i-titre", id: "dlg-installer" },
      el("h2", { id: "dlg-i-titre" }, "Installer l’appli ?"),
      el("p", {}, "Tu retrouveras les évaluations sur ton écran d’accueil. Rien n’est envoyé à un tiers."),
      zoneIOS, zoneMenu, el("p", { class: "ligne" }, bInst, bPlus, bJamais));
    dlg._z = { zoneIOS, zoneMenu, bInst };
    document.body.append(dlg);
    bInst.addEventListener("click", async () => {
      if (!invite) { dlg.close(); return; }
      invite.prompt();
      try { await invite.userChoice; } catch (e) { /* choix annulé */ }
      invite = null; dlg.close();
    });
    bPlus.addEventListener("click", () => { ecrire("installation", { etat: "plusTard", quand: Date.now() }); dlg.close(); });
    bJamais.addEventListener("click", () => { ecrire("installation", { etat: "jamais", quand: Date.now() }); dlg.close(); });
  }
  /* Ouvre la fenêtre (bouton « Installer l’appli » ou proposition automatique) */
  function ouvrirInstallation() {
    if (dejaInstallee()) return;
    creerFenetre();
    const ios = estIOS && !invite, menu = !ios && !invite;
    dlg._z.zoneIOS.hidden = !ios; dlg._z.zoneMenu.hidden = !menu; dlg._z.bInst.hidden = ios || menu;
    if (typeof dlg.showModal === "function" && !dlg.open) dlg.showModal();
  }
  /* Propose l’installation une seule fois ; peutAfficher() empêche toute fenêtre pendant une évaluation */
  function proposerInstallation(peutAfficher) {
    if (dejaInstallee()) return;
    const c = lire("installation");
    if (c && c.etat === "jamais") return;
    if (c && c.etat === "plusTard" && Date.now() - c.quand < DELAI_PLUS_TARD_MS) return;
    setTimeout(() => { if ((!peutAfficher || peutAfficher()) && (invite || estIOS)) ouvrirInstallation(); }, DELAI_AFFICHAGE_MS);
  }
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); invite = e; });
  window.addEventListener("appinstalled", () => { invite = null; if (dlg && dlg.open) dlg.close(); });

  /* ===== SECTION : Démarrage commun (hors ligne, erreur globale) ===== */
  if ("serviceWorker" in navigator) { navigator.serviceWorker.register(RACINE + "sw.js").catch(() => { /* hors ligne indisponible */ }); }
  window.addEventListener("error", () => {
    if (document.getElementById("msg-erreur")) return;
    const m = el("p", { id: "msg-erreur", class: "alerte", role: "alert" }, "Un problème est survenu, recommence.");
    const main = document.querySelector("main"); if (main) main.prepend(m);
  });

  window.Commun = { el, remplir, lire, ecrire, retirer, appel, config, MESSAGES, ouvrirInstallation, proposerInstallation, dejaInstallee, PREFIXE };
})();
