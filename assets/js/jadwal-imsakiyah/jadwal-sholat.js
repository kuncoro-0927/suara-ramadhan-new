/**
 * jadwal-sholat.js
 * Kartu jadwal sholat (vanilla JS). Butuh city-modal.js dan prayer-icons.js
 * dimuat lebih dulu.
 * Kota awal: ?city=ID, lalu kota yang tersimpan (CityStore),
 * lalu data-city-id di #jadwal-sholat, lalu default 1301 (Kota Jakarta).
 */
(() => {
  "use strict";

  const API_BASE = "https://api.myquran.com/v2/sholat";
  const DEFAULT_CITY_ID = "1301";
  const TICK_MS = 30000;

  const BULAN = [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
  ];

  // key = nama field di respons API, icon = kunci di PrayerIcons (prayer-icons.js)
  const PRAYERS = [
    { name: "Imsyak", key: "imsak", icon: "imsak" },
    { name: "Subuh", key: "subuh", icon: "subuh" },
    { name: "Terbit", key: "terbit", icon: "terbit" },
    { name: "Dhuha", key: "dhuha", icon: "dhuha" },
    { name: "Dzuhur", key: "dzuhur", icon: "dzuhur" },
    { name: "Asar", key: "ashar", icon: "asar" },
    { name: "Magrib", key: "maghrib", icon: "maghrib" },
    { name: "Isya", key: "isya", icon: "isya" },
  ];

  const getPrayerIcon = (item) => {
    const key = String(item.icon || item.name || "")
      .toLowerCase()
      .trim();
    return window.PrayerIcons?.[key] ?? null;
  };

  /* ---------- Helper ---------- */

  const toTitleCase = (str = "") =>
    str.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

  const escapeHtml = (str = "") =>
    String(str).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );

  const toMinutes = (t) => {
    if (!t) return null;
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  };

  const formatMasehiFull = (d = new Date()) =>
    `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;

  const todayISO = (d = new Date()) => {
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${mm}-${dd}`;
  };

  // Tanggal Hijriyah dari Intl (kalender Umm al-Qura). Bisa selisih ±1 hari
  // dari penetapan Kemenag; ganti fungsi ini jika punya sumber lain.
  function getTanggalHijri(date = new Date()) {
    const hari = new Intl.DateTimeFormat("id-ID", { weekday: "long" }).format(
      date,
    );
    let hijri = "";
    try {
      hijri = new Intl.DateTimeFormat("id-u-ca-islamic-umalqura", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(date);
    } catch {
      hijri = "";
    }
    return { hari, hijri };
  }

  /* ---------- State & elemen ---------- */

  const root = document.getElementById("jadwal-sholat");
  if (!root) return;

  const els = {
    cityBtn: root.querySelector("#city-btn"),
    cityLabel: root.querySelector("#city-label"),
    date: root.querySelector("#tanggal-label"),
    grid: root.querySelector("#prayer-grid"),
  };

  const state = {
    jadwal: null,
    tanggalHijri: null,
    city: { id: DEFAULT_CITY_ID, lokasi: "KOTA JAKARTA" },
    nowMinutes: null,
  };

  let jadwalRequestId = 0;
  let lastSignature = "";

  /* ---------- Render ---------- */

  function renderCity() {
    els.cityLabel.textContent = toTitleCase(state.city.lokasi) || "Memuat…";
    els.cityBtn.setAttribute(
      "aria-label",
      `Pilih kota, saat ini ${state.city.lokasi}`,
    );
  }

  function renderDate() {
    const h = state.tanggalHijri;
    els.date.textContent = h
      ? `${h.hari}, ${h.hijri} | ${formatMasehiFull()}`
      : "";
  }

  function renderPrayers() {
    const items = PRAYERS.map((p) => ({
      ...p,
      value: state.jadwal?.[p.key] ?? null,
    }));

    let nextName = null;
    if (state.nowMinutes !== null && state.jadwal) {
      const next = items.find((p) => toMinutes(p.value) > state.nowMinutes);
      nextName = (next ?? items[0]).name;
    }

    // Lewati render ulang kalau tidak ada yang berubah, supaya animasi ikon
    // tidak mulai dari awal setiap 30 detik.
    const signature = JSON.stringify([items.map((p) => p.value), nextName]);
    if (signature === lastSignature) return;
    lastSignature = signature;

    els.grid.innerHTML = items
      .map((item) => {
        const isNext = item.name === nextName;
        const renderIcon = getPrayerIcon(item);
        const label = `${item.name} ${item.value || "belum tersedia"}${isNext ? ", berikutnya" : ""}`;

        return `
          <div
            role="listitem"
            aria-label="${escapeHtml(label)}"
            class="relative flex flex-col items-center justify-center rounded-xl border p-4 text-center font-semibold transition-colors hover:border-ungu hover:shadow-xs ${
              isNext
                ? "border-ungu bg-ungu-muda/40"
                : "border-black/20"
            }"
          >
            ${
              isNext
                ? `<span class="absolute -top-2.5 left-1/2 inline-flex h-5 -translate-x-1/2 items-center whitespace-nowrap rounded-xl bg-ungu px-2.5 text-[10px] text-white">Berikutnya</span>`
                : ""
            }

            <div class="leading-none">
              <span class="text-[14px] font-semibold transition-colors ${
                isNext ? " text-ungu" : "text-[#6c6c6c]"
              }">${escapeHtml(item.name)}</span>
            </div>

            <div class="flex flex-1 items-center justify-center py-2">
              ${renderIcon ? renderIcon({ size: 38 }) : ""}
            </div>

            <div>
              <span class="text-[14px] font-semibold tabular-nums text-black md:text-[16px]">${escapeHtml(item.value || "--:--")}</span>
            </div>
          </div>`;
      })
      .join("");
  }

  /* ---------- Data ---------- */

  async function loadJadwal() {
    const id = ++jadwalRequestId;
    try {
      const res = await fetch(
        `${API_BASE}/jadwal/${state.city.id}/${todayISO()}`,
      );
      const json = await res.json();
      if (id !== jadwalRequestId) return;

      state.jadwal = json.data.jadwal;
      if (json.data.lokasi) state.city.lokasi = json.data.lokasi;
    } catch {
      if (id !== jadwalRequestId) return;
      state.jadwal = null;
    }
    renderCity();
    renderPrayers();
    emitCity(); // nama lokasi dari API sudah terisi
  }

  // Beri tahu modul lain (mis. imsakiyah.js) bahwa kota berubah
  function emitCity() {
    // Simpan supaya kota tetap sama setelah refresh dan di halaman lain
    if (state.city.lokasi) window.CityStore?.set(state.city);
    document.dispatchEvent(
      new CustomEvent("jadwal:city", {
        detail: { id: state.city.id, lokasi: state.city.lokasi },
      }),
    );
  }

  function handleCitySelect(city) {
    state.city = { id: city.id, lokasi: city.lokasi };
    renderCity();
    loadJadwal();
    emitCity();
  }

  function tick() {
    const d = new Date();
    state.nowMinutes = d.getHours() * 60 + d.getMinutes();
    renderPrayers();
  }

  /* ---------- Init ---------- */

  els.cityBtn.addEventListener("click", () => {
    window.CityModal.open({
      currentCity: state.city.lokasi,
      onSelect: handleCitySelect,
    });
  });

  const params = new URLSearchParams(window.location.search);
  const saved = window.CityStore?.get();
  const cityId =
    params.get("city") || saved?.id || root.dataset.cityId || DEFAULT_CITY_ID;
  state.city = {
    id: cityId,
    lokasi:
      saved?.id === cityId
        ? saved.lokasi
        : cityId === DEFAULT_CITY_ID
          ? "KOTA JAKARTA"
          : "",
  };
  state.tanggalHijri = getTanggalHijri();

  renderCity();
  renderDate();
  renderPrayers();
  tick();
  setInterval(tick, TICK_MS);
  loadJadwal();
  emitCity();
})();
