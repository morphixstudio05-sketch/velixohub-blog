// Star rating and review box for tool pages. Shows nothing if the ratings service is not reachable.
(() => {
  const root = document.getElementById("ratings");
  if (!root) return;
  const tool = location.pathname.split("/").pop().replace(/\.html$/, "");
  const api = "/api/ratings/" + tool;
  const key = "vh-rated-" + tool;
  const remembered = () => { try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; } };
  const remember = (n) => { try { localStorage.setItem(key, n); } catch { /* private mode */ } };

  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids);
    return n;
  };
  const css = `
#ratings{font-size:16px}
#ratings h2{font-size:19px;margin:0}
#ratings h3{font-size:16px;margin:18px 0 0}
#ratings .rt-sum{margin:4px 0 0;color:var(--mut)}
#ratings .rt-sum b{color:var(--ink)}
#ratings fieldset{border:0;padding:0;margin:10px 0 0;min-width:0}
#ratings legend{padding:0;font-size:14px;font-weight:600}
#ratings .rt-pick{display:inline-flex;margin:2px 0 0 -6px}
#ratings .rt-pick input{position:absolute;opacity:0;width:1px;height:1px}
#ratings .rt-pick label{font-size:34px;line-height:1;padding:5px 6px;cursor:pointer;color:var(--mut)}
#ratings .rt-pick label::before{content:"\\2606"}
#ratings .rt-pick input:checked+label,#ratings .rt-pick label:has(~input:checked),#ratings .rt-pick label:hover,#ratings .rt-pick label:has(~label:hover){color:var(--ac)}
#ratings .rt-pick input:checked+label::before,#ratings .rt-pick label:has(~input:checked)::before,#ratings .rt-pick label:hover::before,#ratings .rt-pick label:has(~label:hover)::before{content:"\\2605"}
#ratings .rt-pick input:focus-visible+label{outline:2px solid var(--ac);outline-offset:-2px;border-radius:8px}
#ratings .rt-more label{display:block;font-size:14px;font-weight:600;margin:12px 0 6px}
#ratings .rt-small{font-size:14px;color:var(--mut);margin:8px 0 0}
#ratings .rt-msg{margin:12px 0 0;font-weight:600}
#ratings .rt-msg:empty{display:none}
#ratings .rt-trap{position:absolute;left:-9999px}
#ratings .rt-list{list-style:none;margin:0;padding:0}
#ratings .rt-list li{padding:10px 0}
#ratings .rt-list li+li{border-top:1px solid var(--line)}
#ratings .rt-list li:last-child{padding-bottom:0}
#ratings .rt-list p{margin:4px 0 0;overflow-wrap:anywhere}
#ratings .rt-stars{color:var(--ac);letter-spacing:1px}
#ratings .rt-when{color:var(--mut);font-size:14px;margin-left:8px}
@media print{#ratings{display:none!important}}`;

  const stars = (n) => {
    const s = el("span", { className: "rt-stars", textContent: "★".repeat(n) + "☆".repeat(5 - n) });
    s.setAttribute("role", "img");
    s.setAttribute("aria-label", n + " out of 5 stars");
    return s;
  };
  const monthName = (m) => new Date(m + "-15T12:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

  const sum = el("p", { className: "rt-sum" });
  const list = el("ul", { className: "rt-list" });
  const listTitle = el("h3", { textContent: "Latest reviews" });
  const msg = el("p", { className: "rt-msg", tabIndex: -1 });
  msg.setAttribute("role", "status");
  const slot = el("div");

  function show(d) {
    sum.replaceChildren();
    if (d.count) sum.append(el("b", { textContent: d.average.toFixed(1) + " out of 5" }), ` from ${d.count} visitor rating${d.count === 1 ? "" : "s"}`);
    else sum.append("No ratings yet. Yours would be the first.");
    list.replaceChildren(...d.reviews.map((r) => el("li", {}, stars(r.stars), el("span", { className: "rt-when", textContent: monthName(r.month) }), el("p", { textContent: r.text }))));
    list.hidden = listTitle.hidden = !d.reviews.length;
  }

  function form() {
    const pick = el("div", { className: "rt-pick" });
    for (let n = 1; n <= 5; n++) {
      const input = el("input", { type: "radio", name: "rt-stars", id: "rt-" + n, value: n });
      const label = el("label", { htmlFor: "rt-" + n, title: n + (n === 1 ? " star" : " stars") });
      label.setAttribute("aria-label", n + (n === 1 ? " star" : " stars"));
      pick.append(input, label);
    }
    const text = el("textarea", { id: "rt-text", rows: 3, maxLength: 500 });
    const trap = el("input", { type: "text", name: "leave_blank", tabIndex: -1, autocomplete: "off" });
    const trapBox = el("div", { className: "rt-trap" }, trap);
    trapBox.setAttribute("aria-hidden", "true");
    const send = el("button", { type: "submit", className: "btn2", textContent: "Send rating" });
    const more = el("div", { className: "rt-more", hidden: true },
      el("label", { htmlFor: "rt-text", textContent: "Write a review (optional)" }), text,
      el("p", { className: "rt-small", textContent: "We read reviews before they appear and leave out only spam, abuse and personal details. We publish good and bad opinions alike. Please leave out names, links and contact details." }),
      el("p", { className: "rt-small" }, "Only your stars and review are sent, never what you typed in the tool. ", el("a", { href: "privacy.html#ratings", textContent: "Privacy" })),
      trapBox, send);
    const f = el("form", {}, el("fieldset", {}, el("legend", { textContent: "Your rating" }), pick), more);
    pick.addEventListener("change", () => { more.hidden = false; });
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const chosen = pick.querySelector("input:checked");
      if (!chosen) return;
      send.disabled = true;
      msg.textContent = "Sending...";
      try {
        const res = await fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stars: Number(chosen.value), review: text.value, leave_blank: trap.value }) });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error);
        remember(chosen.value);
        done(Number(chosen.value));
        msg.textContent = d.review_pending ? "Thank you. Your stars are counted. We will read your review before it can appear here." : "Thank you. Your rating is counted.";
        show(d);
        msg.focus();
      } catch (err) {
        msg.textContent = err instanceof TypeError || err instanceof SyntaxError || !err.message ? "Your rating was not sent. Please try again." : err.message;
        send.disabled = false;
      }
    });
    return f;
  }
  function done(n) { slot.replaceChildren(el("p", { className: "rt-small" }, "You rated this tool ", stars(n))); }

  fetch(api).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => {
    document.head.append(el("style", { textContent: css }));
    show(d);
    const mine = remembered();
    if (mine >= 1 && mine <= 5) done(mine); else slot.replaceChildren(form());
    root.className = "tool"; // same box, fields and colors as the tool above
    root.append(el("h2", { textContent: "Rate this tool" }), sum, slot, msg, listTitle, list);
  }).catch(() => { root.remove(); });
})();
