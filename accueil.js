/* ============================================================
   Projet : Évaluations (accueil)  ·  Version : 2.0.0  ·  Date : 29/11/2026
   Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
   Réalisé avec l’aide de l’IA : Claude Sonnet 5.5 (Anthropic)
   ============================================================ */
"use strict";
(function () {
  /* ===== SECTION : Vues selon l’ancre de l’adresse ===== */
  function afficherVue() {
    const h = location.hash.replace("#", "");
    const vue = (h === "apropos" || h === "confidentialite") ? h : "accueil";
    ["accueil", "apropos", "confidentialite"].forEach(v => { document.getElementById("vue-" + v).hidden = (v !== vue); });
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", afficherVue);

  /* ===== SECTION : Effacer les données de l’appareil (anciennes versions comprises) ===== */
  document.getElementById("btn-effacer").addEventListener("click", () => {
    if (!confirm("Effacer les données de cette appli sur cet appareil ?")) return;
    let n = 0;
    [localStorage, sessionStorage].forEach(zone => {
      try { Object.keys(zone).filter(k => /^evaluation-v\d+:/.test(k)).forEach(k => { zone.removeItem(k); n++; }); } catch (e) { /* stockage indisponible */ }
    });
    document.getElementById("msg-effacer").textContent = n ? "Données effacées." : "Aucune donnée à effacer.";
  });

  /* ===== SECTION : Installation ===== */
  document.getElementById("btn-installer").addEventListener("click", window.Commun.ouvrirInstallation);
  document.getElementById("btn-installer2").addEventListener("click", window.Commun.ouvrirInstallation);

  afficherVue();
  window.Commun.proposerInstallation(() => !location.hash);
})();
