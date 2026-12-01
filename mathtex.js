/* ============================================================
   Projet : Maths en LaTeX (KaTeX embarqué)  ·  Version : 1.1.0  ·  Date : 01/12/2026
   Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
   Réalisé avec l’aide de l’IA : Claude Sonnet 5.5 (Anthropic)
   Rôle : dans les éléments de classe « mt », transforme le texte en formules LaTeX affichées par KaTeX (fichiers locaux, aucun CDN) :
     - $…$                : LaTeX écrit à la main, ex. $\dfrac{3}{4}$, $\sqrt{49}$, $2^{5}\times 5^{2}$ ;
     - a/b (entiers)      : fraction ;
     - 2³ × 3² , m² , x²  : puissances ;
     - √49                : racine carrée.
   Si KaTeX ne se charge pas, le texte reste affiché tel quel. Aucun innerHTML : KaTeX construit des éléments.
   ============================================================ */
"use strict";
(function () {
  const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
  /* Une puissance ou un produit de puissances : « 2³ × 3² », « m² », « x² » */
  const PUIS = "[A-Za-z0-9]+[" + SUP + "]+(?: [×·] [A-Za-z0-9]+[" + SUP + "]*)*";
  /* Motif général : 1 = LaTeX libre ; 2-3 = {{a/b}} ; 4-5 = a/b ; 6 = puissances ; 7 = racine */
  const MOTIF = new RegExp("\\$([^$]+)\\$|\\{\\{([^}/]+)/([^}]+)\\}\\}|(?<![\\d/])(\\d+)/(\\d+)(?![\\d/])|(" + PUIS + ")|√(\\d+)", "g");
  const UNITES = /^(mm|cm|dm|m|km|ha)$/;
  /* Exposant en chiffres Unicode → entier ASCII */
  const exposant = s => s.replace(new RegExp("[" + SUP + "]", "g"), c => String(SUP.indexOf(c)));
  /* Un terme « base + exposant » → LaTeX ; les unités (m², cm³…) restent droites */
  function terme(t) {
    const m = t.match(new RegExp("^([A-Za-z0-9]+?)([" + SUP + "]*)$")); if (!m) return t;
    const b = UNITES.test(m[1]) ? "\\mathrm{" + m[1] + "}" : m[1];
    return m[2] ? b + "^{" + exposant(m[2]) + "}" : b;
  }
  /* × et ÷ du texte → commandes LaTeX (dans les fractions écrites {{a ÷ d/b ÷ d}}) */
  const symboles = t => t.replace(/×/g, "\\times ").replace(/÷/g, "\\div ").replace(/−/g, "-");
  /* Découpe un texte en morceaux : { txt } ou { tex } */
  function convertir(texte) {
    const out = []; let dernier = 0, m; MOTIF.lastIndex = 0;
    while ((m = MOTIF.exec(texte))) {
      let tex;
      if (m[1] != null) tex = m[1];
      else if (m[2] != null) tex = "\\dfrac{" + symboles(m[2]) + "}{" + symboles(m[3]) + "}";
      else if (m[4] != null) tex = "\\dfrac{" + m[4] + "}{" + m[5] + "}";
      else if (m[6] != null) tex = m[6].split(/ ([×·]) /).map(x => x === "×" ? "\\times" : x === "·" ? "\\cdot" : terme(x)).join(" ");
      else tex = "\\sqrt{" + m[7] + "}";
      if (m.index > dernier) out.push({ txt: texte.slice(dernier, m.index) });
      out.push({ tex }); dernier = MOTIF.lastIndex;
    }
    if (dernier < texte.length) out.push({ txt: texte.slice(dernier) });
    return out;
  }
  /* Affiche les formules dans les éléments « .mt » de la racine ; avec tout = true, dans tout le texte de la racine
     (sauf champs, figures SVG et éléments « .nomath »). Sans effet si déjà fait ou si KaTeX est absent. */
  function rendre(racine, tout) {
    if (typeof window === "undefined" || !window.katex || !racine) return;
    (tout ? [racine] : racine.querySelectorAll(".mt")).forEach(zone => {
      const noeuds = [], tw = document.createTreeWalker(zone, NodeFilter.SHOW_TEXT);
      while (tw.nextNode()) { const n = tw.currentNode; if (!n.parentNode.closest(".katex, svg, .nomath, input, textarea, script, style")) noeuds.push(n); }
      noeuds.forEach(n => {
        const parts = convertir(n.nodeValue); if (!parts.some(p => p.tex != null)) return;
        const frag = document.createDocumentFragment();
        parts.forEach(p => {
          if (p.tex == null) { frag.appendChild(document.createTextNode(p.txt)); return; }
          const s = document.createElement("span"); s.className = "mf";
          try { window.katex.render(p.tex, s, { throwOnError: false, displayMode: false }); } catch (e) { s.textContent = p.tex; }
          frag.appendChild(s);
        });
        n.parentNode.replaceChild(frag, n);
      });
    });
  }
  const API = { convertir, rendre };
  if (typeof window !== "undefined") window.MathTex = API;
  if (typeof module !== "undefined") module.exports = API;  /* pour les tests en Node */
})();
