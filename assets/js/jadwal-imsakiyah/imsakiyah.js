/**
 * imsakiyah.js
 * Mengisi tabel imsakiyah Ramadan (30 baris) di atas bingkai_tabel.png dengan
 * data sebulan penuh dari API myquran, sesuai kota yang dipilih.
 *
 * Butuh elemen #imsakiyah-body (lihat jadwal-sholat.html).
 *
 * Otomatis : mendengarkan event "jadwal:city" dari jadwal-sholat.js.
 * Manual   : Imsakiyah.load("1301");
 */
(() => {
  "use strict";

  const API_BASE = "https://api.myquran.com/v2/sholat";

  // Awal Ramadan 1448 H sesuai poster: 1 Ramadhan = Senin, 8 Feb 2027.
  // Ubah di sini kalau awal puasa bergeser (hasil sidang isbat) atau 29 hari.
  const RAMADAN = { start: "2027-02-08", days: 30 };

  const BULAN_SINGKAT = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ];
  const EMPTY = "--:--";

  // Lebar kolom hasil pengukuran bingkai (harus sama dengan di gambar)
  const COLS =
    "grid-cols-[213fr_259fr_152.5fr_153fr_153fr_152fr_165fr_153.5fr]";

  const body = document.getElementById("imsakiyah-body");
  const wilayah = document.getElementById("imsakiyah-wilayah"); // opsional
  if (!body) return;

  const monthCache = new Map(); // "kota-tahun-bulan" -> array jadwal
  let requestId = 0;
  let loadedCityId = null;

  /* ---------- Helper ---------- */

  const pad = (n) => String(n).padStart(2, "0");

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

  const hariFmt = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    timeZone: "UTC",
  });

  // Semua tanggal Ramadan, dihitung dalam UTC supaya bebas efek zona waktu
  function ramadanDates() {
    const [y, m, d] = RAMADAN.start.split("-").map(Number);
    return Array.from(
      { length: RAMADAN.days },
      (_, i) => new Date(Date.UTC(y, m - 1, d + i)),
    );
  }

  const isoOf = (date) => date.toISOString().slice(0, 10);

  // Pakai field "date" (YYYY-MM-DD) kalau ada; kalau tidak, ambil dari
  // "tanggal" yang formatnya "Hari, dd/mm/yyyy".
  function isoFromItem(item) {
    if (item.date && /^\d{4}-\d{2}-\d{2}$/.test(item.date)) return item.date;
    const m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(item.tanggal || "");
    return m ? `${m[3]}-${pad(m[2])}-${pad(m[1])}` : null;
  }

  /* ---------- Data ---------- */

  async function fetchMonth(cityId, year, month) {
    const key = `${cityId}-${year}-${pad(month)}`;
    if (monthCache.has(key)) return monthCache.get(key);

    const res = await fetch(
      `${API_BASE}/jadwal/${cityId}/${year}/${pad(month)}`,
    );
    const json = await res.json();
    const list = json?.data?.jadwal;
    if (!Array.isArray(list)) throw new Error(`Jadwal ${key} tidak tersedia`);

    monthCache.set(key, list);
    return list;
  }

  /* ---------- Render ---------- */

  // Teks di bawah judul poster, mis. "Untuk wilayah KOTA JAKARTA"
  // (kapital diatur lewat kelas CSS "uppercase" di HTML)
  function setWilayah(lokasi) {
    if (wilayah) wilayah.textContent = lokasi ? `Untuk wilayah ${lokasi} dan sekitarnya` : "";
  }

  function setMessage(text) {
    body.innerHTML = `
      <p class="row-span-full flex items-center justify-center text-[1.5cqw] text-[#6c6c6c]">
        ${escapeHtml(text)}
      </p>`;
  }

  // rows: [[ramadhan, hariTanggal, imsak, subuh, dzuhur, ashar, maghrib, isya], ...]
  function render(rows) {
    body.innerHTML = rows
      .map(
        (r) => `
        <div class="grid ${COLS} items-center text-center">
          <span class="pl-[13%] text-left">${escapeHtml(r[0])}</span>
          ${r
            .slice(1)
            .map((v) => `<span>${escapeHtml(v)}</span>`)
            .join("")}
        </div>`,
      )
      .join("");
  }

  /* ---------- Muat jadwal ---------- */

  async function load(cityId) {
    const id = ++requestId;
    loadedCityId = cityId;
    setMessage("Memuat jadwal…");

    const dates = ramadanDates();

    // Ramadan melewati pergantian bulan -> ambil tiap bulan yang dibutuhkan
    const months = [
      ...new Set(
        dates.map((d) => `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`),
      ),
    ];
    const results = await Promise.allSettled(
      months.map((ym) => {
        const [y, m] = ym.split("-").map(Number);
        return fetchMonth(cityId, y, m);
      }),
    );
    if (id !== requestId) return; // kota sudah diganti, abaikan hasil lama

    const byDate = new Map();
    results.forEach((r) => {
      if (r.status !== "fulfilled") return;
      r.value.forEach((item) => {
        const iso = isoFromItem(item);
        if (iso) byDate.set(iso, item);
      });
    });

    if (byDate.size === 0) {
      setMessage("Jadwal belum tersedia untuk kota ini.");
      return;
    }

    render(
      dates.map((d, i) => {
        const item = byDate.get(isoOf(d)) || {};
        return [
          `${i + 1} Ramadhan`,
          `${hariFmt.format(d)}, ${d.getUTCDate()} ${BULAN_SINGKAT[d.getUTCMonth()]}`,
          item.imsak || EMPTY,
          item.subuh || EMPTY,
          item.dzuhur || EMPTY,
          item.ashar || EMPTY,
          item.maghrib || EMPTY,
          item.isya || EMPTY,
        ];
      }),
    );
  }

  // Event bisa datang lagi dengan kota yang sama (hanya nama lokasinya yang
  // baru terisi), jadi jadwal dimuat ulang hanya kalau id kotanya berubah.
  document.addEventListener("jadwal:city", (e) => {
    setWilayah(e.detail.lokasi);
    if (e.detail.id !== loadedCityId) load(e.detail.id);
  });
  window.Imsakiyah = { load, setWilayah };
})();
