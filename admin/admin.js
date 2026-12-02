/* ============================================================
   Projet : Évaluations (espace enseignant(e))  ·  Version : 2.3.0  ·  Date : 29/11/2026
   Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
   Réalisé avec l’aide de l’IA : Claude Sonnet 5.5 (Anthropic)
   Connexion par identifiant ; classes et élèves ; différenciation ; durées ; résultats ; copies détaillées ; purge.
   ============================================================ */
"use strict";
(function () {
  const { el, remplir, lire, ecrire, retirer, appel } = window.Commun;
  const app = document.getElementById("app");
  const CLE = "admin";                      /* jeton enseignant(e) (stockage d’onglet) */
  let jeton = lire(CLE, true);
  let etat = null;                          /* { classes, evaluations, affectations } */
  let onglet = "suivi";                 /* onglet affiché */
  let sel = { eval: null, classe: null };   /* sélection pour les résultats */
  let dernierCodes = null;                  /* codes générés (affichés une seule fois) */
  let minuteSuivi = null;                   /* minuterie d’actualisation du suivi en direct */
  const TITRE_PAGE = document.title;
  let dejaSignales = new Set();             /* élèves bloqués déjà signalés (son, notification) */
  let codeAffiche = false;                  /* le code de déblocage n’est montré que sur demande (écran projeté) */
  let minuteCode = null;                    /* masquage automatique du code */
  let alertesActives = false;               /* alerte sonore / notification activée par l’enseignant(e) */
  let flash = null;                         /* message à afficher après le rechargement de l’écran */

  /* ===== SECTION : Outils ===== */
  function message(t, c) { return el("p", { class: c || "alerte", role: "alert" }, t); }
  function titrePage(sur, titre) { return el("div", { class: "titre-page" }, el("div", { class: "sur" }, sur), el("h1", {}, titre)); }
  /* Appel avec jeton ; en cas de session perdue, retour à la connexion */
  async function api(nom, args) {
    try { return await appel(nom, Object.assign({ p_token: jeton }, args || {})); }
    catch (e) {
      if (e.code === "session_invalide" || e.code === "session_expiree") { jeton = null; retirer(CLE, true); connexion("Session terminée. Reconnecte-toi."); }
      if (e.code === "changer_mdp") { changerMdp(true); }
      throw e;
    }
  }
  /* Affiche l’erreur dans une zone (sans bloquer) */
  function signaler(zone, e) { if (e && e.code !== "session_invalide" && e.code !== "session_expiree") zone.prepend(message(e.message || "Un problème est survenu.")); }
  /* Télécharge un texte comme fichier (créé sur l’appareil, rien n’est envoyé) */
  function telecharger(nom, texte, type) {
    const a = el("a", { href: URL.createObjectURL(new Blob([texte], { type: type + ";charset=utf-8" })), download: nom });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  /* Cellule CSV protégée contre l’injection de formule */
  function cellule(v) { let s = v == null ? "" : String(v); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }
  const dateLocale = iso => iso ? new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "—";
  function versChampDate(iso) { if (!iso) return ""; const d = new Date(iso); const p = n => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes()); }
  const ETATS = { a_faire: "Pas commencée", en_cours: "En cours", rendue: "Rendue", bloquee: "⚠ Bloqué(e)" };
  const MOTIFS = { manuel: "Rendue par l’élève", temps: "Temps écoulé", sorties: "Trop de sorties" };

  /* ===== SECTION : Connexion ===== */
  function connexion(msg) {
    const id = el("input", { class: "champ", id: "ident", type: "text", autocomplete: "username", autocapitalize: "off", spellcheck: "false", maxlength: "40" });
    const mdp = el("input", { class: "champ", id: "mdp", type: "password", autocomplete: "current-password", maxlength: "100" });
    const zone = el("div", {}); const bouton = el("button", { class: "btn marque", type: "submit" }, "Me connecter");
    const form = el("form", {}, el("label", { class: "etiq", for: "ident" }, "Identifiant"), id, el("label", { class: "etiq", for: "mdp" }, "Mot de passe"), mdp, el("p", {}, bouton));
    form.addEventListener("submit", async ev => {
      ev.preventDefault(); bouton.disabled = true; zone.textContent = "";
      try {
        const r = await appel("eval_admin_connexion", { p_id: id.value, p_mdp: mdp.value });
        if (r.erreur) { zone.append(message(window.Commun.MESSAGES[r.erreur])); bouton.disabled = false; return; }
        jeton = r.token; ecrire(CLE, jeton, true);
        if (r.doit_changer) changerMdp(true); else principal();
      } catch (e) { signaler(zone, e); bouton.disabled = false; }
    });
    remplir(app, titrePage("Évaluations", "Espace enseignant(e)"), msg ? message(msg, "info") : null, el("div", { class: "carte accent" }, form, zone),
      el("p", { class: "doux" }, "Après 5 essais ratés, la connexion est bloquée 15 minutes."));
  }

  /* ===== SECTION : Changement de mot de passe ===== */
  function changerMdp(obligatoire) {
    const a = el("input", { class: "champ", id: "ancien", type: "password", autocomplete: "current-password", maxlength: "100" });
    const n = el("input", { class: "champ", id: "nouveau", type: "password", autocomplete: "new-password", maxlength: "100" });
    const zone = el("div", {}); const b = el("button", { class: "btn marque", type: "submit" }, "Changer le mot de passe");
    const form = el("form", {}, el("label", { class: "etiq", for: "ancien" }, "Mot de passe actuel"), a, el("label", { class: "etiq", for: "nouveau" }, "Nouveau mot de passe"), n,
      el("p", { class: "doux" }, "8 caractères au moins, avec une minuscule, une majuscule et un caractère spécial (par exemple # ou !)."), el("p", {}, b));
    form.addEventListener("submit", async ev => {
      ev.preventDefault(); zone.textContent = "";
      try {
        const r = await api("eval_admin_changer_mdp", { p_ancien: a.value, p_nouveau: n.value });
        if (r.erreur) { zone.append(message(window.Commun.MESSAGES[r.erreur])); return; }
        jeton = null; retirer(CLE, true); connexion("Mot de passe changé. Reconnecte-toi avec le nouveau.");
      } catch (e) { signaler(zone, e); }
    });
    remplir(app, titrePage("Sécurité", obligatoire ? "Choisis ton mot de passe" : "Changer mon mot de passe"),
      obligatoire ? message("Le mot de passe provisoire doit être remplacé avant d’aller plus loin.", "info") : null, el("div", { class: "carte accent" }, form, zone),
      obligatoire ? null : el("p", {}, el("button", { class: "btn clair", type: "button", onclick: principal }, "Retour")));
  }

  /* ===== SECTION : Écran principal (onglets) ===== */
  async function principal() {
    clearInterval(minuteSuivi); clearTimeout(minuteCode); codeAffiche = false; document.title = TITRE_PAGE;
    try { etat = await api("eval_admin_etat"); } catch (e) { return; }
    if (!sel.eval && etat.evaluations.length) sel.eval = etat.evaluations[0].id;
    if (!sel.classe && etat.classes.length) sel.classe = etat.classes[0].id;
    const tabs = [["suivi", "Suivi en direct"], ["resultats", "Résultats"], ["classes", "Classes et élèves"], ["evaluations", "Évaluations"], ["compte", "Compte et données"]];
    const nav = el("nav", { class: "onglets no-print", "aria-label": "Sections" }, tabs.map(t => {
      /* onglet « Évaluations » : pastille verte avec le nombre d’évaluations ouvertes, visible depuis tous les onglets */
      const n = t[0] === "evaluations" ? etat.evaluations.filter(ev => nbOuvertes(ev.id) > 0).length : 0;
      return el("button", { class: "btn clair" + (n ? " a-ouvert" : ""), type: "button", "aria-pressed": String(onglet === t[0]), onclick: () => { onglet = t[0]; principal(); } }, t[1], n ? el("span", { class: "pastille-ouv" }, n + " ouverte" + (n > 1 ? "s" : "")) : null);
    }));
    const zone = el("div", {});
    remplir(app, titrePage("Évaluations", "Espace enseignant(e)"), nav, flash ? message(flash, "bien") : null, zone); flash = null;
    if (onglet === "suivi") await vueSuivi(zone);
    else if (onglet === "resultats") await vueResultats(zone);
    else if (onglet === "classes") vueClasses(zone);
    else if (onglet === "evaluations") vueEvaluations(zone);
    else vueCompte(zone);
  }
  /* Menu déroulant générique */
  function liste(id, options, valeur, quand) {
    const s = el("select", { class: "champ", id }, options.map(o => el("option", { value: o[0] }, o[1])));
    s.value = valeur || ""; s.addEventListener("change", () => quand(s.value)); return s;
  }


  /* ===== SECTION : Suivi en direct =====
     Actualisé toutes les 4 s : questions validées (irrévocables), temps restant, progression, sorties, élèves bloqués. */
  const PAS_SUIVI_MS = 4000;
  const ORDRE = { bloquee: 0, en_cours: 1, a_faire: 2, rendue: 3 };
  const mmss = s => s == null ? "—" : String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
  /* Bip court (Web Audio) : seulement après activation par l’enseignant(e) */
  function bip() { try { const C = window.AudioContext || window.webkitAudioContext; const a = new C(); const o = a.createOscillator(); const g = a.createGain(); o.connect(g); g.connect(a.destination); g.gain.value = 0.15; o.frequency.value = 660; o.start(); setTimeout(() => { o.stop(); a.close(); }, 350); } catch (e) { /* son indisponible */ } }
  /* Barre de progression en tronçons : un tronçon par question, dans l’ordre du sujet (pas dans l’ordre où l’élève répond).
     j = juste (vert) · f = faux (rouge rayé) · b = répondue mais pas encore validée (bleu clair) · v = pas encore répondue (gris). */
  const TRONC_TXT = { j: "juste", f: "faux", b: "répondue, pas encore validée", v: "pas encore répondue" };
  function barreTroncons(tr, nom) {
    const liste = tr || [];
    return el("span", { class: "troncs", role: "img", "aria-label": "Réponses de " + nom + " : " + liste.map((c, i) => "question " + (i + 1) + " " + TRONC_TXT[c]).join(", ") },
      liste.map((c, i) => el("span", { class: "tr-" + c, title: "Question " + (i + 1) + " : " + TRONC_TXT[c] })));
  }
  async function vueSuivi(zone) {
    const encart = el("div", {}); const corps = el("div", {});
    zone.append(el("p", { class: "doux" }, "Cet écran se met à jour tout seul toutes les 4 secondes. Une réponse validée par un(e) élève est définitive, corrigée par le serveur et colorée tout de suite. « Voir la copie » ouvre la copie en direct."), encart, corps);
    const actualiser = async () => {
      let r; try { r = await api("eval_admin_suivi"); } catch (e) { return; }
      const lignes = r.lignes.slice().sort((a, b) => ORDRE[a.etat] - ORDRE[b.etat] || (a.classe + a.nom).localeCompare(b.classe + b.nom, "fr"));
      const bloques = lignes.filter(l => l.etat === "bloquee");
      document.title = bloques.length ? "(" + bloques.length + ") Élève bloqué(e) · " + TITRE_PAGE : TITRE_PAGE;
      bloques.forEach(l => { const k = l.eleve_id + l.eval_id; if (!dejaSignales.has(k)) { dejaSignales.add(k); if (alertesActives) { bip(); try { if (window.Notification && Notification.permission === "granted") new Notification("Élève bloqué(e) : " + l.prenom + " " + l.nom); } catch (e) { /* notification refusée */ } } } });
      encart.textContent = "";
      encart.append(
        bloques.length ? el("div", { class: "alerte-bloc", role: "alert" }, "⚠ " + bloques.length + " élève(s) bloqué(e)s (trop de sorties) : " + bloques.map(l => l.prenom + " " + l.nom).join(", ") + ". Va le/la voir, puis décide de débloquer.") : null,
        el("div", { class: "carte" }, el("h3", {}, "Débloquer un(e) élève bloqué(e)"),
          el("p", {}, "Utilise le bouton « Débloquer » de sa ligne, ou saisis le code de déblocage sur le téléphone de l’élève (touche « Réservé à l’enseignant(e) »)."),
          codeAffiche ? el("p", {}, "Code : ", el("b", { class: "code-eleve" }, r.code_deblocage || "—"), " (se masque tout seul après 20 secondes) ") : null,
          el("p", {}, el("button", { class: "btn clair", type: "button", "aria-pressed": String(codeAffiche), onclick: () => {
            codeAffiche = !codeAffiche; clearTimeout(minuteCode); if (codeAffiche) minuteCode = setTimeout(() => { codeAffiche = false; actualiser(); }, 20000); actualiser(); } }, codeAffiche ? "Masquer le code" : "Afficher le code de déblocage")),
          el("p", { class: "doux" }, "Le code reste masqué tant que tu ne le demandes pas : tu peux projeter cet écran. Ne le donne jamais aux élèves. Chaque déblocage accorde de nouvelles sorties."),
          el("p", {}, el("button", { class: "btn clair", type: "button", onclick: async () => { alertesActives = !alertesActives; try { if (alertesActives && window.Notification && Notification.permission === "default") await Notification.requestPermission(); } catch (e) { /* ignoré */ } if (alertesActives) bip(); actualiser(); } }, alertesActives ? "Alerte sonore : activée (toucher pour couper)" : "Activer l’alerte sonore et les notifications"))));
      const enCours = lignes.filter(l => l.etat === "en_cours" || l.etat === "bloquee");
      corps.textContent = "";
      corps.append(el("p", { class: "legende doux" }, "Tronçons : ", el("span", { class: "troncs mini" }, el("span", { class: "tr-j" })), " juste · ", el("span", { class: "troncs mini" }, el("span", { class: "tr-f" })), " faux · ", el("span", { class: "troncs mini" }, el("span", { class: "tr-b" })), " répondue, pas encore validée · ", el("span", { class: "troncs mini" }, el("span", { class: "tr-v" })), " pas encore répondue. Un tronçon = une question, dans l’ordre du sujet."));
      corps.append(el("p", { class: "info", role: "status" }, enCours.length + " élève(s) en cours · " + lignes.filter(l => l.etat === "rendue").length + " copie(s) rendue(s) · " + lignes.filter(l => l.etat === "a_faire").length + " pas commencée(s)"));
      if (!lignes.length) { corps.append(el("p", { class: "info" }, "Aucune évaluation ouverte pour le moment. Ouvre une évaluation dans l’onglet « Évaluations ».")); return; }
      const tr = lignes.map(l => {
        const pct = l.total ? Math.round(100 * l.validees / l.total) : 0;
        return el("tr", { class: l.etat === "bloquee" ? "bloque" : "" },
          el("td", {}, l.nom + " " + l.prenom), el("td", {}, l.classe), el("td", {}, l.eval_titre), el("td", {}, ETATS[l.etat] || l.etat),
          el("td", {}, l.etat === "a_faire" ? "—" : l.validees + " / " + l.total),
          el("td", {}, l.etat === "a_faire" || !l.tronc ? "—" : el("span", { class: "prog" }, barreTroncons(l.tronc, l.prenom + " " + l.nom), el("span", { class: "pct" }, (l.etat === "rendue" ? 100 : pct) + " %"))),
          el("td", {}, mmss(l.restant_s)), el("td", {}, String(l.sorties)),
          el("td", {}, el("div", { class: "actions" },
            l.etat === "bloquee" ? el("button", { class: "btn marque", type: "button", onclick: async () => { try { await api("eval_admin_debloquer", { p_eleve: l.eleve_id, p_eval: l.eval_id }); actualiser(); } catch (e) { signaler(corps, e); } } }, "Débloquer") : null,
            l.etat !== "a_faire" ? el("button", { class: "btn clair", type: "button", onclick: () => voirCopie(l.eleve_id, l.eval_id, true) }, "Voir la copie") : null,
            l.etat === "en_cours" && l.vu_il_y_a_s != null ? el("span", { class: "doux" }, "vu(e) il y a " + l.vu_il_y_a_s + " s") : null)));
      });
      corps.append(el("div", { class: "defil" }, el("table", { class: "res" }, el("thead", {}, el("tr", {}, ["Élève", "Classe", "Évaluation", "État", "Questions validées", "Progression", "Temps restant", "Sorties", ""].map(h => el("th", { scope: "col" }, h)))), el("tbody", {}, tr))));
    };
    await actualiser();
    minuteSuivi = setInterval(actualiser, PAS_SUIVI_MS);
  }

  /* ===== SECTION : Résultats ===== */
  async function vueResultats(zone) {
    if (!etat.evaluations.length || !etat.classes.length) { zone.append(el("p", { class: "info" }, "Crée d’abord une classe (onglet « Classes et élèves ») et publie une évaluation (onglet « Évaluations »).")); return; }
    const selEval = liste("s-eval", etat.evaluations.map(e => [e.id, e.titre]), sel.eval, v => { sel.eval = v; principal(); });
    const selClasse = liste("s-classe", etat.classes.map(c => [c.id, c.nom]), sel.classe, v => { sel.classe = v; principal(); });
    zone.append(el("div", { class: "grille" }, el("div", {}, el("label", { class: "etiq", for: "s-eval" }, "Évaluation"), selEval), el("div", {}, el("label", { class: "etiq", for: "s-classe" }, "Classe"), selClasse)));
    let r;
    try { r = await api("eval_admin_resultats", { p_eval: sel.eval, p_classe: sel.classe }); } catch (e) { return signaler(zone, e); }
    const rendues = r.lignes.filter(l => l.etat === "rendue" && l.note != null);
    const moy = rendues.length ? (rendues.reduce((s, l) => s + Number(l.note), 0) / rendues.length).toFixed(1).replace(".", ",") : "—";
    zone.append(el("p", { class: "info" }, rendues.length + " copie(s) rendue(s) sur " + r.lignes.length + " · moyenne de la classe : " + moy + " / 20"));
    const zoneCopie = el("div", {});
    const lignes = r.lignes.map(l => el("tr", {},
      el("td", {}, l.nom + " " + l.prenom), el("td", {}, ETATS[l.etat]), el("td", {}, l.note == null ? "—" : String(l.note).replace(".", ",")),
      el("td", {}, l.sorties == null ? "—" : l.sorties + " (" + Math.round((l.hors_s || 0)) + " s)"), el("td", {}, (l.motif ? MOTIFS[l.motif] : "—") + (l.hors_delai ? " · hors délai" : "")),
      el("td", {}, l.temps_pct > 100 ? l.temps_pct + " %" : "—"),
      el("td", {}, l.etat !== "a_faire" ? el("button", { class: "btn clair", type: "button", onclick: () => voirCopie(l.eleve_id, sel.eval) }, "Voir la copie") : null,
        l.etat !== "a_faire" ? el("button", { class: "btn danger", type: "button", onclick: () => reinitCopie(l.eleve_id, l.nom + " " + l.prenom) }, "Réinitialiser") : null)));
    zone.append(el("div", { class: "defil" }, el("table", { class: "res" },
      el("thead", {}, el("tr", {}, ["Élève", "État", "Note /20", "Sorties", "Fin", "Temps +", ""].map(h => el("th", { scope: "col" }, h)))), el("tbody", {}, lignes))),
      el("p", { class: "ligne" }, el("button", { class: "btn clair", type: "button", onclick: principal }, "Actualiser"),
        el("button", { class: "btn clair", type: "button", onclick: () => exporterCSV(r.lignes) }, "Exporter en CSV")), zoneCopie);
  }
  function exporterCSV(lignes) {
    const ent = ["Nom", "Prénom", "État", "Note /20", "Points", "Total", "Sorties", "Secondes hors page", "Fin", "Hors délai", "Début", "Rendu le"];
    const corps = lignes.map(l => [l.nom, l.prenom, ETATS[l.etat], l.note, l.points, l.total, l.sorties, l.hors_s, l.motif ? MOTIFS[l.motif] : "", l.hors_delai ? "oui" : "", l.debut, l.rendu_le].map(cellule).join(";"));
    telecharger("resultats.csv", "﻿" + ent.map(cellule).join(";") + "\n" + corps.join("\n"), "text/csv");
  }
  async function reinitCopie(eleve, nom) {
    if (!confirm("Réinitialiser la copie de " + nom + " ? Elle sera effacée et l’élève pourra recommencer.")) return;
    try { await api("eval_admin_copie_reinit", { p_eleve: eleve, p_eval: sel.eval }); principal(); } catch (e) { alert(e.message); }
  }
  /* Copie détaillée d’un(e) élève (réponses, bonne réponse, explication) */
  /* Copie d’un(e) élève. En mode « direct » (depuis le suivi), la page se rafraîchit toute seule toutes les 4 secondes : on voit les réponses arriver. */
  async function voirCopie(eleve, evalId, direct) {
    clearInterval(minuteSuivi);
    const id = evalId || sel.eval;
    const dessiner = async () => {
      let r; try { r = await api("eval_admin_copie", { p_eleve: eleve, p_eval: id }); } catch (e) { if (!direct) alert(e.message); return false; }
      const val = r.validees || [];
      const cartes = r.detail.map((d, i) => {
        const validee = r.rendue || val.indexOf(d.id) >= 0;
        const badge = !validee ? (d.repondu ? el("span", { class: "badge" }, "… brouillon (pas validée)") : el("span", { class: "badge" }, "— pas encore répondue"))
          : d.juste ? el("span", { class: "badge ok" }, "✔ Juste") : el("span", { class: "badge ko" }, "✘ " + (d.repondu ? "Faux" : "Sans réponse"));
        return el("div", { class: "carte corr" + (validee && d.juste ? " juste" : "") },
          el("p", {}, el("span", { class: "badge" }, "Q" + (i + 1)), " ", badge, validee ? el("span", { class: "pts" }, d.obtenus + " / " + d.pts) : null),
          el("p", { class: "mt" }, el("b", {}, d.enonce)), el("p", { class: "mt" }, "Réponse de l’élève : ", el("b", {}, d.repondu ? (d.donnee == null ? "(non reconnue)" : d.donnee) : "—")),
          validee && !d.juste ? el("p", { class: "mt" }, "Attendu : ", el("b", {}, d.attendu)) : null);
      });
      const nbVal = r.rendue ? r.detail.length : val.length;
      const tr = r.detail.map(d => (r.rendue || val.indexOf(d.id) >= 0) ? (d.juste ? "j" : "f") : (d.repondu ? "b" : "v"));
      remplir(app, el("p", { class: "ligne no-print" }, el("button", { class: "btn marque", type: "button", onclick: principal }, direct ? "← Retour au suivi" : "← Retour aux résultats")),
        titrePage(r.titre, r.prenom + " " + r.nom),
        el("div", { class: "carte accent" },
          r.rendue || !direct ? el("div", { class: "note-grande" }, String(r.note).replace(".", ",") + " / 20") : el("div", { class: "note-grande" }, nbVal + " / " + r.detail.length + " validée(s)"),
          barreTroncons(tr, r.prenom + " " + r.nom),
          el("p", {}, r.rendue || !direct ? r.points + " / " + r.total + " points" : "Points des réponses validées uniquement"),
          el("p", {}, (r.rendue ? "Copie rendue" : "Copie en cours") + " · début " + dateLocale(r.debut) + (r.rendue ? " · fin " + dateLocale(r.rendu_le) : (r.restant_s != null ? " · temps restant " + mmss(r.restant_s) : ""))),
          el("p", {}, "Sorties : " + r.sorties + " · temps hors page : " + r.hors_s + " s" + (r.motif ? " · " + MOTIFS[r.motif] : "") + (r.hors_delai ? " · rendue hors délai" : "")),
          direct && !r.rendue ? el("p", { class: "doux" }, "Cette copie se met à jour toute seule toutes les 4 secondes.") : null),
        cartes, el("p", { class: "ligne no-print" }, el("button", { class: "btn marque", type: "button", onclick: principal }, direct ? "Retour au suivi" : "Retour aux résultats"), el("button", { class: "btn clair", type: "button", onclick: () => window.print() }, "Imprimer")));
      return !r.rendue;
    };
    const defil = window.scrollY; const encore = await dessiner();
    if (direct && encore) minuteSuivi = setInterval(async () => { const y = window.scrollY; if (!(await dessiner())) clearInterval(minuteSuivi); window.scrollTo(0, y); }, PAS_SUIVI_MS);
    if (direct) window.scrollTo(0, defil);
  }

  /* ===== SECTION : Classes et élèves ===== */
  function vueClasses(zone) {
    const nom = el("input", { class: "champ", id: "n-classe", type: "text", autocomplete: "off", maxlength: "60", placeholder: "ex. 3PM A" });
    const zoneMsg = el("div", {});
    zone.append(el("div", { class: "carte accent" }, el("h2", {}, "Nouvelle classe"), el("label", { class: "etiq", for: "n-classe" }, "Nom de la classe"), nom,
      el("p", {}, el("button", { class: "btn marque", type: "button", onclick: async () => {
        zoneMsg.textContent = ""; try { await api("eval_admin_classe_creer", { p_nom: nom.value }); principal(); } catch (e) { signaler(zoneMsg, e); } } }, "Créer la classe")), zoneMsg));
    if (dernierCodes) zone.append(carteCodes());
    etat.classes.forEach(c => zone.append(carteClasse(c)));
    if (!etat.classes.length) zone.append(el("p", { class: "info" }, "Aucune classe pour le moment."));
  }
  /* Feuille imprimable des codes : titre, contexte, tableau Nom / Prénom / Code, mention « bien enregistrer ». Sert aussi à l’export PDF (destination « Enregistrer au format PDF »). */
  function feuilleCodes() {
    const eleves = dernierCodes.eleves.slice().sort((a, b) => (a.nom + " " + a.prenom).localeCompare(b.nom + " " + b.prenom, "fr"));
    const date = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
    const lignes = eleves.map(e => el("tr", {}, el("td", {}, e.nom), el("td", {}, e.prenom), el("td", { class: "fc-code" }, e.code)));
    return el("section", { id: "feuille-codes", "aria-hidden": "true" },
      el("h1", {}, "Codes personnels de connexion · Évaluations en ligne"),
      el("p", { class: "fc-ctx" }, "Classe : ", el("b", {}, dernierCodes.classe), " · " + eleves.length + " élève(s) · Édité le " + date),
      el("p", { class: "fc-ctx" }, "Connexion des élèves : ", el("b", {}, new URL("../eleve/", location.href).href.replace(/index\.html$/, "")), " (saisir son code personnel)."),
      el("div", { class: "fc-alerte" }, el("b", {}, "À bien enregistrer. "), "Chaque code n’est affiché qu’une seule fois : le serveur n’en garde qu’une empreinte et ne peut pas le redonner. En cas de perte, un nouveau code peut être créé pour l’élève (l’ancien cesse alors de fonctionner). Conseil à donner aux élèves : recopier son code à la fin du cahier de maths ET dans l’appli Notes du téléphone. Document confidentiel : à remettre en main propre, un code par élève."),
      el("table", { class: "fc-table" }, el("thead", {}, el("tr", {}, el("th", {}, "Nom"), el("th", {}, "Prénom"), el("th", {}, "Code"))), el("tbody", {}, lignes)),
      el("p", { class: "fc-pied" }, "Réalisé par Tom Rougeaud · Licence CC BY-NC 4.0 · Aucune donnée n’est envoyée à un tiers."));
  }
  /* Lance l’impression de la feuille (le reste de la page est masqué) ; la feuille est retirée après l’impression */
  function imprimerCodes() {
    const ancienne = document.getElementById("feuille-codes"); if (ancienne) ancienne.remove();
    document.body.append(feuilleCodes()); document.body.classList.add("imp-codes");
    const fin = () => { document.body.classList.remove("imp-codes"); const f = document.getElementById("feuille-codes"); if (f) f.remove(); window.removeEventListener("afterprint", fin); };
    window.addEventListener("afterprint", fin); window.print();
  }
  /* Codes personnels : affichés une seule fois (seule l’empreinte est gardée sur le serveur) */
  function carteCodes() {
    const lignes = dernierCodes.eleves.map(e => el("tr", {}, el("td", {}, e.nom + " " + e.prenom), el("td", {}, el("code", { class: "code-eleve" }, e.code))));
    return el("div", { class: "carte accent", id: "zone-codes" }, el("h2", {}, "Codes personnels · " + dernierCodes.classe),
      message("Notez ou imprimez ces codes maintenant : ils ne seront plus affichables (le serveur n’en garde qu’une empreinte). En cas d’oubli, créez un nouveau code pour l’élève.", "info"),
      el("div", { class: "defil" }, el("table", { class: "res" }, el("thead", {}, el("tr", {}, el("th", {}, "Élève"), el("th", {}, "Code"))), el("tbody", {}, lignes))),
      el("p", { class: "ligne no-print" }, el("button", { class: "btn marque", type: "button", onclick: imprimerCodes }, "Imprimer / enregistrer en PDF"),
        el("button", { class: "btn clair", type: "button", onclick: () => telecharger("codes.csv", "﻿" + ["Nom", "Prénom", "Code"].map(cellule).join(";") + "\n" + dernierCodes.eleves.map(e => [e.nom, e.prenom, e.code].map(cellule).join(";")).join("\n"), "text/csv") }, "Télécharger en CSV"),
        el("button", { class: "btn clair", type: "button", onclick: () => { dernierCodes = null; principal(); } }, "J’ai noté les codes : masquer")));
  }
  function carteClasse(c) {
    const zoneMsg = el("div", {});
    const zone = el("textarea", { class: "champ", id: "imp-" + c.id, rows: "5", autocomplete: "off", spellcheck: "false", placeholder: "DUPONT Léa\nMARTIN;Sam Louis" });
    const lignes = c.eleves.map(e => ligneEleve(e));
    /* Collage direct : dès que l’export Pronote est collé, la zone est remplacée par « NOM;Prénom » (un(e) élève par ligne) et le compte s’affiche */
    const apercu = el("p", { class: "doux", role: "status", "aria-live": "polite" });
    const maj = () => { const n = analyserListe(zone.value).length; apercu.textContent = zone.value.trim() ? (n ? n + " élève(s) reconnu(e)s." : "Aucun nom reconnu.") : ""; };
    zone.addEventListener("paste", () => setTimeout(() => {
      const l = analyserListe(zone.value);
      if (l.length) zone.value = l.map(x => x.nom + ";" + x.prenom).join("\n");
      maj(); }, 0));
    zone.addEventListener("input", maj);
    return el("details", { class: "carte", open: etat.classes.length === 1 }, el("summary", {}, el("b", {}, c.nom + " · " + c.eleves.length + " élève(s)")),
      el("h3", {}, "Ajouter des élèves"), el("p", { class: "doux" }, "Colle l’export CSV de Pronote : la liste se nettoie toute seule, seuls le NOM et le prénom de chaque élève restent (professeur(e)s « M. / Mme » et autres colonnes retirés). Sinon : une ligne « NOM Prénom » ou « NOM;Prénom ». 80 élèves au plus à la fois."),
      el("label", { class: "etiq", for: "imp-" + c.id }, "Liste de classe"), zone, apercu,
      el("p", {}, el("button", { class: "btn marque", type: "button", onclick: async () => {
        zoneMsg.textContent = ""; const liste = analyserListe(zone.value);
        if (!liste.length) { zoneMsg.append(message("Aucun nom lu. Vérifie le format.")); return; }
        try { const r = await api("eval_admin_import", { p_classe: c.id, p_liste: liste }); dernierCodes = { classe: c.nom, eleves: r.eleves }; principal(); } catch (e) { signaler(zoneMsg, e); } } }, "Importer et générer les codes")), zoneMsg,
      c.eleves.length ? el("div", { class: "defil" }, el("table", { class: "res" }, el("thead", {}, el("tr", {}, ["Élève", "Temps (%)", "Texte (%)", "Sorties en +", "Actif", ""].map(h => el("th", { scope: "col" }, h)))), el("tbody", {}, lignes))) : null,
      el("p", {}, el("button", { class: "btn danger", type: "button", onclick: async () => {
        if (!confirm("Supprimer la classe « " + c.nom + " », ses élèves et leurs copies ? Cette action est définitive.")) return;
        try { await api("eval_admin_classe_supprimer", { p_classe: c.id }); principal(); } catch (e) { signaler(zoneMsg, e); } } }, "Supprimer la classe")));
  }
  /* Lit la liste collée : « NOM;Prénom », « NOM, Prénom », tabulation ou « NOM Prénom » */
  /* Export Pronote : une ligne = « NOM Prénom » entre guillemets, puis des colonnes inutiles ; les « M./Mme … » sont des professeur(e)s (ignoré(e)s) */
  const CIVILITES = /^(m\.?|mr\.?|mme\.?|mlle\.?|monsieur|madame)\s/i;
  function nomPronote(champ) {
    const t = champ.trim().split(/\s+/);
    if (t.length < 2 || CIVILITES.test(champ.trim() + " ")) return null;
    const maj = x => /\p{L}/u.test(x) && x === x.toUpperCase();   /* mot tout en majuscules = partie du NOM */
    let i = 0; while (i < t.length - 1 && maj(t[i])) i++;
    if (i === 0) return null;                                      /* pas de NOM en majuscules : en-tête ou autre champ */
    return { nom: t.slice(0, i).join(" "), prenom: t.slice(i).join(" ") };
  }
  /* Lit la liste collée : export Pronote (1er champ entre guillemets de chaque ligne) ou lignes « NOM Prénom » / « NOM;Prénom » */
  function analyserListe(texte) {
    const vus = new Set(), sortie = [];
    texte.split(/\r?\n/).map(l => l.trim()).filter(Boolean).forEach(l => {
      let x;
      if (l.charAt(0) === '"') { const m = l.match(/^"([^"]*)"/); x = m ? nomPronote(m[1]) : null; }
      else if ((l.match(/[;\t]/g) || []).length >= 2) x = nomPronote(l.split(/[;\t]/)[0].replace(/"/g, ""));   /* ligne Pronote sans guillemets (dont l’en-tête « Élèves / Né(e) le / Classe… » : écartée) */
      else { let p; if (/[;\t]/.test(l)) p = l.split(/[;\t]/); else { const i = l.indexOf(" "); p = i < 0 ? [l, ""] : [l.slice(0, i), l.slice(i + 1)]; }
        x = { nom: (p[0] || "").trim(), prenom: (p.slice(1).join(" ") || "").trim() }; }
      if (x && x.nom && x.prenom && !/^[ée]l[èe]ves?$/i.test(x.nom)) { const k = x.nom + "|" + x.prenom; if (!vus.has(k)) { vus.add(k); sortie.push(x); } }
    });
    return sortie;
  }
  /* Ligne d’un élève : différenciation pédagogique (temps majoré, taille du texte, sorties tolérées) */
  function ligneEleve(e) {
    const choix = (id, valeurs, v, etiquette) => { const l = valeurs.includes(v) ? valeurs : valeurs.concat([v]).sort((a, b) => a - b);
      const s = el("select", { class: "champ", id, "aria-label": etiquette + " de " + e.prenom + " " + e.nom }, l.map(x => el("option", { value: x }, x + " %"))); s.value = String(v); return s; };
    const temps = choix("t-" + e.id, [100, 125, 133, 150, 200, 300], e.temps_pct, "Temps");
    const taille = choix("x-" + e.id, [100, 120, 140, 170, 200], e.taille_texte, "Taille du texte");
    const sup = el("input", { class: "champ", id: "s-" + e.id, type: "number", min: "0", max: "20", value: String(e.sorties_sup), autocomplete: "off", "aria-label": "Sorties en plus de " + e.prenom + " " + e.nom });
    const actif = el("input", { type: "checkbox", id: "a-" + e.id, "aria-label": "Actif : " + e.prenom + " " + e.nom }); actif.checked = e.actif;
    const info = el("span", { class: "doux", role: "status" });
    return el("tr", {}, el("td", {}, e.nom + " " + e.prenom), el("td", {}, temps), el("td", {}, taille), el("td", {}, sup), el("td", {}, actif),
      el("td", {}, el("button", { class: "btn clair", type: "button", onclick: async () => {
        try { await api("eval_admin_eleve_maj", { p_eleve: e.id, p_temps: Number(temps.value), p_taille: Number(taille.value), p_sorties: Number(sup.value), p_actif: actif.checked }); info.textContent = " Enregistré."; } catch (x) { info.textContent = " " + x.message; } } }, "Enregistrer"),
        el("button", { class: "btn clair", type: "button", onclick: async () => {
          if (!confirm("Créer un nouveau code pour " + e.prenom + " " + e.nom + " ? L’ancien code ne fonctionnera plus.")) return;
          try { const r = await api("eval_admin_code_nouveau", { p_eleve: e.id }); const cl = etat.classes.find(c => c.eleves.some(z => z.id === e.id)); dernierCodes = { classe: cl ? cl.nom : "", eleves: [{ nom: e.nom, prenom: e.prenom, code: r.code }] }; principal(); } catch (x) { info.textContent = " " + x.message; } } }, "Nouveau code"),
        el("button", { class: "btn clair", type: "button", onclick: async () => {
          try { const r = await api("eval_admin_eleve_export", { p_eleve: e.id }); telecharger("donnees-" + e.nom.toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".json", JSON.stringify(r, null, 1), "application/json"); } catch (x) { info.textContent = " " + x.message; } } }, "Exporter ses données"),
        el("button", { class: "btn danger", type: "button", onclick: async () => {
          if (!confirm("Supprimer " + e.prenom + " " + e.nom + " et ses copies ? Cette action est définitive.")) return;
          try { await api("eval_admin_eleve_supprimer", { p_eleve: e.id }); principal(); } catch (x) { info.textContent = " " + x.message; } } }, "Supprimer"), info));
  }

  /* ===== SECTION : Évaluations (publication, durée, ouverture par classe) ===== */
  /* État d’une affectation : "ouverte" (élèves peuvent commencer), "plage" (case cochée mais hors plage horaire), "fermee" ou "aucune" */
  function etatOuverture(a) {
    if (!a) return "aucune";
    if (!a.ouverte) return "fermee";
    const t = Date.now(); if ((a.ouvre_le && new Date(a.ouvre_le).getTime() > t) || (a.ferme_le && new Date(a.ferme_le).getTime() < t)) return "plage";
    return "ouverte";
  }
  /* Nombre de classes pour lesquelles l’évaluation ev est réellement ouverte */
  function nbOuvertes(evId) { return etat.affectations.filter(x => x.evaluation_id === evId && etatOuverture(x) === "ouverte").length; }
  function vueEvaluations(zone) {
    const msg = el("div", {});
    const fichier = el("input", { type: "file", accept: "application/json,.json", id: "f-eval", class: "champ" });
    /* Évaluations du site : la liste vient de contenus/index.json (un bouton par chapitre) ; publier à nouveau met à jour le contenu sans toucher aux copies */
    const listeSite = el("div", { class: "liste-site" }, el("p", { class: "doux" }, "Chargement de la liste…"));
    (async () => {
      try {
        const index = await (await fetch("../contenus/index.json", { cache: "no-store" })).json();
        remplir(listeSite, el("p", { class: "doux" }, "Évaluations du site (cliquer pour publier ou mettre à jour le contenu) :"),
          index.map(it => el("p", {}, el("button", { class: "btn marque", type: "button", onclick: async () => {
            msg.textContent = ""; try { const j = await (await fetch("../contenus/" + encodeURIComponent(it.fichier), { cache: "no-store" })).json(); const r = await api("eval_admin_publier", { p_contenu: j }); flash = "Publiée : " + it.titre + " (" + r.nb + " questions)."; principal(); } catch (e) { signaler(msg, e); } } }, "Publier « " + it.titre + " »"))));
      } catch (e) { remplir(listeSite, el("p", { class: "doux" }, "Liste des évaluations du site indisponible : utilise le fichier ci-dessous.")); }
    })();
    zone.append(el("div", { class: "carte accent" }, el("h2", {}, "Publier une évaluation"),
      el("p", { class: "doux" }, "La correction (bonnes réponses, explications) est enregistrée sur le serveur ; elle n’est jamais envoyée à l’élève avant qu’il rende sa copie."),
      listeSite,
      el("label", { class: "etiq", for: "f-eval" }, "Ou publier un autre fichier d’évaluation (.json)"), fichier,
      el("p", {}, el("button", { class: "btn clair", type: "button", onclick: async () => {
        msg.textContent = ""; const f = fichier.files[0]; if (!f) { msg.append(message("Choisis d’abord un fichier.")); return; }
        if (f.size > 300000) { msg.append(message("Fichier trop gros.")); return; }
        try { const j = JSON.parse(await f.text()); const r = await api("eval_admin_publier", { p_contenu: j }); flash = "Publiée : " + r.nb + " questions."; principal(); } catch (e) { signaler(msg, e instanceof SyntaxError ? { message: "Ce fichier n’est pas du JSON valide." } : e); } } }, "Publier ce fichier")), msg));
    if (!etat.evaluations.length || !etat.classes.length) { zone.append(el("p", { class: "info" }, "Publie une évaluation et crée une classe pour régler la durée et l’ouverture.")); return; }
    /* évaluations ouvertes en premier, encadrées en vert */
    etat.evaluations.slice().sort((x, y) => (nbOuvertes(y.id) > 0) - (nbOuvertes(x.id) > 0)).forEach(ev => {
      const cartes = etat.classes.map(c => carteAffectation(ev, c)), n = nbOuvertes(ev.id);
      zone.append(el("div", { class: "carte" + (n ? " ouverte" : "") }, el("h2", {}, ev.titre + " · " + ev.nb + " questions ", n ? el("span", { class: "badge-ouv" }, "● OUVERTE · " + n + " classe" + (n > 1 ? "s" : "")) : null), el("p", { class: "ligne" }, boutonQR(new URL("../eleve/", location.href).href + "#" + ev.id, ev.titre)), cartes));
    });
  }
  /* ===== SECTION : QR code d’une évaluation (à projeter au tableau) ===== */
  /* Bouton « QR code » : plein écran avec le QR de l’adresse élève de l’évaluation (…/eleve/#identifiant). Bibliothèque qrcode-generator (MIT), embarquée dans ../qrcode/.
     Fermeture : bouton, Échap ou clic hors du carré. Le QR est dessiné dans la page : rien n’est envoyé. */
  function boutonQR(url, titre) {
    const b = el("button", { class: "btn clair", type: "button" }, "📱 QR code");
    b.addEventListener("click", () => {
      let svgTxt = "";
      try { const q = window.qrcode(0, "M"); q.addData(url); q.make(); svgTxt = q.createSvgTag({ cellSize: 8, margin: 4, scalable: true }); } catch (e) { svgTxt = ""; }
      const zone = el("div", { class: "qr-svg" });
      if (svgTxt) zone.appendChild(document.importNode(new DOMParser().parseFromString(svgTxt, "image/svg+xml").documentElement, true)); else zone.append(el("p", {}, "Le QR code n’a pas pu être dessiné."));
      const fermer = el("button", { class: "btn marque", type: "button" }, "Fermer");
      const fond = el("div", { class: "qr-plein", role: "dialog", "aria-modal": "true", "aria-label": "QR code de l’évaluation" }, el("div", { class: "qr-carte" }, el("h2", {}, titre), zone, el("p", { class: "qr-url" }, url.replace(/^https?:\/\//, "")), fermer));
      const sortir = () => { fond.remove(); document.removeEventListener("keydown", cle); b.focus(); };
      const cle = ev => { if (ev.key === "Escape") sortir(); };
      fermer.addEventListener("click", sortir); fond.addEventListener("click", ev => { if (ev.target === fond) sortir(); }); document.addEventListener("keydown", cle);
      document.body.appendChild(fond); fermer.focus();
    });
    return b;
  }
  /* Réglages d’une évaluation pour une classe : durée, seuil de sorties, ouverture, plage horaire */
  function carteAffectation(ev, c) {
    const a = etat.affectations.find(x => x.evaluation_id === ev.id && x.classe_id === c.id);
    const duree = el("input", { class: "champ", id: "d-" + ev.id + c.id, type: "number", min: "5", max: "240", value: String(a ? a.duree_min : (ev.duree_conseillee || 55)), autocomplete: "off" });
    const seuil = el("input", { class: "champ", id: "u-" + ev.id + c.id, type: "number", min: "0", max: "20", value: String(a ? a.seuil_sorties : 3), autocomplete: "off" });
    const ouv = el("input", { type: "checkbox", id: "o-" + ev.id + c.id }); ouv.checked = !!(a && a.ouverte);
    const du = el("input", { class: "champ", id: "du-" + ev.id + c.id, type: "datetime-local", value: versChampDate(a && a.ouvre_le), autocomplete: "off" });
    const au = el("input", { class: "champ", id: "au-" + ev.id + c.id, type: "datetime-local", value: versChampDate(a && a.ferme_le), autocomplete: "off" });
    const info = el("span", { class: "doux", role: "status" });
    const eo = etatOuverture(a);
    return el("details", { class: "carte" + (eo === "ouverte" ? " ouverte" : eo === "plage" ? " plage" : "") }, el("summary", {}, el("b", {}, c.nom), " ", el("span", { class: eo === "ouverte" ? "badge-ouv" : eo === "plage" ? "badge-plage" : "doux" }, eo === "ouverte" ? "● OUVERTE" : eo === "plage" ? "ouverte, hors plage horaire" : eo === "fermee" ? "fermée" : "non affectée")),
      el("div", { class: "grille" },
        el("div", {}, el("label", { class: "etiq", for: duree.id }, "Durée (minutes)"), duree, ev.duree_conseillee ? el("p", { class: "doux" }, "Durée conseillée : " + ev.duree_conseillee + " min (estimée d’après les " + ev.nb + " questions). Modifiable.") : null),
        el("div", {}, el("label", { class: "etiq", for: seuil.id }, "Sorties tolérées"), seuil),
        el("div", {}, el("label", { class: "etiq", for: du.id }, "Ouvre le (facultatif)"), du),
        el("div", {}, el("label", { class: "etiq", for: au.id }, "Ferme le (facultatif)"), au)),
      el("p", {}, el("label", { class: "ligne" }, ouv, " Évaluation ouverte aux élèves de cette classe")),
      el("p", { class: "doux" }, "La durée est majorée automatiquement pour les élèves qui ont un temps supplémentaire (onglet « Classes et élèves »)."),
      el("p", { class: "ligne" }, el("button", { class: "btn marque", type: "button", onclick: async () => {
        try { await api("eval_admin_affecter", { p_eval: ev.id, p_classe: c.id, p_duree: Number(duree.value), p_seuil: Number(seuil.value), p_ouverte: ouv.checked, p_ouvre: du.value ? new Date(du.value).toISOString() : null, p_ferme: au.value ? new Date(au.value).toISOString() : null }); info.textContent = " Enregistré."; etat = await api("eval_admin_etat"); } catch (e) { info.textContent = " " + e.message; } } }, "Enregistrer"),
        a ? el("button", { class: "btn danger", type: "button", onclick: async () => { if (!confirm("Retirer cette évaluation de la classe ?")) return; try { await api("eval_admin_affectation_retirer", { p_eval: ev.id, p_classe: c.id }); principal(); } catch (e) { info.textContent = " " + e.message; } } }, "Retirer") : null, info));
  }

  /* ===== SECTION : Compte et données ===== */
  function vueCompte(zone) {
    const msg = el("div", {}); const conf = el("input", { class: "champ", id: "conf-purge", type: "text", autocomplete: "off", placeholder: "Écris PURGER pour confirmer" });
    const purger = async tout => {
      msg.textContent = ""; if (conf.value.trim() !== "PURGER") { msg.append(message("Écris PURGER dans le champ pour confirmer.")); return; }
      try { await api("eval_admin_purger", { p_tout: tout }); conf.value = ""; msg.append(message(tout ? "Tout a été supprimé (copies, élèves, classes)." : "Toutes les copies ont été supprimées.", "bien")); etat = await api("eval_admin_etat"); } catch (e) { signaler(msg, e); } };
    zone.append(el("div", { class: "carte accent" }, el("h2", {}, "Mon compte"),
      el("p", { class: "ligne" }, el("button", { class: "btn clair", type: "button", onclick: () => changerMdp(false) }, "Changer mon mot de passe"),
        el("button", { class: "btn clair", type: "button", onclick: () => { jeton = null; retirer(CLE, true); connexion("Tu es déconnecté(e)."); } }, "Me déconnecter"))),
      el("div", { class: "carte" }, el("h2", {}, "Données et RGPD"),
        el("p", {}, "Conservez les données le temps nécessaire seulement : purgez-les en fin d’année scolaire. Pour exercer le droit d’accès d’un(e) élève, utilisez « Exporter ses données » ; pour son droit à l’effacement, « Supprimer » (onglet « Classes et élèves »)."),
        el("label", { class: "etiq", for: "conf-purge" }, "Confirmation"), conf,
        el("p", { class: "ligne" }, el("button", { class: "btn danger", type: "button", onclick: () => purger(false) }, "Supprimer toutes les copies"), el("button", { class: "btn danger", type: "button", onclick: () => purger(true) }, "Tout supprimer (copies, élèves, classes)")), msg));
  }

  /* ===== SECTION : Démarrage ===== */
  if (jeton) principal(); else connexion();
})();


/* ===== SECTION : Adaptation mobile (v2.3.2) ===== */
/* Copie le titre de chaque colonne dans les cellules (data-label) : sur petit écran, le tableau devient une pile de cartes. */
function etiqueterTableaux() {
  document.querySelectorAll("table.res").forEach(t => {
    const ent = Array.from(t.querySelectorAll("thead th")).map(th => th.textContent.trim());
    t.querySelectorAll("tbody tr").forEach(tr => Array.from(tr.children).forEach((td, i) => {
      if (!td.dataset.label && ent[i]) td.dataset.label = ent[i];
    }));
  });
}
try { new MutationObserver(etiqueterTableaux).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
