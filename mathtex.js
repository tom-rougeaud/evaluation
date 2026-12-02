/* ============================================================
   Projet : Maths en LaTeX (KaTeX embarqué)  ·  Version : 1.2.0  ·  Date : 02/12/2026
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
  const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺";   /* chiffres en exposant, plus « ⁻ » (exposant négatif : 10⁻²) */
  /* Une puissance ou un produit de puissances : « 2³ × 3² », « m² », « x² » */
  const PUIS = "(?<![\\wÀ-ÿ])[A-Za-zÀ-ÿ0-9]+[" + SUP + "]+(?: [×·] [A-Za-zÀ-ÿ0-9]+[" + SUP + "]*)*";
  /* Un nombre : 1 350 (milliers), 3,5 (décimal), 12 */
  const NB = "\\d{1,3}(?:[\\s\\u00a0\\u202f]\\d{3})+(?:,\\d+)?|\\d+(?:,\\d+)?";
  /* Unité facultative collée au nombre (cm², kg, %, €…) */
  const UN = "(?:[\\s\\u00a0]?(?:mm|cm|dm|km|m|kg|g|cL|mL|L|min|h|s|€|%|°)[" + SUP + "]*(?![A-Za-zÀ-ÿ’']))?";
  /* Un terme de calcul : fraction a/b, puissance 3², nombre (avec unité), ou lettre seule (a, b, k, x…) ; parenthèses autorisées */
  const TERME = "\\(*(?:\\d+/\\d+|(?:" + NB + ")[" + SUP + "]*" + UN + "|\\d+[A-Za-z][" + SUP + "]*|[A-Za-zÀ-ÿ]{2,}[" + SUP + "]+|[A-Za-z][" + SUP + "]*|…)\\)*[" + SUP + "]*";
  /* Un opérateur entouré d’espaces */
  const OPER = "[\\s\\u00a0]+(?:×|÷|\\+|−|=|≤|≥|≈|·)[\\s\\u00a0]+";
  /* Un calcul entier : au moins deux termes reliés par des opérateurs (« 360 = 2³ × 3² × 5 », « a = b × k ») */
  const UN_CALCUL = TERME + "(?:" + OPER + TERME + ")+";
  /* Une liste de calculs séparés par des virgules (« 1 × 36, 2 × 18, 3 × 12 ») reste une seule formule */
  const CALCUL = UN_CALCUL + "(?:,[\\s\\u00a0]+" + UN_CALCUL + ")*";
  /* Motif général : 1 = LaTeX libre ; 2-3 = {{a/b}} ; 4 = calcul entier ; 5-6 = a/b ; 7 = puissances ; 8 = racine */
  const MOTIF = new RegExp("\\$([^$]+)\\$|\\{\\{([^}/]+)/([^}]+)\\}\\}|(?<![\\wÀ-ÿ])(" + CALCUL + ")(?![\\wÀ-ÿ])|(?<![\\d/])(\\d+)/(\\d+)(?![\\d/])|(" + PUIS + ")|√\\(([^()]+)\\)|√(\\d+)", "g");
  const UNITES = /^(mm|cm|dm|m|km|ha)$/;
  /* Exposant en chiffres Unicode → entier ASCII */
  const exposant = s => s.replace(new RegExp("[" + SUP + "]", "g"), c => c === "⁻" ? "-" : c === "⁺" ? "+" : String(SUP.indexOf(c)));
  /* Un terme « base + exposant » → LaTeX ; les unités (m², cm³…) restent droites */
  function terme(t) {
    const m = t.match(new RegExp("^([A-Za-zÀ-ÿ0-9]+?)([" + SUP + "]*)$")); if (!m) return t;
    const b = (UNITES.test(m[1]) || /^[A-Za-zÀ-ÿ]{2,}$/.test(m[1])) ? "\\mathrm{" + m[1] + "}" : m[1];
    return m[2] ? b + "^{" + exposant(m[2]) + "}" : b;
  }
  /* × et ÷ du texte → commandes LaTeX (dans les fractions écrites {{a ÷ d/b ÷ d}}) */
  const symboles = t => t.replace(/×/g, "\\times ").replace(/÷/g, "\\div ").replace(/−/g, "-");
  /* Un calcul entier du texte → une seule expression LaTeX (rien ne reste en texte ordinaire dans le calcul) */
  function calcul(t) {
    let x = t.replace(/(\d+)\/(\d+)/g, "\\dfrac{$1}{$2}");
    x = x.replace(new RegExp("([\\d" + SUP + "])[\\s\\u00a0]?(mm|cm|dm|km|m|kg|g|cL|mL|L|min|h|s)([" + SUP + "]*)(?![A-Za-zÀ-ÿ’'])", "g"), (_, d, u, e) => d + "\\,\\mathrm{" + u + "}" + (e ? "^{" + exposant(e) + "}" : ""));
    x = x.replace(/(\d)[\s\u00a0]?%/g, "$1\\,\\%").replace(/(\d)[\s\u00a0]?€/g, "$1\\,\\text{€}").replace(/(\d)[\s\u00a0]?°/g, "$1^{\\circ}");
    x = x.replace(new RegExp("([A-Za-zÀ-ÿ]{2,})([" + SUP + "]+)", "g"), (_, w, e) => "\\mathrm{" + w + "}^{" + exposant(e) + "}");   /* côté² → \mathrm{côté}^{2} */
    x = x.replace(new RegExp("([A-Za-z0-9)])([" + SUP + "]+)", "g"), (_, b, e) => b + "^{" + exposant(e) + "}");
    x = x.replace(/(\d)[\s\u00a0\u202f](?=\d{3}(?!\d))/g, "$1\\,").replace(/(\d),(\d)/g, "$1{,}$2").replace(/,[\s\u00a0]+/g, ",\\;").replace(/…/g, "\\ldots ");
    return symboles(x).replace(/·/g, "\\cdot ").replace(/≤/g, "\\leq ").replace(/≥/g, "\\geq ").replace(/≈/g, "\\approx ").replace(/[\s\u00a0]+/g, " ");
  }
  /* Contenu d’une racine « √(a² + b²) » → LaTeX (mots en droit, exposants, signes) */
  function groupe(t) { return calcul(t.replace(new RegExp("([A-Za-zÀ-ÿ]{2,})([" + SUP + "]*)", "g"), (_, w, e) => "\\mathrm{" + w + "}" + (e ? "^{" + exposant(e) + "}" : ""))); }
  /* Découpe un texte en morceaux : { txt } ou { tex } */
  function convertir(texte) {
    const out = []; let dernier = 0, m; MOTIF.lastIndex = 0;
    while ((m = MOTIF.exec(texte))) {
      let tex;
      if (m[1] != null) tex = m[1];
      else if (m[4] != null) tex = calcul(m[4]);
      else if (m[2] != null) tex = "\\dfrac{" + symboles(m[2]) + "}{" + symboles(m[3]) + "}";
      else if (m[5] != null) tex = "\\dfrac{" + m[5] + "}{" + m[6] + "}";
      else if (m[7] != null) tex = m[7].split(/ ([×·]) /).map(x => x === "×" ? "\\times" : x === "·" ? "\\cdot" : terme(x)).join(" ");
      else if (m[8] != null) tex = "\\sqrt{" + groupe(m[8]) + "}";
      else tex = "\\sqrt{" + m[9] + "}";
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
