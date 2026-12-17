import { $, pad } from "../utils.js";
import { getSurahList, getAyatChunk, AYAT_PER_HALAMAN } from "../api.js";

const tpl = $("ayat-item");
const elList = $("ayat-list");
const elStatus = $("ayat-status");

// penanda di bawah daftar; saat terlihat, kelompok ayat berikutnya dimuat
const sentinel = document.createElement("div");
sentinel.className = "h-8";
elList.after(sentinel);

let reqId = 0;
let observer;
let state = null; // { nomor, total, last, next, loading }

/* ===== AUDIO PER AYAT ===== */
const AUTO_LANJUT = true; // true: selesai satu ayat, lanjut otomatis ke ayat berikutnya
const audio = new Audio(); // satu pemutar dipakai bergantian oleh semua ayat
audio.preload = "none";
let cur = null; // { li, a } ayat yang sedang aktif
let dragging = false;

const mmss = (s) =>
  Number.isFinite(s)
    ? `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`
    : "0:00";

function resetRow(li) {
  if (!li) return;
  li.dataset.active = "false";
  li.dataset.playing = "false";
  li.querySelector("[data-play]")?.setAttribute("aria-pressed", "false");
  li.querySelector("[data-seek]").value = 0;
  li.querySelector("[data-cur]").textContent = "0:00";
  li.querySelector("[data-dur]").textContent = "0:00";
}

function setPlaying(v) {
  if (!cur) return;
  cur.li.dataset.playing = String(v);
  cur.li.querySelector("[data-play]").setAttribute("aria-pressed", String(v));
}

function gagalPutar(err) {
  if (err?.name === "AbortError") return; // diganti audio lain, bukan error
  console.error(err);
  resetRow(cur?.li);
  cur = null;
  const msg = "Audio ayat tidak bisa diputar.";
  elStatus.textContent = msg;
  setTimeout(() => {
    if (elStatus.textContent === msg) elStatus.textContent = "";
  }, 3000);
}

function toggleAyat(li, a) {
  if (cur?.li === li) {
    // tombol ayat yang sama: jeda / lanjut
    if (audio.paused) audio.play().catch(gagalPutar);
    else audio.pause();
    return;
  }
  resetRow(cur?.li);
  cur = { li, a };
  li.dataset.active = "true";
  audio.src = a.audio;
  audio.play().catch(gagalPutar);
}

function bindAudio(li, a) {
  const btn = li.querySelector("[data-play]");
  const seek = li.querySelector("[data-seek]");
  if (!btn || !seek) return; // template tanpa tombol audio

  if (!a.audio) {
    btn.disabled = true;
    btn.title = "Audio tidak tersedia";
    return;
  }

  btn.setAttribute("aria-label", `Putar ayat ${a.nomor}`);
  btn.addEventListener("click", () => toggleAyat(li, a));

  seek.addEventListener("pointerdown", () => (dragging = true));
  seek.addEventListener("input", () => {
    if (cur?.li !== li || !Number.isFinite(audio.duration)) return;
    audio.currentTime = (seek.value / 100) * audio.duration;
    li.querySelector("[data-cur]").textContent = mmss(audio.currentTime);
  });
}

// ayat berikutnya; kalau belum termuat, tunggu kelompok berikutnya selesai dimuat
async function ayatBerikutnya(li) {
  for (let i = 0; i < 10; i++) {
    if (li.nextElementSibling) return li.nextElementSibling;
    if (!state || state.next > state.last) return null;
    await loadMore(state);
    if (!li.nextElementSibling) await new Promise((r) => setTimeout(r, 300));
  }
  return null;
}

window.addEventListener("pointerup", () => (dragging = false));
audio.addEventListener("play", () => setPlaying(true));
audio.addEventListener("pause", () => setPlaying(false));
audio.addEventListener("loadedmetadata", () => {
  if (cur)
    cur.li.querySelector("[data-dur]").textContent = mmss(audio.duration);
});
audio.addEventListener("timeupdate", () => {
  if (!cur || dragging || !Number.isFinite(audio.duration)) return;
  cur.li.querySelector("[data-seek]").value =
    (audio.currentTime / audio.duration) * 100;
  cur.li.querySelector("[data-cur]").textContent = mmss(audio.currentTime);
});
audio.addEventListener("error", () => gagalPutar(audio.error));
audio.addEventListener("ended", async () => {
  const li = cur?.li;
  if (!li) return;
  let next = AUTO_LANJUT ? await ayatBerikutnya(li) : null;
  // lewati ayat yang audionya tidak tersedia
  while (next && next.querySelector("[data-play]")?.disabled) {
    next = await ayatBerikutnya(next);
  }
  if (cur?.li !== li) return; // pengguna sudah memilih ayat lain
  resetRow(li);
  cur = null;
  if (next) {
    next.querySelector("[data-play]")?.click();
    next.scrollIntoView({ block: "center", behavior: "smooth" });
  }
});

/* ===== RENTANG AYAT (per 10 ayat) ===== */
const RANGE_SIZE = 10;

const rangesOf = (total) => {
  const out = [];
  for (let f = 1; f <= total; f += RANGE_SIZE) {
    out.push({ from: f, to: Math.min(f + RANGE_SIZE - 1, total) });
  }
  return out;
};
const rangeLabel = (r) => (r.from === r.to ? `${r.from}` : `${r.from}-${r.to}`);
const isAll = (r, total) => r.from === 1 && r.to === total;
const hashFor = (nomor, r, total) =>
  isAll(r, total) ? `#surat-${nomor}` : `#surat-${nomor}/${r.from}-${r.to}`;

// rentang yang tidak valid (misalnya hash diketik manual) dianggap "semua ayat"
function normalizeRange(req, total) {
  const all = { from: 1, to: total };
  if (!req) return all;
  return (
    rangesOf(total).find((r) => r.from === req.from && r.to === req.to) ?? all
  );
}

/* ===== DROPDOWN (pilih surat / pilih rentang ayat) ===== */
const norm = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const dd = {
  surat: { btn: $("pick-surat-btn"), panel: $("pick-surat-panel") },
  ayat: { btn: $("pick-ayat-btn"), panel: $("pick-ayat-panel") },
};
const tplSurat = $("pick-surat-item");
const tplAyat = $("pick-ayat-item");
let pickerAll = [];
let pickerNomor = 0;

function centerCurrent(ul) {
  const el = ul.querySelector('[aria-current="true"]');
  if (el) ul.scrollTop = el.offsetTop - ul.clientHeight / 2;
}

function toggleDD(key) {
  for (const [k, d] of Object.entries(dd)) {
    const open = k === key ? d.panel.classList.contains("hidden") : false;
    d.panel.classList.toggle("hidden", !open);
    d.btn.setAttribute("aria-expanded", String(open));
    if (!open) continue;
    if (k === "surat") {
      $("pick-surat-search").value = "";
      renderSuratList();
      centerCurrent($("pick-surat-list"));
      $("pick-surat-search").focus();
    } else {
      centerCurrent($("pick-ayat-list"));
    }
  }
}

function renderSuratList(q = "") {
  const key = norm(q);
  const list = key
    ? pickerAll.filter(
        (s) =>
          norm(s.latin).includes(key) ||
          norm(s.arti).includes(key) ||
          String(s.nomor) === q.trim(),
      )
    : pickerAll;

  const ul = $("pick-surat-list");
  if (!list.length) {
    const li = document.createElement("li");
    li.className = "px-3 py-3 text-sm text-biru-tua";
    li.textContent = "Surat tidak ditemukan.";
    ul.replaceChildren(li);
    return;
  }

  ul.replaceChildren(
    ...list.map((s) => {
      const a = tplSurat.content.firstElementChild.cloneNode(true);
      const set = (f, v) => {
        const el = a.querySelector(`[data-f="${f}"]`);
        if (el) el.textContent = v ?? "";
      };
      a.href = `#surat-${s.nomor}`;
      a.setAttribute("aria-current", String(s.nomor === pickerNomor));
      set("nomor", pad(s.nomor));
      set("latin", s.latin ?? "-");
      set("meta", `${s.arti ?? ""} · ${s.ayat} ayat`);
      set("arab", s.arab ?? "");
      const li = document.createElement("li");
      li.appendChild(a);
      return li;
    }),
  );
}

function renderAyatList(s, range) {
  const ul = $("pick-ayat-list");
  if (s.ayat <= RANGE_SIZE) return ul.replaceChildren(); // Al-Fatihah dst.: tak ada pilihan

  const items = [
    { label: "Semua ayat", sub: `1-${s.ayat}`, r: { from: 1, to: s.ayat } },
    ...rangesOf(s.ayat).map((r) => ({
      label: rangeLabel(r),
      sub: `${r.to - r.from + 1} ayat`,
      r,
    })),
  ];

  ul.replaceChildren(
    ...items.map(({ label, sub, r }) => {
      const a = tplAyat.content.firstElementChild.cloneNode(true);
      a.href = hashFor(s.nomor, r, s.ayat);
      a.setAttribute(
        "aria-current",
        String(r.from === range.from && r.to === range.to),
      );
      a.querySelector('[data-f="label"]').textContent = label;
      a.querySelector('[data-f="sub"]').textContent = sub;
      const li = document.createElement("li");
      li.appendChild(a);
      return li;
    }),
  );
}

dd.surat.btn.addEventListener("click", () => toggleDD("surat"));
dd.ayat.btn.addEventListener("click", () => toggleDD("ayat"));
for (const d of Object.values(dd)) {
  d.panel.addEventListener("click", (e) => {
    if (e.target.closest("a")) toggleDD(null); // memilih item: tutup panel
  });
}
document.addEventListener("click", (e) => {
  if (!e.target.closest("[data-dd]")) toggleDD(null);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") toggleDD(null);
});
$("pick-surat-search").addEventListener("input", (e) =>
  renderSuratList(e.target.value),
);
$("pick-surat-search").addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("pick-surat-list").querySelector("a")?.click();
});

/* ===== TAMPILAN SURAT ===== */
function renderHead(s, range) {
  $("sh-arab").textContent = s.arab;
  $("sh-latin").textContent = `${s.latin}`;
  $("sh-meta").textContent = [s.arti, s.tipe, `${s.ayat} ayat`]
    .filter(Boolean)
    .join(" · ");
  document.title = `${s.latin} · Al-Qur'an`;

  // tombol pilihan di atas
  $("pick-surat-label").textContent = s.latin;
  $("pick-ayat-label").textContent = `Ayat ${rangeLabel(range)}`;
  const banyak = s.ayat > RANGE_SIZE;
  $("pick-ayat-btn").disabled = !banyak;
  $("pick-ayat-chevron").classList.toggle("hidden", !banyak);
}

// navigasi surat sebelumnya / berikutnya (di atas)
function renderNav(all, s) {
  const set = (el, x, label) => {
    el.classList.toggle("hidden", !x);
    if (x) {
      el.href = `#surat-${x.nomor}`;
      el.textContent = label(x);
    }
  };
  set(
    $("nav-prev"),
    all.find((x) => x.nomor === s.nomor - 1),
    (x) => `← ${x.latin}`,
  );
  set(
    $("nav-next"),
    all.find((x) => x.nomor === s.nomor + 1),
    (x) => `${x.latin} →`,
  );
}

// navigasi di bawah daftar ayat: rentang sebelumnya / berikutnya,
// dan di ujung (atau saat "semua ayat") pindah ke surat sebelumnya / berikutnya
function renderRangeNav(all, s, range) {
  const ranges = rangesOf(s.ayat);
  const idx = isAll(range, s.ayat)
    ? -1
    : ranges.findIndex((r) => r.from === range.from && r.to === range.to);

  const prevSurat = all.find((x) => x.nomor === s.nomor - 1);
  const nextSurat = all.find((x) => x.nomor === s.nomor + 1);

  let prev = null;
  if (idx > 0) {
    prev = {
      href: hashFor(s.nomor, ranges[idx - 1], s.ayat),
      text: `← Ayat ${rangeLabel(ranges[idx - 1])}`,
    };
  } else if (prevSurat) {
    prev = { href: `#surat-${prevSurat.nomor}`, text: `← ${prevSurat.latin}` };
  }

  let next = null;
  if (idx >= 0 && idx < ranges.length - 1) {
    next = {
      href: hashFor(s.nomor, ranges[idx + 1], s.ayat),
      text: `Ayat ${rangeLabel(ranges[idx + 1])} →`,
    };
  } else if (nextSurat) {
    next = { href: `#surat-${nextSurat.nomor}`, text: `${nextSurat.latin} →` };
  }

  const set = (el, item) => {
    el.classList.toggle("hidden", !item);
    if (item) {
      el.href = item.href;
      el.textContent = item.text;
    }
  };
  set($("range-prev"), prev);
  set($("range-next"), next);
}

function appendAyat(rows) {
  const frag = document.createDocumentFragment();
  rows.forEach((a) => {
    const node = tpl.content.firstElementChild.cloneNode(true);
    const set = (f, v) => {
      const el = node.querySelector(`[data-f="${f}"]`);
      if (el) el.textContent = v ?? "";
    };
    set("nomor", a.nomor);
    set("arab", a.arab);
    set("latin", a.latin); // opsional: hanya terisi bila template punya data-f="latin"
    set("arti", a.arti);
    bindAudio(node, a);
    frag.appendChild(node);
  });
  elList.appendChild(frag);
}

// sentinel masih dekat layar? lanjut muat (observer hanya memicu saat posisi berubah)
const nearViewport = () =>
  sentinel.getBoundingClientRect().top < window.innerHeight + 600;

async function loadMore(st) {
  if (st !== state || st.loading || st.next > st.last) return;
  st.loading = true;

  const from = st.next;
  const to = Math.min(from + AYAT_PER_HALAMAN - 1, st.last);
  elStatus.textContent = "Memuat ayat...";
  elStatus.onclick = null;

  try {
    const rows = await getAyatChunk(st.nomor, from, to);
    if (st !== state) return; // pengguna sudah pindah surat
    appendAyat(rows);
    st.next = to + 1;
    elStatus.textContent = "";
  } catch (err) {
    if (st !== state) return;
    console.error(err);
    elStatus.textContent = "Gagal memuat ayat. Ketuk di sini untuk coba lagi.";
    elStatus.onclick = () => loadMore(st);
    st.loading = false;
    return;
  }

  st.loading = false;
  if (st.next > st.last) return observer?.disconnect();
  if (nearViewport()) loadMore(st);
}

export function stopAudio() {
  audio.pause();
  resetRow(cur?.li);
  cur = null;
}

// rangeReq: { from, to } dari hash, atau null untuk semua ayat
export async function showSurah(nomor, rangeReq = null) {
  const myReq = ++reqId;
  stopAudio();
  toggleDD(null);
  observer?.disconnect();
  state = null;
  elList.replaceChildren();
  elStatus.textContent = "Memuat...";
  elStatus.onclick = null;

  try {
    const all = await getSurahList();
    if (myReq !== reqId) return;
    const s = all.find((x) => x.nomor === nomor);
    if (!s) throw new Error("Surat tidak ditemukan");

    const range = normalizeRange(rangeReq, s.ayat);
    pickerAll = all;
    pickerNomor = s.nomor;

    renderHead(s, range);
    renderNav(all, s);
    renderSuratList();
    renderAyatList(s, range);
    renderRangeNav(all, s, range);

    const st = (state = {
      nomor,
      total: s.ayat,
      last: range.to,
      next: range.from,
      loading: false,
    });
    observer = new IntersectionObserver(
      (entries) => entries[0].isIntersecting && loadMore(st),
      { rootMargin: "600px" },
    );
    observer.observe(sentinel);
    loadMore(st); // kelompok pertama langsung dimuat
  } catch (err) {
    if (myReq !== reqId) return;
    console.error(err);
    elStatus.textContent = "Gagal memuat surat. Coba lagi nanti.";
  }
}
