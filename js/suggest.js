/* Dial it: typed autofill. A list of matches under a text box, drawn by the app so it works the same on every phone
   (the browser's own suggestion lists hardly show on an iPhone home screen app). */
"use strict";

var SUGG_MAX = 6;

/* Unique non-empty values, first spelling kept, in the order given. */
function uniqVals(values) {
  var seen = {},
    out = [];
  values.forEach(function (v) {
    v = String(v || "").trim();
    var k = v.toLowerCase();
    if (!v || seen[k]) return;
    seen[k] = true;
    out.push(v);
  });
  return out;
}
/* Newest first. */
function byNewest(list) {
  return list.slice().sort(function (a, b) {
    return (b.u || 0) - (a.u || 0);
  });
}
function pluck(list, key) {
  return list.map(function (x) {
    return x[key];
  });
}

/* Matches for the text: words starting with it first, then anywhere in the name. Dots and spaces are ignored as a
   fallback, so "65" finds "6.5 Creedmoor" and "308win" finds ".308 Win". Empty text: the first few. */
function suggMatches(values, text) {
  var t = text.trim().toLowerCase(),
    tk = t.replace(/[^a-z0-9]/g, "");
  if (!t) return values.slice(0, SUGG_MAX);
  var start = [],
    inside = [];
  values.forEach(function (v) {
    var l = v.toLowerCase(),
      lk = l.replace(/[^a-z0-9]/g, "");
    if (l === t) return;
    var i = l.indexOf(t);
    if (i === 0 || (i > 0 && /[^a-z0-9]/.test(l.charAt(i - 1)))) start.push(v);
    else if (i > 0) inside.push(v);
    else if (tk && lk.indexOf(tk) === 0) start.push(v);
    else if (tk && lk.indexOf(tk) > 0) inside.push(v);
  });
  return start.concat(inside).slice(0, SUGG_MAX);
}

/* Give a text box a suggestion list. source() returns the values; onPick(value) runs after one is tapped. */
function suggest(id, source, onPick) {
  var inp = $(id),
    box = document.createElement("div");
  box.className = "sugg";
  box.id = id + "Sugg";
  box.setAttribute("role", "listbox");
  box.hidden = true;
  inp.insertAdjacentElement("afterend", box);
  inp.setAttribute("role", "combobox");
  inp.setAttribute("aria-autocomplete", "list");
  inp.setAttribute("aria-controls", box.id);
  inp.setAttribute("aria-expanded", "false");
  inp.removeAttribute("list");

  function close() {
    box.hidden = true;
    inp.setAttribute("aria-expanded", "false");
  }
  function open() {
    var m = suggMatches(uniqVals(source()), inp.value);
    if (!m.length) {
      close();
      return;
    }
    box.innerHTML = m
      .map(function (v) {
        return '<button type="button" role="option" data-v="' + esc(v) + '">' + esc(v) + "</button>";
      })
      .join("");
    box.hidden = false;
    inp.setAttribute("aria-expanded", "true");
  }
  inp.addEventListener("focus", open);
  inp.addEventListener("input", open);
  inp.addEventListener("blur", function () {
    setTimeout(close, 150);
  });
  inp.addEventListener("keydown", function (e) {
    if (e.key === "Escape") close();
  });
  // keep the keyboard up while a suggestion is tapped
  box.addEventListener("pointerdown", function (e) {
    e.preventDefault();
  });
  box.addEventListener("click", function (e) {
    var b = e.target.closest("[data-v]");
    if (!b) return;
    inp.value = b.getAttribute("data-v");
    close();
    inp.dispatchEvent(new Event("input"));
    inp.dispatchEvent(new Event("change"));
    close();
    if (onPick) onPick(inp.value);
  });
}

/* ===== where it's used ===== */

/* Ammo */
suggest(
  "amName",
  function () {
    return pluck(byNewest(live(DB.stock)), "name").concat(pluck(byNewest(live(DB.log)), "ammoName"));
  },
  copyAmmoFrom,
);
suggest("amCal", function () {
  return pluck(live(DB.cals), "name").sort();
});
["bullet", "powder", "primer", "case", "batch"].forEach(function (k) {
  suggest("hl" + k.charAt(0).toUpperCase() + k.slice(1), function () {
    return pluck(byNewest(live(DB.stock)), k);
  });
});
suggest("amNote", function () {
  return pluck(byNewest(live(DB.stockEv)), "note").filter(function (n) {
    return n !== "Counted";
  });
});
/* Picking the name of ammo you already have, on new ammo: fill the boxes still empty from it (not the batch). */
function copyAmmoFrom(name) {
  if (!amIsNew) return;
  var src = byNewest(live(DB.stock)).filter(function (s) {
    return s.id !== AM.id && String(s.name).trim().toLowerCase() === name.toLowerCase();
  })[0];
  if (!src) return;
  var n = 0;
  var sc = calOf(src);
  if (sc && !$("amCal").value.trim()) {
    $("amCal").value = sc.name;
    n++;
  }
  if (src.type === "home" && AM.type !== "home") {
    AM.type = "home";
    AM.lenU = src.lenU || AM.lenU;
    n++;
  }
  HL_FIELDS.forEach(function (k) {
    if (k === "batch") return;
    var el = $("hl" + k.charAt(0).toUpperCase() + k.slice(1));
    if (src[k] && !el.value.trim()) {
      el.value = src[k];
      n++;
    }
  });
  paintAmmoCal();
  paintAmmoEd();
  if (n) toast("Filled in from your " + src.name);
}

/* Rifle */
suggest("reGun", function () {
  return pluck(byNewest(live(DB.profiles)), "gun");
});
suggest("reLoad", function () {
  return pluck(byNewest(live(DB.profiles)), "load").concat(pluck(byNewest(live(DB.stock)), "name"));
});

/* Chrono */
suggest("chNote", function () {
  return pluck(byNewest(live(DB.chrono)), "note").concat(pluck(byNewest(live(DB.stock)), "name"));
});

/* Log */
suggest("lePlace", function () {
  return pluck(
    live(DB.log).sort(function (a, b) {
      return a.when < b.when ? 1 : -1;
    }),
    "place",
  );
});
