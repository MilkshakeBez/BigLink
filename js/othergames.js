/* Other games: the "Play other games" button and the branded game cards at the bottom of the results.
   Shared by Daily Heist's sister games (same file in Pin Lock Rivals and Big Link).

   - Tapping "Play other games" (.og-play) scrolls down to the game cards (.og-cards).
   - The button gives a small hop every 5 seconds (CSS), and stops while the cards are on screen (.is-seen).
   - "Played today ✓": all three games live on milkshakebez.github.io, so each can read the others' saved progress.
     Once today's game is finished on this phone, its card says so instead of its usual line. It still opens the game.
   Call OtherGames.attach(el) after drawing new cards inside el; it runs on the whole page once at load. */
(function () {
  "use strict";
  function read(key) { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch (e) { return null; } }
  function ukParts() {
    var p = {};
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "2-digit", month: "2-digit", year: "numeric" })
      .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return p;
  }
  var played = {
    // Daily Heist saves today as dh-today = { date: "DD/MM/YYYY", results: [one per vault] }
    heist: function () {
      var p = ukParts(), s = read("dh-today");
      return !!(s && s.date === p.day + "/" + p.month + "/" + p.year && (s.results || []).length >= 5);
    },
    // Pin Lock Rivals saves today's race as dailypin:race:YYYY-MM-DD = { round, rounds: { 0: { status }, 1: … } }
    pin: function () {
      var p = ukParts(), day = p.year + "-" + p.month + "-" + p.day, r = read("dailypin:race:" + day), cur = r && r.rounds && r.rounds[r.round];
      if (cur && (cur.status === "won" || cur.status === "lost")) return true;
      var s = read("dailypin:" + day); // the older crew version saved dailypin:YYYY-MM-DD = { status }
      return !!(s && (s.status === "won" || s.status === "lost"));
    },
    // Big Link saves today's board as biglink-today = { no, state: { status } }; no is 1 on 09/11/2026 (UK), +1 a day
    link: function () {
      var p = ukParts(), t = read("biglink-today"); if (!t || !t.state) return false;
      var no = Math.round((Date.UTC(+p.year, p.month - 1, +p.day) - Date.UTC(2026, 10, 9)) / 864e5) + 1;
      return t.no === no && (t.state.status === "won" || t.state.status === "lost");
    }
  };
  function markPlayed(card) {
    var done = false; try { done = played[card.getAttribute("data-game")](); } catch (e) {}
    var sub = card.querySelector(".og-card__sub"), name = card.querySelector(".og-card__name").textContent.trim();
    if (!sub.hasAttribute("data-play")) sub.setAttribute("data-play", sub.textContent);
    card.classList.toggle("is-played", done);
    sub.textContent = done ? "Played today ✓" : sub.getAttribute("data-play");
    card.setAttribute("aria-label", name + ". " + (done ? "You’ve played today." : sub.textContent + ".") + " Opens in a new tab.");
  }
  function scroller(el) {
    for (var n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      var o = getComputedStyle(n).overflowY;
      if ((o === "auto" || o === "scroll") && n.scrollHeight > n.clientHeight) return n;
    }
    return document.scrollingElement || document.documentElement;
  }
  var observers = [];
  function attach(root) {
    root = root || document;
    Array.prototype.forEach.call(root.querySelectorAll(".og-card"), markPlayed);
    var btn = root.querySelector(".og-play"), box = root.querySelector(".og-cards");
    if (!btn || !box || btn.__og) return;
    btn.__og = true;
    btn.addEventListener("click", function () {
      var s = scroller(btn), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      s.scrollTo({ top: s.scrollHeight, behavior: still ? "auto" : "smooth" });
    });
    if (window.IntersectionObserver) {
      observers = observers.filter(function (o) { return document.contains(o.btn) || (o.io.disconnect(), false); });
      var io = new IntersectionObserver(function (es) { btn.classList.toggle("is-seen", es[es.length - 1].isIntersecting); }, { threshold: 0.5 });
      io.observe(box); observers.push({ io: io, btn: btn });
    }
  }
  function recheck() { Array.prototype.forEach.call(document.querySelectorAll(".og-card"), markPlayed); }
  // finishing another game in another tab, or coming back to this one, updates the cards
  window.addEventListener("storage", recheck);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) recheck(); });
  window.OtherGames = { attach: attach, recheck: recheck };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { attach(document); }); else attach(document);
})();
