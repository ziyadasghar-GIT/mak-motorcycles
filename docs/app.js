/* MAK Motorcycles — renders stock from bikes.json (written by the daily Drive sync). */
(() => {
  const app = document.getElementById("app");
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const pad = n => String(n).padStart(2, "0");
  let DATA = { bikes: [] }, CFG = {}, heroTimer = null, filter = "All";

  const fmtDate = d => d ? new Date(d + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";
  const price = b => (b.specs.find(s => s[0] === "Price") || [])[1];
  const nameParts = b => ({ make: b.make || "", model: b.model || b.title });
  const hasContact = () => ["phone", "whatsapp", "email"].some(k => (CFG[k] || "").trim());
  const waNum = n => (n || "").replace(/[^\d]/g, "").replace(/^0/, "44");

  function enquireButtons(b) {
    if (!hasContact()) return "";
    const msg = encodeURIComponent(`Hi, I'm interested in the ${b.title} on your website.`);
    let h = "";
    if (CFG.whatsapp) h += `<a class="btn red" href="https://wa.me/${waNum(CFG.whatsapp)}?text=${msg}" target="_blank" rel="noopener">WhatsApp <span class="arr">→</span></a>`;
    if (CFG.phone) h += `<a class="btn" href="tel:${esc(CFG.phone.replace(/\s/g, ""))}">Call ${esc(CFG.phone)}</a>`;
    if (CFG.email) h += `<a class="btn ghost" href="mailto:${esc(CFG.email)}?subject=${encodeURIComponent(b.title)}&body=${msg}">Email</a>`;
    return `<div class="enq">${h}</div>`;
  }

  function card(b, i) {
    const { make, model } = nameParts(b), p = price(b), c = b.photos[0];
    const chips = [p ? `<span class="price">${esc(p)}</span>` : "", ...b.specs.filter(s => s[0] !== "Price").slice(0, 3).map(s => `<span>${esc(s[1])}</span>`)].join("");
    return `<a class="card${b.sold ? " sold" : ""}" href="#/bike/${b.slug}" style="animation-delay:${i * 70}ms">
      ${b.sold ? `<span class="stamp">Sold</span>` : ""}
      <div class="card-img"><img src="${c.thumb}" alt="${esc(b.title)}" loading="lazy" width="720" height="540"><span class="n">${pad(b.photos.length)} photos</span></div>
      <div class="card-body">
        ${b.year ? `<span class="yr">${esc(b.year)}</span>` : ""}
        <h3><small>${esc(make)}</small>${esc(model)}</h3>
        ${chips ? `<div class="specs">${chips}</div>` : ""}
        <div class="card-foot"><span>View bike</span><span class="arr">→</span></div>
      </div></a>`;
  }

  function stockGrid() {
    const list = DATA.bikes.filter(b => filter === "All" || b.make === filter);
    return list.length ? list.map(card).join("") : `<p class="empty">No bikes in stock right now. Check back soon.</p>`;
  }

  function renderHome(scrollToStock) {
    const live = DATA.bikes.filter(b => !b.sold);
    const feat = live.length ? live : DATA.bikes;
    const makes = [...new Set(DATA.bikes.map(b => b.make).filter(Boolean))];
    const tick = (makes.length ? makes : ["MAK", "Motorcycles"]);
    const tickRow = Array(Math.max(2, Math.ceil(8 / tick.length))).fill(tick).flat();
    app.innerHTML = `
      <section class="hero"><div class="hero-grid">
        <div class="hero-copy">
          <h1>Your next<br><span class="ghost">ride is</span><br>in stock<em>.</em></h1>
          <p class="hero-sub">Used motorcycles and scooters, photographed in full so you can see exactly what you're getting.</p>
          <div class="hero-cta">
            <a class="btn" href="#/stock">Browse stock <span class="arr">→</span></a>
            <span class="count"><span class="dot"></span><b>${pad(live.length)}</b> ${live.length === 1 ? "bike" : "bikes"} available</span>
          </div>
        </div>
        ${feat.length ? `<a class="hero-visual" id="hero-visual" href="#/bike/${feat[0].slug}">
          <img id="hero-img" src="${feat[0].photos[0].src}" alt="${esc(feat[0].title)}">
          ${feat.length > 1 ? `<div class="hero-dots">${feat.map((_, i) => `<button data-i="${i}" class="${i ? "" : "on"}" aria-label="Show bike ${i + 1}"></button>`).join("")}</div>` : ""}
          <div class="hero-tag"><div>${feat[0].year ? `<span class="y" id="hero-y">${esc(feat[0].year)}</span>` : `<span class="y" id="hero-y" hidden></span>`}<h2 id="hero-t">${esc(nameParts(feat[0]).make)}<br>${esc(nameParts(feat[0]).model)}</h2></div><span class="go">View bike →</span></div>
        </a>` : `<div class="hero-visual"></div>`}
      </div></section>
      <div class="ticker" aria-hidden="true"><div class="ticker-track">${[...tickRow, ...tickRow].map(m => `<span>${esc(m)}</span>`).join("")}</div></div>
      <section class="stock" id="stock"><div class="wrap">
        <div class="stock-head">
          <h2>In stock<sup>${pad(live.length)}</sup></h2>
          ${makes.length > 1 ? `<div class="filters">${["All", ...makes].map(m => `<button class="chip${m === filter ? " on" : ""}" data-make="${esc(m)}">${esc(m)}</button>`).join("")}</div>` : ""}
        </div>
        <div class="grid" id="grid">${stockGrid()}</div>
      </div></section>`;
    app.querySelectorAll(".chip").forEach(c => c.onclick = () => {
      filter = c.dataset.make;
      app.querySelectorAll(".chip").forEach(x => x.classList.toggle("on", x === c));
      document.getElementById("grid").innerHTML = stockGrid();
    });
    startHero(feat);
    if (scrollToStock) requestAnimationFrame(() => document.getElementById("stock").scrollIntoView());
    else window.scrollTo(0, 0);
  }

  function startHero(feat) {
    clearInterval(heroTimer);
    if (feat.length < 2) return;
    let i = 0;
    const img = document.getElementById("hero-img"), vis = document.getElementById("hero-visual");
    feat.forEach(b => { const p = new Image(); p.src = b.photos[0].src; });
    const show = n => {
      i = (n + feat.length) % feat.length; const b = feat[i], np = nameParts(b);
      img.style.opacity = 0;
      setTimeout(() => {
        img.src = b.photos[0].src; img.alt = b.title; img.style.opacity = 1;
        vis.href = `#/bike/${b.slug}`;
        const y = document.getElementById("hero-y"); y.textContent = b.year || ""; y.hidden = !b.year;
        document.getElementById("hero-t").innerHTML = `${esc(np.make)}<br>${esc(np.model)}`;
      }, 250);
      vis.querySelectorAll(".hero-dots button").forEach((d, k) => d.classList.toggle("on", k === i));
    };
    vis.querySelectorAll(".hero-dots button").forEach(d => d.onclick = e => { e.preventDefault(); show(+d.dataset.i); restart(); });
    const restart = () => { clearInterval(heroTimer); heroTimer = setInterval(() => show(i + 1), 6000); };
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) restart();
  }

  function renderBike(slug) {
    clearInterval(heroTimer);
    const b = DATA.bikes.find(x => x.slug === slug);
    if (!b) { location.hash = "#/stock"; return; }
    const { make, model } = nameParts(b), p = price(b);
    const specs = [...(p ? [["Price", p]] : []), ...b.specs.filter(s => s[0] !== "Price")];
    const others = DATA.bikes.filter(x => x.slug !== slug && !x.sold).slice(0, 3);
    document.title = `${b.title} | MAK Motorcycles`;
    app.innerHTML = `
      <section class="detail"><div class="wrap">
        <a class="back" href="#/stock">← All stock</a>
        <div class="detail-grid">
          <div class="gallery" id="gal">
            <button class="fs-close" aria-label="Close full screen">✕</button>
            <div class="stage" id="stage">
              <img id="main" src="${b.photos[0].src}" alt="${esc(b.title)} photo 1">
              ${b.photos.length > 1 ? `<button class="nav-btn prev" aria-label="Previous photo">←</button><button class="nav-btn next" aria-label="Next photo">→</button>` : ""}
              <span class="ctr" id="ctr">01 / ${pad(b.photos.length)}</span>
            </div>
            <div class="thumbs" id="thumbs">${b.photos.map((ph, i) => `<button data-i="${i}" class="${i ? "" : "on"}" aria-label="Photo ${i + 1}"><img src="${ph.thumb}" alt="" loading="lazy"></button>`).join("")}</div>
          </div>
          <aside class="info">
            ${b.year ? `<span class="yr">${esc(b.year)}</span>` : ""}
            <h1><small>${esc(make)}</small>${esc(model)}</h1>
            ${b.sold ? `<div class="sold-banner">This bike has been sold</div>` : ""}
            ${specs.length ? `<dl class="spec-table">${specs.map(s => `<div class="${s[0] === "Price" ? "price" : ""}"><dt>${esc(s[0])}</dt><dd>${esc(s[1])}</dd></div>`).join("")}</dl>` : ""}
            ${b.description.length ? `<div class="desc">${b.description.map(t => `<p>${esc(t)}</p>`).join("")}</div>` : ""}
            ${b.sold ? "" : enquireButtons(b)}
          </aside>
        </div>
      </div></section>
      ${others.length ? `<section class="more"><div class="wrap"><div class="rule"><span>More in stock</span></div><div class="grid">${others.map(card).join("")}</div></div></section>` : ""}`;
    window.scrollTo(0, 0);
    gallery(b);
  }

  function gallery(b) {
    let i = 0;
    const gal = document.getElementById("gal"), main = document.getElementById("main"), ctr = document.getElementById("ctr"), th = document.getElementById("thumbs");
    const go = n => {
      i = (n + b.photos.length) % b.photos.length;
      main.style.opacity = .35;
      const im = new Image(); im.src = b.photos[i].src;
      im.onload = im.onerror = () => { main.src = im.src; main.alt = `${b.title} photo ${i + 1}`; main.style.opacity = 1; };
      ctr.textContent = `${pad(i + 1)} / ${pad(b.photos.length)}`;
      th.querySelectorAll("button").forEach((t, k) => t.classList.toggle("on", k === i));
      const on = th.children[i]; th.scrollTo({ left: on.offsetLeft - th.clientWidth / 2 + on.clientWidth / 2, behavior: "smooth" });
      const nx = new Image(); nx.src = b.photos[(i + 1) % b.photos.length].src;
    };
    gal.querySelector(".prev")?.addEventListener("click", e => { e.stopPropagation(); go(i - 1); });
    gal.querySelector(".next")?.addEventListener("click", e => { e.stopPropagation(); go(i + 1); });
    th.querySelectorAll("button").forEach(t => t.onclick = () => go(+t.dataset.i));
    const fs = on => { gal.classList.toggle("fs", on); document.body.style.overflow = on ? "hidden" : ""; };
    document.getElementById("stage").onclick = () => fs(!gal.classList.contains("fs"));
    gal.querySelector(".fs-close").onclick = () => fs(false);
    document.onkeydown = e => {
      if (!document.getElementById("gal")) return;
      if (e.key === "ArrowLeft") go(i - 1);
      if (e.key === "ArrowRight") go(i + 1);
      if (e.key === "Escape") fs(false);
    };
    let x0 = null;
    const st = document.getElementById("stage");
    st.addEventListener("touchstart", e => x0 = e.touches[0].clientX, { passive: true });
    st.addEventListener("touchend", e => {
      if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 40) { go(dx < 0 ? i + 1 : i - 1); st.dataset.swiped = 1; setTimeout(() => delete st.dataset.swiped, 50); }
    });
    st.addEventListener("click", e => { if (st.dataset.swiped) e.stopImmediatePropagation(); }, true);
  }

  const IG_ICON = '<svg class="ig" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>';

  function contactItems() {
    const it = [];
    if (CFG.phone) it.push(`<a href="tel:${esc(CFG.phone.replace(/\s/g, ""))}"><span class="mono">Call</span><strong>${esc(CFG.phone)}</strong></a>`);
    if (CFG.whatsapp) it.push(`<a href="https://wa.me/${waNum(CFG.whatsapp)}" target="_blank" rel="noopener"><span class="mono">WhatsApp</span><strong>${esc(CFG.whatsapp)}</strong></a>`);
    if (CFG.email) it.push(`<a href="mailto:${esc(CFG.email)}"><span class="mono">Email</span><strong>${esc(CFG.email)}</strong></a>`);
    if (CFG.address) it.push(`<a href="https://maps.google.com/?q=${encodeURIComponent(CFG.address)}" target="_blank" rel="noopener"><span class="mono">Find us</span><strong>${esc(CFG.address)}</strong></a>`);
    if (CFG.hours) it.push(`<div><span class="mono">Opening hours</span><strong>${esc(CFG.hours)}</strong></div>`);
    if (CFG.instagram) it.push(`<a href="${esc(CFG.instagram)}" target="_blank" rel="noopener"><span class="mono">${IG_ICON} Instagram</span><strong>@makmotorcycles</strong></a>`);
    if (CFG.facebook) it.push(`<a href="${esc(CFG.facebook)}" target="_blank" rel="noopener"><span class="mono">Facebook</span><strong>Follow</strong></a>`);
    return it;
  }

  function contactForm() {
    return `<form class="cform" id="cform" novalidate>
      <h2 class="cform-h">Send us a message</h2>
      <div class="cform-row">
        <label>Name<input name="name" required autocomplete="name"></label>
        <label>Email<input name="email" type="email" required autocomplete="email"></label>
        <label>Phone <em>(optional)</em><input name="phone" type="tel" autocomplete="tel"></label>
      </div>
      <label>Message<textarea name="message" rows="5" required></textarea></label>
      <input type="text" name="_honey" tabindex="-1" autocomplete="off" style="display:none">
      <div class="cform-foot"><button class="btn red" type="submit">Send message <span class="arr">→</span></button><span class="cform-msg" role="status"></span></div>
    </form>`;
  }

  function bindForm() {
    const f = document.getElementById("cform"), msg = f.querySelector(".cform-msg"), btn = f.querySelector("button");
    f.addEventListener("submit", async e => {
      e.preventDefault();
      if (!f.checkValidity()) { msg.className = "cform-msg err"; msg.textContent = "Please fill in your name, a valid email and a message."; return; }
      btn.disabled = true; msg.className = "cform-msg"; msg.textContent = "Sending…";
      const d = Object.fromEntries(new FormData(f));
      d._subject = "MAK Motorcycles website enquiry from " + d.name;
      d._replyto = d.email; d._template = "table"; d._captcha = "false";
      try {
        const r = await fetch("https://formsubmit.co/ajax/" + encodeURIComponent(CFG.email), { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(d) });
        const j = await r.json();
        if (!r.ok || String(j.success) !== "true") throw 0;
        f.reset(); msg.className = "cform-msg ok"; msg.textContent = "Thanks, message sent. We'll be in touch soon.";
      } catch (_) {
        msg.className = "cform-msg err"; msg.innerHTML = `Couldn't send. Please email <a href="mailto:${esc(CFG.email)}">${esc(CFG.email)}</a> instead.`;
      }
      btn.disabled = false;
    });
  }

  function renderContact() {
    clearInterval(heroTimer);
    const it = contactItems();
    if (!it.length) { location.hash = "#/"; return; }
    app.innerHTML = `<section class="contact"><div class="wrap"><div class="rule"><span>Get in touch</span></div><h1 class="page-h" style="margin-top:26px">Contact</h1><div class="contact-grid">${it.join("")}</div>${CFG.email ? contactForm() : ""}</div></section>`;
    if (CFG.email) bindForm();
    window.scrollTo(0, 0);
  }

  function route() {
    const h = location.hash.replace(/^#\/?/, "");
    document.title = "MAK Motorcycles | Used motorcycles & scooters for sale";
    document.querySelectorAll(".nav a").forEach(a => a.classList.toggle("on", a.getAttribute("href") === "#/" + h.split("/")[0]));
    if (h.startsWith("bike/")) renderBike(decodeURIComponent(h.slice(5)));
    else if (h === "contact") renderContact();
    else renderHome(h === "stock");
    app.focus({ preventScroll: true });
  }

  document.getElementById("yr").textContent = new Date().getFullYear();
  Promise.all([
    fetch("bikes.json", { cache: "no-cache" }).then(r => r.json()).catch(() => ({ bikes: [] })),
    fetch("config.json", { cache: "no-cache" }).then(r => r.json()).catch(() => ({})),
  ]).then(([d, c]) => {
    DATA = d; CFG = c;
    if (contactItems().length) document.querySelector(".nav-contact").hidden = false;
    document.getElementById("foot-contact").innerHTML = [CFG.phone && `<a href="tel:${esc(CFG.phone.replace(/\s/g, ""))}">${esc(CFG.phone)}</a>`, CFG.email && `<a href="mailto:${esc(CFG.email)}">${esc(CFG.email)}</a>`, CFG.address && `<span>${esc(CFG.address)}</span>`, CFG.instagram && `<a href="${esc(CFG.instagram)}" target="_blank" rel="noopener" aria-label="Instagram" class="foot-ig">${IG_ICON}<span>Instagram</span></a>`, CFG.facebook && `<a href="${esc(CFG.facebook)}" target="_blank" rel="noopener">Facebook</a>`].filter(Boolean).join("");
    window.addEventListener("hashchange", route);
    route();
  });
})();
