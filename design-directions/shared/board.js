/* Board controller for the design-direction mockups.
   Builds the neutral chrome (direction switcher, screen tabs, viewport toggle,
   design-notes drawer) and exposes the small helpers every direction shares.
   Plain script, no modules, so it runs from file://. */
(function () {
  var DIRECTIONS = [
    { id: "01-signal", label: "Signal", note: "Dark, glanceable, answer first" },
    { id: "02-editorial", label: "Editorial", note: "Light, calm, read it like weather" },
    { id: "03-radar", label: "Radar", note: "Map first, spatial" },
    { id: "04-tempo", label: "Tempo", note: "Bold, plan the session" },
  ];

  var SCREEN_ORDER = ["home", "gyms", "detail", "account", "admin"];

  var params = new URLSearchParams(location.search);
  var body = document.body;
  var bare = params.get("bare") === "1";
  var root = body.getAttribute("data-root") || ".";
  var currentDirection = body.getAttribute("data-direction") || "";
  var canvas = document.querySelector(".rvb-canvas");
  var screens = Array.prototype.slice.call(document.querySelectorAll(".rvb-screen[data-screen]"));
  var notesSource = document.getElementById("rvb-notes");

  var state = {
    screen: "home",
    vp: "desktop",
    notes: false,
  };

  /* ---------------------------------------------------------------- helpers */

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /** One crowd vocabulary for every direction, matching the app's thresholds. */
  function crowd(percentage) {
    var p = Number(percentage) || 0;
    if (p < 30) return { key: "quiet", label: "Quiet" };
    if (p <= 70) return { key: "moderate", label: "Moderate" };
    return { key: "busy", label: "Busy" };
  }

  var fmt = {
    num: function (n) {
      return typeof n === "number" ? new Intl.NumberFormat("en-AU").format(Math.round(n)) : "–";
    },
    pct: function (n) {
      return typeof n === "number" ? Math.round(n) + "%" : "–";
    },
    rel: function (minutes) {
      if (minutes < 1) return "just now";
      if (minutes < 60) return minutes + " min ago";
      var hours = Math.floor(minutes / 60);
      if (hours < 24) return hours + (hours === 1 ? " hr ago" : " hrs ago");
      var days = Math.floor(hours / 24);
      return days === 1 ? "yesterday" : days + " days ago";
    },
    km: function (n) {
      return (Math.round(n * 10) / 10).toFixed(1) + " km";
    },
  };

  /* ------------------------------------------------------------------ chrome */

  function el(tag, attrs, html) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "class") node.className = attrs[k];
        else node.setAttribute(k, attrs[k]);
      });
    }
    if (html != null) node.innerHTML = html;
    return node;
  }

  function buildChrome() {
    var chrome = el("header", { class: "rvb-chrome" });

    var brand = el("a", { class: "rvb-brand", href: root + "/index.html" });
    brand.innerHTML = "Revo Tracker <span>design directions</span>";
    chrome.appendChild(brand);

    var dirGroup = el("div", { class: "rvb-group", role: "navigation", "aria-label": "Design direction" });
    DIRECTIONS.forEach(function (d) {
      var a = el("a", {
        class: "rvb-btn",
        href: root + "/" + d.id + "/index.html",
        title: d.note,
        "data-dir": d.id,
      });
      a.innerHTML = d.label;
      if (d.id === currentDirection) a.setAttribute("aria-current", "true");
      dirGroup.appendChild(a);
    });
    chrome.appendChild(dirGroup);

    var screenGroup = el("div", { class: "rvb-group", role: "tablist", "aria-label": "Screen" });
    screens.forEach(function (s) {
      var b = el("button", {
        class: "rvb-btn",
        type: "button",
        role: "tab",
        "data-screen-btn": s.getAttribute("data-screen"),
      });
      b.textContent = s.getAttribute("data-label") || s.getAttribute("data-screen");
      b.addEventListener("click", function () {
        setScreen(s.getAttribute("data-screen"), true);
      });
      screenGroup.appendChild(b);
    });
    chrome.appendChild(screenGroup);

    chrome.appendChild(el("div", { class: "rvb-spacer" }));

    var vpGroup = el("div", { class: "rvb-group", role: "group", "aria-label": "Viewport" });
    [
      { id: "desktop", label: "Desktop", icon: "monitor" },
      { id: "mobile", label: "Mobile", icon: "smartphone" },
    ].forEach(function (v) {
      var b = el("button", { class: "rvb-btn", type: "button", "data-vp-btn": v.id, title: v.label + " view" });
      b.innerHTML = window.revoIcon(v.icon, { size: 15 }) + "<span>" + v.label + "</span>";
      b.addEventListener("click", function () {
        setViewport(v.id, true);
      });
      vpGroup.appendChild(b);
    });
    chrome.appendChild(vpGroup);

    if (notesSource) {
      var notesBtn = el("button", { class: "rvb-btn", type: "button", "data-notes-btn": "1", title: "Design notes" });
      notesBtn.innerHTML = window.revoIcon("info", { size: 15 }) + "<span>Notes</span>";
      notesBtn.addEventListener("click", function () {
        toggleNotes();
      });
      chrome.appendChild(notesBtn);
    }

    chrome.appendChild(
      el("div", { class: "rvb-badge", title: "No network calls. Frozen snapshot." }, '<i></i>Static data')
    );

    body.insertBefore(chrome, body.firstChild);
    if (!bare) document.documentElement.classList.add("rvb-has-chrome");

    var hint = el("div", { class: "rvb-hint" });
    hint.innerHTML =
      "<span>Every direction uses the same frozen snapshot, so only the design differs.</span>" +
      "<span>Switch screens with the tabs, flip to Mobile to test the narrow layout, and use Notes for the rationale.</span>";
    var stage = document.querySelector(".rvb-stage");
    if (stage && stage.parentNode) stage.parentNode.insertBefore(hint, stage.nextSibling);
  }

  function buildNotes() {
    if (!notesSource) return;
    var drawer = el("aside", { class: "rvb-notes", "data-open": "0", "aria-label": "Design notes" });
    var close = el("button", { class: "rvb-btn rvb-close", type: "button", "aria-label": "Close notes" });
    close.innerHTML = window.revoIcon("x", { size: 15 });
    close.addEventListener("click", function () {
      toggleNotes(false);
    });
    drawer.appendChild(close);
    notesSource.removeAttribute("hidden");
    drawer.appendChild(notesSource);
    body.appendChild(drawer);
    notesSource._drawer = drawer;
  }

  function toggleNotes(force) {
    state.notes = typeof force === "boolean" ? force : !state.notes;
    var drawer = document.querySelector(".rvb-notes");
    if (drawer) drawer.setAttribute("data-open", state.notes ? "1" : "0");
    var btn = document.querySelector("[data-notes-btn]");
    if (btn) btn.setAttribute("aria-pressed", state.notes ? "true" : "false");
  }

  /* ------------------------------------------------------------------ screens */

  function setScreen(name, push) {
    if (!screens.length) return;
    var known = screens.some(function (s) {
      return s.getAttribute("data-screen") === name;
    });
    if (!known) name = screens[0].getAttribute("data-screen");
    state.screen = name;

    screens.forEach(function (s) {
      var active = s.getAttribute("data-screen") === name;
      s.hidden = !active;
      s.setAttribute("data-active", active ? "1" : "0");
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-screen-btn]"), function (b) {
      b.setAttribute("aria-current", b.getAttribute("data-screen-btn") === name ? "true" : "false");
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-dir]"), function (a) {
      var href = a.getAttribute("href").split("#")[0];
      a.setAttribute("href", href + "#" + name);
    });

    if (push) {
      try {
        history.replaceState(null, "", "#" + name);
      } catch (e) {
        /* file:// in some browsers disallows replaceState; hash is optional */
      }
    }
    if (canvas) canvas.scrollTop = 0;
    window.dispatchEvent(new CustomEvent("rvb:screen", { detail: { screen: name } }));
  }

  function setViewport(mode, persist) {
    state.vp = mode === "mobile" ? "mobile" : "desktop";
    body.setAttribute("data-vp", state.vp);
    Array.prototype.forEach.call(document.querySelectorAll("[data-vp-btn]"), function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-vp-btn") === state.vp ? "true" : "false");
    });
    if (persist) {
      try {
        localStorage.setItem("revo-design-vp", state.vp);
      } catch (e) {
        /* ignore */
      }
    }
    window.dispatchEvent(new CustomEvent("rvb:viewport", { detail: { vp: state.vp } }));
  }

  /* ------------------------------------------------------------------ resize */

  var resizeCallbacks = [];
  var resizeFrame = null;

  function fireResize() {
    resizeFrame = null;
    var width = canvas ? canvas.clientWidth : window.innerWidth;
    resizeCallbacks.forEach(function (cb) {
      try {
        cb(width);
      } catch (err) {
        console.error(err);
      }
    });
    window.dispatchEvent(new CustomEvent("rvb:resize", { detail: { width: width } }));
  }

  function onResize(cb) {
    resizeCallbacks.push(cb);
    cb(canvas ? canvas.clientWidth : window.innerWidth);
  }

  function scheduleResize() {
    if (resizeFrame) return;
    resizeFrame = requestAnimationFrame(fireResize);
  }

  /* -------------------------------------------------------------------- init */

  function init() {
    if (bare) body.setAttribute("data-bare", "1");
    buildChrome();
    buildNotes();

    var stored = null;
    try {
      stored = localStorage.getItem("revo-design-vp");
    } catch (e) {
      /* ignore */
    }
    setViewport(params.get("vp") || stored || "desktop", false);

    var hash = (location.hash || "").replace("#", "");
    var wanted = params.get("screen") || hash || (screens[0] && screens[0].getAttribute("data-screen"));
    setScreen(wanted, false);

    window.addEventListener("hashchange", function () {
      setScreen((location.hash || "").replace("#", ""), false);
    });

    if (window.ResizeObserver && canvas) {
      new ResizeObserver(scheduleResize).observe(canvas);
    }
    window.addEventListener("resize", scheduleResize);
    scheduleResize();
  }

  window.RevoBoard = {
    init: init,
    setScreen: setScreen,
    setViewport: setViewport,
    onResize: onResize,
    toggleNotes: toggleNotes,
    crowd: crowd,
    fmt: fmt,
    esc: esc,
    icon: function (name, opts) {
      return window.revoIcon(name, opts);
    },
    data: window.REVO_DATA,
    directions: DIRECTIONS,
    state: state,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
