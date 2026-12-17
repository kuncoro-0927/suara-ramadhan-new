export const $ = (id) => document.getElementById(id);
export const pad = (n) => String(n).padStart(2, "0");
export const title = (s) =>
  s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

export const TZ_LABEL = {
  "Asia/Jakarta": "WIB",
  "Asia/Pontianak": "WIB",
  "Asia/Makassar": "WITA",
  "Asia/Jayapura": "WIT",
};

// perkiraan zona waktu dari bujur (batas pulau kecil bisa meleset)
export const tzDariBujur = (lon) =>
  lon < 114.5 ? "Asia/Jakarta" : lon < 127 ? "Asia/Makassar" : "Asia/Jayapura";

// "sekarang" menurut zona kota, bukan zona perangkat
export const nowInTz = (tz) =>
  new Date(new Date().toLocaleString("en-US", { timeZone: tz }));

export const ymd = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const fromYmd = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

const MASEHI = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const HIJRI = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
  day: "numeric",
  month: "numeric",
  year: "numeric",
});

export const BULAN_HIJRI = [
  "Muharram",
  "Safar",
  "Rabiul Awal",
  "Rabiul Akhir",
  "Jumadal Ula",
  "Jumadal Akhirah",
  "Rajab",
  "Sya'ban",
  "Ramadhan",
  "Syawal",
  "Dzulqa'dah",
  "Dzulhijjah",
];

// Koreksi bila kalender Hijriah Kemenag beda sehari dari hitungan Umm al-Qura (-1, 0, atau 1)
export const HIJRI_OFFSET = 0;

export function formatTanggal(tz) {
  const now = nowInTz(tz);

  const h = new Date(now);
  h.setDate(h.getDate() + HIJRI_OFFSET);
  const p = Object.fromEntries(
    HIJRI.formatToParts(h).map((x) => [x.type, x.value]),
  );

  return `${MASEHI.format(now)} · ${p.day} ${BULAN_HIJRI[p.month - 1]} ${p.year} H`;
}

/* ===== Dipakai bersama (jadwal sholat, imsakiyah, kalender) ===== */

export const DAY = 864e5;

export const escapeHtml = (str = "") =>
  String(str).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

export const BULAN = [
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

export const BULAN_PENDEK = [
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

// Nama hari untuk tanggal yang dinyatakan sebagai UTC tengah malam
export const HARI_UTC = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  timeZone: "UTC",
});

// Tanggal Hijriah dari tanggal Masehi (ms, UTC tengah malam). Memakai
// HIJRI_OFFSET di atas, jadi semua tampilan Hijriah di situs ikut berubah
// kalau offset diatur.
const HIJRI_UTC = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
  day: "numeric",
  month: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export function hijriDari(ms) {
  const p = Object.fromEntries(
    HIJRI_UTC.formatToParts(new Date(ms + HIJRI_OFFSET * DAY)).map((x) => [
      x.type,
      x.value,
    ]),
  );
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day) };
}

export const formatHijri = (ms) => {
  const h = hijriDari(ms);
  return `${h.d} ${BULAN_HIJRI[h.m - 1]} ${h.y} H`;
};

// Tanggal Masehi (UTC tengah malam) untuk tanggal 1 bulan-m tahun-y Hijriah
// (m 1-12). Mulai dari perkiraan, lalu digeser sampai tepat.
export function awalHijri(y, m) {
  const target = y * 12 + (m - 1);
  let ms =
    Date.UTC(622, 6, 19) + ((y - 1) * 354.36707 + (m - 1) * 29.530589) * DAY;
  ms = Math.round(ms / DAY) * DAY;
  for (let i = 0; i < 80; i++) {
    const h = hijriDari(ms);
    const sekarang = h.y * 12 + h.m - 1;
    if (sekarang > target) ms -= DAY * Math.max(1, h.d);
    else if (sekarang < target) ms += DAY;
    else if (h.d > 1) ms -= (h.d - 1) * DAY;
    else return ms;
  }
  return ms;
}
