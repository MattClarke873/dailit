/* Dial it: the three designs (Settings > Design).
   orig = turret dials, then the results screen.
   a = Field instrument: clicks update as you type, with − and + buttons.
   b = Range card: the dope card on the Dial; tap a range to dial it. */
"use strict";

var LOOKS = ["orig", "a", "b"],
  MISS_OPEN = false; // A and B hide "Where did it hit?" until Fix a miss is pressed

function lookNow() {
  return LOOKS.indexOf(L.look) >= 0 ? L.look : "orig";
}

/* Settings: pick a design */
function paintLookPick() {
  document.querySelectorAll("#lookPick [data-look]").forEach(function (b) {
    b.setAttribute("aria-checked", String(b.getAttribute("data-look") === lookNow()));
  });
}
$("lookPick").addEventListener("click", function (e) {
  var b = e.target.closest("[data-look]");
  if (!b) return;
  L.look = b.getAttribute("data-look");
  MISS_OPEN = false;
  saveL();
  applyTheme();
  paintLookPick();
  toast(b.querySelector(".n").textContent + " design");
});

/* "Or hold 4.8 MIL high, 1.4 MIL right" */
function holdWords(eA, wA, sys) {
  var e = Math.abs(eA) < 0.005 ? "" : fmt(Math.abs(eA), 1) + " " + sys + " " + (eA > 0 ? "high" : "low"),
    w = Math.abs(wA) < 0.005 ? "" : fmt(Math.abs(wA), 1) + " " + sys + " " + (wA > 0 ? "right" : "left");
  return e || w ? "Or hold " + [e, w].filter(Boolean).join(", ") : "Hold on the crosshair";
}
function machWords(m) {
  return "Mach " + fmt(m, 2) + (m < TRANSONIC ? ", near sound" : "");
}

/* What the Dial shows for the chosen design. Called from paintDial. */
function paintLook() {
  var lk = lookNow(),
    miss = num(L.missV) > 0 || num(L.missH) > 0;
  $("readout").hidden = lk !== "a";
  $("rcard").hidden = lk !== "b";
  $("dialActs").hidden = lk !== "a";
  $("missBox").hidden = lk !== "orig" && !MISS_OPEN && !miss;
  $("fixMiss").setAttribute("aria-expanded", String(!$("missBox").hidden));
  $("fixMiss").textContent = $("missBox").hidden ? "Fix a miss" : "Hide the miss";
  paintLive();
}

/* Recompute clicks on every change (A: the readout, B: the card). */
function paintLive() {
  var lk = lookNow();
  if (lk === "a") paintReadout();
  else if (lk === "b") renderRangeCard();
}

function paintReadout() {
  var ok = !$("go").disabled,
    R = ok ? compute() : null;
  if (!R || !R.s.at) {
    $("roEk").textContent = "Elevation";
    $("roWk").textContent = "Windage";
    $("roE").textContent = $("roW").textContent = "–";
    $("roEx").textContent = $("roWx").textContent = "";
    $("roHold").textContent = R ? "Out of range for this load" : "Fix the box marked below";
    $("roMach").textContent = "";
    return;
  }
  var p = R.p,
    sys = p.sys,
    clk = clickOf(p, sys),
    eA = inSys(R.s.hold, sys),
    wA = inSys(R.s.wind, sys),
    eC = Math.round(eA / clk),
    wC = Math.round(wA / clk);
  $("roEk").textContent = "Elevation" + (eC ? (eC > 0 ? ", up" : ", down") : "");
  $("roWk").textContent = "Windage" + (wC ? (wC > 0 ? ", right" : ", left") : "");
  $("roE").textContent = Math.abs(eC);
  $("roW").textContent = Math.abs(wC);
  $("roEx").textContent = (Math.abs(eC) === 1 ? "click, " : "clicks, ") + fmt(Math.abs(eA), 2) + " " + sys;
  $("roWx").textContent = (Math.abs(wC) === 1 ? "click, " : "clicks, ") + fmt(Math.abs(wA), 2) + " " + sys;
  $("roHold").textContent = holdWords(eA, wA, sys);
  $("roMach").textContent = machWords(R.s.at.mach);
  $("roMach").className = R.s.at.mach < TRANSONIC ? "warn" : "";
}

/* B: the card's ranges (from the Dope tab), in today's wind, angle and air. The range being dialled opens up. */
function renderRangeCard() {
  var p = prof(),
    c = L.card,
    sys = p.sys,
    clk = clickOf(p, sys),
    out = $("rcTable");
  if (profileProblem(p)) {
    out.innerHTML = '<p class="empty">Fix the rifle in the Kit tab first.</p>';
    return;
  }
  var fr = num(c.from),
    to = num(c.to),
    st = num(c.step),
    k = c.u === "yd" ? M_PER_YD : 1;
  if (!(fr > 0 && to >= fr && st > 0) || (to - fr) / st > 40 || to * k > 2000) {
    out.innerHTML = '<p class="empty">Set the card’s From, To and Every on the Dope tab.</p>';
    return;
  }
  var air = airNow(),
    b = ballistics(p, air),
    za = zeroAngle(b.v0, b.bc, b.table, b.sh, b.zm, air),
    w = windParts(),
    an = num(L.ang),
    inc = Math.abs(an) <= 60 ? (an * Math.PI) / 180 || 0 : 0,
    su = p.mvU === "fps" ? MS_PER_FPS : 1,
    sUnit = p.mvU === "fps" ? "fps" : "m/s",
    windy = w.ms > 0,
    trans = false;
  function at(dm) {
    return solve(p, dm, { air: air, za: za, wx: w.wx, wz: w.wz, inc: inc });
  }
  function cells(label, s, slow) {
    if (!s.at) return '<span class="r">' + label + '</span><span class="oor">Out of range</span>';
    var hA = inSys(s.hold, sys),
      wA = inSys(s.wind, sys),
      cl = Math.round(hA / clk);
    return (
      '<span class="r">' +
      label +
      (slow ? "*" : "") +
      "</span><span>" +
      sgn(hA, 1) +
      "</span><span>" +
      (cl > 0 ? "U" : cl < 0 ? "D" : "") +
      Math.abs(cl) +
      "</span><span>" +
      (Math.abs(wA) < 0.05 ? "0" : fmt(Math.abs(wA), 1) + (wA > 0 ? " R" : " L")) +
      "</span>"
    );
  }
  function opened(label, s) {
    var slow = s.at && s.at.mach < TRANSONIC,
      h = '<div class="rc-sel' + (slow ? " trans" : "") + '"><div class="rc-row">' + cells(label, s, slow) + "</div>";
    if (s.at) {
      var hA = inSys(s.hold, sys),
        wA = inSys(s.wind, sys),
        eC = Math.round(hA / clk),
        wC = Math.round(wA / clk);
      h +=
        '<div class="rc-big"><span>' +
        (eC ? Math.abs(eC) + (eC > 0 ? " up" : " down") : "No elevation") +
        "</span><span>" +
        (wC ? Math.abs(wC) + (wC > 0 ? " right" : " left") : "No wind") +
        "</span></div>" +
        '<p class="rc-hold">' +
        esc(holdWords(hA, wA, sys)) +
        ". " +
        Math.round(s.at.v / su) +
        " " +
        sUnit +
        " at the target.</p>";
    }
    return (
      h +
      '<div class="rc-acts"><button type="button" class="ghost" data-act="fix">' +
      (!$("missBox").hidden ? "Hide the miss" : "Fix a miss") +
      '</button><button type="button" class="solid" data-act="log">Log this shot</button></div></div>'
    );
  }
  var d = num(L.dist),
    onCard = false,
    h =
      '<div class="rc" role="table" aria-label="Range card for ' +
      esc(p.name || "this rifle") +
      '"><div class="rc-row rc-h" role="row"><span>' +
      c.u +
      "</span><span>Up " +
      sys +
      "</span><span>Clicks</span><span>Wind " +
      sys +
      "</span></div>";
  for (var r = fr; r <= to + 1e-9; r += st) {
    var rr = round(r, 0),
      s = at(r * k),
      slow = s.at && s.at.mach < TRANSONIC;
    if (slow) trans = true;
    if (L.distU === c.u && Math.abs(d - r) < 1e-6) {
      onCard = true;
      h += opened(rr, s);
    } else
      h +=
        '<button type="button" class="rc-row' +
        (slow ? " trans" : "") +
        '" data-range="' +
        rr +
        '" aria-label="Dial for ' +
        rr +
        " " +
        c.u +
        '">' +
        cells(rr, s, slow) +
        "</button>";
  }
  h += "</div>";
  // the range being dialled when it isn't one of the card's rows
  var dm = d * (L.distU === "yd" ? M_PER_YD : 1);
  if (!onCard && d > 0 && dm <= 2000) {
    var so = at(dm);
    if (so.at && so.at.mach < TRANSONIC) trans = true;
    h +=
      '<div class="rc rc-other"><div class="rc-cap">Not on the card</div>' +
      opened(L.dist + " " + L.distU, so) +
      "</div>";
  }
  h += '<p class="hint">';
  if (trans) h += "* Near the speed of sound. Confirm with a shot. ";
  h +=
    (windy ? "Wind " + esc(windWords()) + ". " : "No wind set. ") +
    "Rows come from the card on the Dope tab. For another range, type it in Target at.</p>";
  out.innerHTML = h;
}
$("rcTable").addEventListener("click", function (e) {
  var r = e.target.closest("[data-range]"),
    a = e.target.closest("[data-act]");
  if (r) {
    L.dist = r.getAttribute("data-range");
    L.distU = L.card.u;
    saveL();
    paintDial();
  } else if (a) {
    if (a.getAttribute("data-act") === "fix") toggleMiss();
    else logFromDial();
  }
});

/* − and + buttons (Field instrument) */
var STEP = { dist: 25, ang: 1, windS: 1 };
document.querySelectorAll("[data-step]").forEach(function (b) {
  b.addEventListener("click", function () {
    var f = b.getAttribute("data-step"),
      v = num(L[f]),
      st = f === "windS" && L.windU === "ms" ? 0.5 : STEP[f];
    if (!isFinite(v)) v = 0;
    v = Math.round(v / st) * st + st * Number(b.getAttribute("data-d"));
    if (f === "ang") v = Math.max(-60, Math.min(60, v));
    else v = Math.max(0, v);
    L[f] = String(round(v, 1));
    saveL();
    $(f).value = L[f];
    paintDial();
  });
});

function toggleMiss() {
  MISS_OPEN = $("missBox").hidden;
  paintLook();
  if (MISS_OPEN) $("missBox").scrollIntoView({ block: "start", behavior: "smooth" });
}
$("fixMiss").addEventListener("click", toggleMiss);

/* Log this shot from the Dial: work out the shot (so the log gets the clicks), then open a new log entry. */
function logFromDial() {
  if (!check()) {
    toast("Fix the box marked first");
    return;
  }
  showResults();
  if (last && last.s && last.s.at) $("logShot").click();
}
$("logHere").addEventListener("click", logFromDial);
