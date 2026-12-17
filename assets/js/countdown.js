/**
 * countdown.js
 * Hitung mundur yang berputar sepanjang hari:
 *
 *   Imsak   -> Subuh    (hitung mundur ke Subuh)
 *   Subuh   -> Maghrib  (hitung mundur ke Maghrib)
 *   Maghrib -> Imsak    (hitung mundur ke Imsak besok pagi)
 *
 * Kota mengikuti pilihan di kartu jadwal sholat. Pilihan disimpan di
 * localStorage (lihat city-store.js), jadi tetap sama setelah refresh dan di
 * halaman lain. Halaman ini tidak butuh kartu jadwal sholat.
 *
 * Markup (boleh lebih dari satu per halaman):
 *   <div data-countdown>
 *     <span data-countdown-label>...</span>
 *     <span data-countdown-time>--:--:--</span>
 *   </div>
 *
 * Urutan script: city-store.js, countdown.js, (di halaman kartu) jadwal-sholat.js
 */
(() => {
  "use strict";

  const roots = [...document.querySelectorAll("[data-countdown]")];
  if (!roots.length) return;

  const API_BASE = "https://api.myquran.com/v2/sholat";
  const CACHE_PREFIX = "jadwal.sched.";
  const RETRY_MS = 30000;
  const HOUR = 3600000;
  const DAY = 86400000;
  const EMPTY_TIME = "--:--:--";
  const FALLBACK_CITY = { id: "1301", lokasi: "KOTA JAKARTA" };

  /* ---------- Helper ---------- */

  const pad2 = (n) => String(n).padStart(2, "0");

  const toTitleCase = (str = "") =>
    str.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

  function readJSON(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // penyimpanan penuh / mode privat: abaikan
    }
  }

  /* ---------- Zona waktu kota ---------- */
  // Jadwal dari API memakai jam setempat kota (WIB/WITA/WIT). Supaya hitung
  // mundur benar walau perangkat berada di zona lain, "sekarang" dihitung
  // dalam zona waktu kota, bukan zona perangkat.

  const deviceOffset = () => -new Date().getTimezoneOffset() / 60;

  function offsetFromDaerah(daerah) {
    const d = String(daerah || "").toUpperCase();
    if (!d) return null; // tidak diketahui -> pakai zona perangkat
    if (d.includes("PAPUA") || d.includes("MALUKU")) return 9; // WIT
    if (
      d.includes("SULAWESI") ||
      d.includes("GORONTALO") ||
      d.includes("BALI") ||
      d.includes("NUSA TENGGARA") ||
      d.includes("KALIMANTAN SELATAN") ||
      d.includes("KALIMANTAN TIMUR") ||
      d.includes("KALIMANTAN UTARA")
    ) {
      return 8; // WITA
    }
    return 7; // WIB
  }

  // Tanggal (YYYY-MM-DD) di kota, digeser n hari
  const cityDateISO = (offset, shiftDays = 0) =>
    new Date(Date.now() + offset * HOUR + shiftDays * DAY)
      .toISOString()
      .slice(0, 10);

  const addDays = (iso, n) => {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
  };

  // Jam "HH:MM" pada tanggal kota -> timestamp UTC (ms)
  const atTime = (iso, hhmm, offset) => {
    const [y, m, d] = iso.split("-").map(Number);
    const [h, mi] = hhmm.split(":").map(Number);
    return Date.UTC(y, m - 1, d, h, mi) - offset * HOUR;
  };

  /* ---------- Data jadwal (dengan cache localStorage) ---------- */

  async function getDay(cityId, iso) {
    const key = `${CACHE_PREFIX}${cityId}.${iso}`;
    const cached = readJSON(key);
    if (cached) return cached;

    const res = await fetch(`${API_BASE}/jadwal/${cityId}/${iso}`);
    const json = await res.json();
    const data = json?.data;
    const j = data?.jadwal;
    if (!j?.imsak || !j?.subuh || !j?.maghrib) {
      throw new Error(`Jadwal ${cityId} ${iso} tidak tersedia`);
    }

    const entry = {
      imsak: j.imsak,
      subuh: j.subuh,
      maghrib: j.maghrib,
      daerah: data.daerah || "",
      lokasi: data.lokasi || "",
    };
    writeJSON(key, entry);
    return entry;
  }

  // Hapus cache hari-hari lama supaya localStorage tidak menumpuk
  function pruneCache() {
    try {
      const cutoff = cityDateISO(deviceOffset(), -2);
      Object.keys(localStorage).forEach((k) => {
        if (k.startsWith(CACHE_PREFIX) && k.split(".").pop() < cutoff) {
          localStorage.removeItem(k);
        }
      });
    } catch {
      // abaikan
    }
  }

  /* ---------- Tampilan ---------- */

  let lastLabel = "";

  // name  = nama waktu (ditebalkan), mis. "Maghrib"
  // rest  = teks setelahnya, mis. " untuk"
  // line2 = baris kedua (nama kota)
  function renderLabel(name, rest, line2) {
    const key = `${name}|${rest}|${line2}`;
    if (key === lastLabel) return;
    lastLabel = key;
    roots.forEach((root) => {
      const label = root.querySelector("[data-countdown-label]");
      if (!label) return;

      const nodes = [];
      if (name) {
        const strong = document.createElement("strong");
        strong.className = "font-bold";
        strong.textContent = name;
        nodes.push(strong);
      }
      nodes.push(rest, document.createElement("br"), line2);
      label.replaceChildren(...nodes);
    });
  }

  function renderTime(text) {
    roots.forEach((root) => {
      const el = root.querySelector("[data-countdown-time]");
      if (el && el.textContent !== text) el.textContent = text;
    });
  }

  const formatDuration = (totalSeconds) => {
    const h = Math.min(99, Math.floor(totalSeconds / 3600));
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  };

  /* ---------- State ---------- */

  const state = {
    city: window.CityStore?.get() ||
      window.CityStore?.DEFAULT || { ...FALLBACK_CITY },
    offset: null, // jam selisih UTC untuk kota ini
    today: null, // tanggal kota saat jadwal dimuat
    days: null, // { today, tomorrow }
    loadId: 0,
    retry: null,
  };

  const lokasiText = () => toTitleCase(state.city.lokasi) || "…";

  function showStatus(text) {
    renderLabel("", text, lokasiText());
    renderTime(EMPTY_TIME);
  }

  // Target berikutnya dalam siklus Imsak -> Subuh -> Maghrib -> Imsak
  function nextTarget(now) {
    const { today, offset } = state;
    const t = state.days.today;
    const imsak = atTime(today, t.imsak, offset);
    const subuh = atTime(today, t.subuh, offset);
    const maghrib = atTime(today, t.maghrib, offset);

    if (now < imsak) return { name: "Imsak", at: imsak };
    if (now < subuh) return { name: "Subuh", at: subuh };
    if (now < maghrib) return { name: "Maghrib", at: maghrib };

    // Setelah Maghrib: menuju Imsak besok pagi
    const tomorrowImsak = state.days.tomorrow?.imsak ?? t.imsak;
    return {
      name: "Imsak",
      at: atTime(addDays(today, 1), tomorrowImsak, offset),
    };
  }

  function tick() {
    if (!state.days) return;

    // Hari di kota sudah berganti -> muat jadwal hari baru
    if (cityDateISO(state.offset) !== state.today) {
      load();
      return;
    }

    const now = Date.now();
    const { name, at } = nextTarget(now);
    renderLabel(name, " untuk", lokasiText());
    renderTime(formatDuration(Math.max(0, Math.ceil((at - now) / 1000))));
  }

  async function load() {
    const id = ++state.loadId;
    clearTimeout(state.retry);
    state.days = null;
    showStatus("Memuat jadwal");

    try {
      let offset = state.offset ?? deviceOffset();
      let today;
      let todaySched;
      let tomorrowSched;

      // Pass 1 memakai zona perangkat; kalau zona kota ternyata berbeda
      // (dari field "daerah"), ulangi sekali dengan tanggal yang benar.
      for (let pass = 0; pass < 2; pass++) {
        today = cityDateISO(offset);
        [todaySched, tomorrowSched] = await Promise.all([
          getDay(state.city.id, today),
          getDay(state.city.id, addDays(today, 1)).catch(() => null),
        ]);
        if (id !== state.loadId) return;

        const learned = offsetFromDaerah(todaySched.daerah);
        if (learned === null || learned === offset) break;
        offset = learned;
      }

      state.offset = offset;
      state.today = today;
      state.days = { today: todaySched, tomorrow: tomorrowSched };
      if (!state.city.lokasi && todaySched.lokasi)
        state.city.lokasi = todaySched.lokasi;
      tick();
    } catch (err) {
      if (id !== state.loadId) return;
      console.error(err);
      showStatus("Jadwal belum tersedia");
      state.retry = setTimeout(load, RETRY_MS);
    }
  }

  function setCity(city) {
    if (!city || !city.id) return;
    const id = String(city.id);

    if (id === state.city.id) {
      // Kota sama, mungkin hanya nama lokasinya yang baru terisi
      if (city.lokasi && city.lokasi !== state.city.lokasi) {
        state.city.lokasi = city.lokasi;
        tick();
      }
      return;
    }

    state.city = { id, lokasi: city.lokasi || "" };
    state.offset = null;
    load();
  }

  /* ---------- Jalankan ---------- */

  // Kota diganti di kartu jadwal sholat pada halaman yang sama
  document.addEventListener("jadwal:city", (e) => setCity(e.detail));

  // Kota diganti di tab/halaman lain
  window.addEventListener("storage", (e) => {
    if (window.CityStore && e.key === window.CityStore.KEY)
      setCity(window.CityStore.get());
  });

  // Kembali dari tab lain: segarkan angka segera
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) tick();
  });

  window.Countdown = { setCity };

  pruneCache();
  load();
  setInterval(tick, 1000);
})();
