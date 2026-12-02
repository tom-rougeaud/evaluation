/*
  Projet : Évaluations (service worker, mode hors ligne)  ·  Version : 2.0.0  ·  Date : 30/11/2026
  Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
  Réalisé avec l’aide de l’IA : Claude Sonnet 5.5 (Anthropic)
*/
"use strict";

/* ===== SECTION : Constantes ===== */
/* Nom du cache : à changer à chaque mise à jour, sinon les anciens fichiers restent servis */
const NOM_CACHE = "evaluation-v2.7.1";
/* Fichiers gardés pour le mode hors ligne (chemins relatifs : l’appli vit dans un sous-dossier GitHub Pages) */
const FICHIERS = [
  "./", "index.html", "accueil.js", "commun.js", "mathtex.js", "katex/katex.min.js", "qrcode/qrcode.js", "katex/katex.min.css", "config.js", "style.css", "manifest.webmanifest",
  "eleve/", "eleve/index.html", "eleve/eleve.js", "admin/", "admin/index.html", "admin/admin.js", "3pm/diviseurs/", "3pm/diviseurs/index.html", "contenus/3pm-diviseurs.json",
  "katex/fonts/KaTeX_AMS-Regular.woff2", "katex/fonts/KaTeX_Caligraphic-Bold.woff2", "katex/fonts/KaTeX_Caligraphic-Regular.woff2", "katex/fonts/KaTeX_Fraktur-Bold.woff2", "katex/fonts/KaTeX_Fraktur-Regular.woff2", "katex/fonts/KaTeX_Main-Bold.woff2", "katex/fonts/KaTeX_Main-BoldItalic.woff2", "katex/fonts/KaTeX_Main-Italic.woff2", "katex/fonts/KaTeX_Main-Regular.woff2", "katex/fonts/KaTeX_Math-BoldItalic.woff2", "katex/fonts/KaTeX_Math-Italic.woff2", "katex/fonts/KaTeX_SansSerif-Bold.woff2", "katex/fonts/KaTeX_SansSerif-Italic.woff2", "katex/fonts/KaTeX_SansSerif-Regular.woff2", "katex/fonts/KaTeX_Script-Regular.woff2", "katex/fonts/KaTeX_Size1-Regular.woff2", "katex/fonts/KaTeX_Size2-Regular.woff2", "katex/fonts/KaTeX_Size3-Regular.woff2", "katex/fonts/KaTeX_Size4-Regular.woff2", "katex/fonts/KaTeX_Typewriter-Regular.woff2",
  "polices/NunitoSans-400.woff2", "polices/NunitoSans-400i.woff2", "polices/NunitoSans-600.woff2", "polices/NunitoSans-700.woff2",
  "polices/NunitoSans-800.woff2", "polices/Outfit-800.woff2", "icon-192.png", "icon-512.png", "icon-maskable-512.png"
];

/* ===== SECTION : Installation : on remplit le cache ===== */
self.addEventListener("install", e => {
  e.waitUntil(caches.open(NOM_CACHE).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});

/* ===== SECTION : Activation : on supprime les anciens caches ===== */
self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(noms => Promise.all(noms.filter(n => n !== NOM_CACHE).map(n => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

/* ===== SECTION : Requêtes : le réseau d’abord (version à jour), le cache en secours ===== */
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return; /* jamais de service extérieur */
  e.respondWith(
    fetch(e.request).then(rep => {
      const copie = rep.clone();
      caches.open(NOM_CACHE).then(c => c.put(e.request, copie)).catch(() => { /* cache plein : on ignore */ });
      return rep;
    }).catch(() => caches.match(e.request).then(r => r || caches.match("index.html")))
  );
});
