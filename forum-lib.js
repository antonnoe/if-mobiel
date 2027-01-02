// Forum: de knop "Reageer op dit bericht" in het draadscherm (26 november 2026).
// Reageren gebeurt op Nederlanders.fr zelf; de app bouwt alleen de link naar het reactievak.
// Twee vormen: het oude NING-adres (anker #add-comment) en, na de overstap naar nlfr-v2, /bericht/<titel in het adres of uuid> (anker #reactie).
// Gewone JavaScript, geen buildstap; de tests laden dit met require. Draaien: node --test tests/forum-reageer.test.mjs
(function (root) {
  // Alleen de detailadressen van NING: /xn/detail/<netwerk-id>:BlogPost:<bericht-id>, met dubbele punten.
  var DETAIL = /^https:\/\/(?:www\.)?nederlanders\.fr\/xn\/detail\/(\d+:BlogPost:\d+)$/;
  var UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
  var BERICHT = new RegExp("^https://(?:www\\.)?nederlanders\\.fr/bericht/([a-z0-9]+(?:-[a-z0-9]+)*)$", "i");
  var ID = new RegExp("^(?:\\d+|" + UUID + ")$", "i");

  // Het bericht-id waarmee /api/reacties de draad ophaalt: een NING-nummer of (nieuwe berichten) een uuid; anders null.
  function draadId(post) {
    var id = post && post.id != null ? String(post.id) : "";
    return ID.test(id) ? id : null;
  }

  // Geeft de link naar het reactievak, of "" als er geen bruikbaar id is (dan komt er geen knop).
  function reageerUrl(post) {
    var href = post && typeof post.href === "string" ? post.href.trim() : "";
    if (!href) return "";
    var kaal = href.split("#")[0].split("?")[0];
    var b = BERICHT.exec(kaal);
    if (b) return "https://www.nederlanders.fr/bericht/" + b[1] + "#reactie";
    var m = DETAIL.exec(kaal);
    if (!m) return "";
    return "https://www.nederlanders.fr/xn/detail/" + m[1] + "#add-comment";
  }

  var api = { reageerUrl: reageerUrl, draadId: draadId, DETAIL: DETAIL };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.IfForum = api;
})(typeof window !== "undefined" ? window : globalThis);
