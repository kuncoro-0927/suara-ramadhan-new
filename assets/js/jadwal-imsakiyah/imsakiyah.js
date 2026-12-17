/**
 * imsakiyah.js
 * Mengisi tabel imsakiyah Ramadan (30 baris) di atas bingkai_tabel.png dengan
 * data sebulan penuh dari API myquran, sesuai kota yang dipilih.
 *
 * Butuh elemen #imsakiyah-body (lihat jadwal-sholat.html).
 *
 * Otomatis : mengikuti kota dari CityStore (berubah di mana pun kota diganti).
 * Manual   : Imsakiyah.load("1301");
 */
import { CityStore } from "../city-store.js";
import { getJadwalBulan } from "../api.js";
import { escapeHtml, BULAN_PENDEK, HARI_UTC as hariFmt } from "../utils.js";

function main() {
  // Awal Ramadan 1448 H sesuai poster: 1 Ramadhan = Senin, 8 Feb 2027.
  // Ubah di sini kalau awal puasa bergeser (hasil sidang isbat) atau 29 hari.
  const RAMADAN = { start: "2027-02-08", days: 30 };

  const EMPTY = "--:--";

  // Lebar kolom hasil pengukuran bingkai (harus sama dengan di gambar)
  const COLS =
    "grid-cols-[213fr_259fr_152.5fr_153fr_153fr_152fr_165fr_153.5fr]";

  const body = document.getElementById("imsakiyah-body");
  const wilayah = document.getElementById("imsakiyah-wilayah"); // opsional
  if (!body) return;

  let requestId = 0;
  let loadedCityId = null;

  /* ---------- Helper ---------- */

  // Semua tanggal Ramadan, dihitung dalam UTC supaya bebas efek zona waktu
  function ramadanDates() {
    const [y, m, d] = RAMADAN.start.split("-").map(Number);
    return Array.from(
      { length: RAMADAN.days },
      (_, i) => new Date(Date.UTC(y, m - 1, d + i)),
    );
  }

  const isoOf = (date) => date.toISOString().slice(0, 10);

  /* ---------- Render ---------- */

  // Teks di bawah judul poster, mis. "Untuk wilayah KOTA JAKARTA"
  // (kapital diatur lewat kelas CSS "uppercase" di HTML)
  function setWilayah(lokasi) {
    if (wilayah)
      wilayah.textContent = lokasi
        ? `Untuk wilayah ${lokasi} dan sekitarnya`
        : "";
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
        return getJadwalBulan(cityId, y, m);
      }),
    );
    if (id !== requestId) return; // kota sudah diganti, abaikan hasil lama

    const byDate = new Map();
    results.forEach((r) => {
      if (r.status !== "fulfilled") return;
      r.value.jadwal.forEach((item) => byDate.set(item.date, item));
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
          `${hariFmt.format(d)}, ${d.getUTCDate()} ${BULAN_PENDEK[d.getUTCMonth()]}`,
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

  // Dipanggil lagi dengan kota yang sama kalau hanya nama lokasinya yang baru
  // terisi, jadi jadwal dimuat ulang hanya kalau id kotanya berubah.
  function ikutKota(kota) {
    setWilayah(kota.lokasi);
    if (kota.id !== loadedCityId) load(kota.id);
  }
  CityStore.subscribe(ikutKota);
  ikutKota(CityStore.current());

  window.Imsakiyah = { load, setWilayah };
}

main();
