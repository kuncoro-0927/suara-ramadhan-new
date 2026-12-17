import { pad, ymd, nowInTz } from "./utils.js";

const API = "https://api.myquran.com/v3/sholat";
const QURAN = "https://api.myquran.com/v2/quran";

/* ================= AL-QUR'AN: DAFTAR SURAT ================= */
function normalizeSurah(s) {
  return {
    nomor: Number(s.number),
    latin: s.name_id,
    arab: s.name_short,
    arabPanjang: s.name_long,
    arti: s.translation_id,
    ayat: Number(s.number_of_verses),
    tipe: s.revelation_id, // "Makkiyyah"
    deskripsi: s.tafsir,
    audio: s.audio_url,
  };
}

function extractList(json) {
  const d = json?.data ?? json;
  return (Array.isArray(d) ? d : Object.values(d ?? {})).filter(
    (x) => x && typeof x === "object",
  );
}

export async function getSurahList() {
  const CK = "quran:surah-list:v4";
  try {
    const c = JSON.parse(localStorage.getItem(CK));
    if (c?.length === 114) return c;
  } catch {}

  const res = await fetch(`${QURAN}/surat/semua`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();

  const list = extractList(json).map(normalizeSurah);
  if (!list.length || !list[0].nomor || !list[0].latin) {
    console.warn("Struktur data tidak dikenali", json);
    throw new Error("Struktur data tidak dikenali");
  }

  list.sort((a, b) => a.nomor - b.nomor);
  if (list.length === 114) {
    try {
      localStorage.setItem(CK, JSON.stringify(list));
    } catch {}
  }
  return list;
}

/* ================= AL-QUR'AN: AYAT ================= */
const ADA_ARAB = /[\u0600-\u06FF]/;
export const AYAT_PER_HALAMAN = 25;

const normalizeAyat = (a) => ({
  nomor: Number(a.ayah),
  arab: a.arab,
  latin: (a.latin ?? "").trim(),
  arti: a.text,
  audio: a.audio,
  juz: a.juz ? Number(a.juz) : null,
  page: a.page ? Number(a.page) : null,
});

async function fetchAyatJson(path) {
  const res = await fetch(QURAN + path);
  if (!res.ok) throw new Error(`HTTP ${res.status} di ${path}`);
  const json = await res.json();
  const d = json?.data;
  return Array.isArray(d) ? d : d ? [d] : [];
}

// Format rentang yang dicoba. Hasilnya diverifikasi, lalu format yang berhasil diingat.
const RANGE_FORMATS = [
  (n, a, b) => `/ayat/${n}/${a}-${b}`,
  (n, a, b) => `/ayat/${n}/${a}/${b}`,
];
let rangeMode; // undefined = belum dicoba, -1 = tidak ada, angka = indeks format

async function fetchRange(n, from, to) {
  const want = to - from + 1;
  if (want === 1) return fetchAyatJson(`/ayat/${n}/${from}`);

  if (rangeMode !== -1) {
    const modes = rangeMode === undefined ? RANGE_FORMATS.keys() : [rangeMode];
    for (const i of modes) {
      try {
        const rows = await fetchAyatJson(RANGE_FORMATS[i](n, from, to));
        if (rows.length === want && Number(rows[0].ayah) === from) {
          if (rangeMode === undefined)
            console.log(
              "Format rentang ayat yang berhasil:",
              RANGE_FORMATS[i](1, 1, 7),
            );
          rangeMode = i;
          return rows;
        }
      } catch {}
    }
    if (rangeMode === undefined) {
      rangeMode = -1;
      console.log("Tidak ada endpoint rentang, ayat diambil satu per satu.");
    }
  }

  // cadangan: satu per satu, 5 paralel
  const out = [];
  for (let k = from; k <= to; k += 5) {
    const batch = [];
    for (let j = k; j < Math.min(k + 5, to + 1); j++) {
      batch.push(fetchAyatJson(`/ayat/${n}/${j}`).then((r) => r[0]));
    }
    out.push(...(await Promise.all(batch)));
  }
  return out;
}

/* ================= AUDIO AYAT: MYQURAN V3 ================= */

const QURAN_V3 = "https://api.myquran.com/v3/quran";

async function getAyatAudioV3(nomor, from, to) {
  const firstPage = Math.floor((from - 1) / AYAT_PER_HALAMAN) + 1;
  const lastPage = Math.floor((to - 1) / AYAT_PER_HALAMAN) + 1;

  const pages = [];
  for (let p = firstPage; p <= lastPage; p++) pages.push(p);

  const results = await Promise.all(
    pages.map(async (page) => {
      const res = await fetch(
        `${QURAN_V3}/${nomor}?page=${page}&limit=${AYAT_PER_HALAMAN}`,
      );
      if (!res.ok) {
        throw new Error(`Gagal mengambil audio v3: HTTP ${res.status}`);
      }
      const json = await res.json();
      if (!json.status || !json.data?.ayahs) {
        throw new Error("Data audio MyQuran v3 tidak ditemukan");
      }
      return json.data.ayahs;
    }),
  );

  return results
    .flat()
    .filter((ayah) => {
      const nomorAyat = Number(ayah.ayah_number);
      return nomorAyat >= from && nomorAyat <= to;
    })
    .map((ayah) => ({
      nomor: Number(ayah.ayah_number),
      audio: ayah.audio_url,
    }));
}

export async function getAyatChunk(nomor, from, to) {
  const CK = `quran:ayat:v3-audio:${nomor}:${from}-${to}`;

  try {
    const cached = JSON.parse(localStorage.getItem(CK));
    if (cached?.length) return cached;
  } catch {}

  const rowsV2 = (await fetchRange(nomor, from, to)).filter(Boolean);
  if (!rowsV2.length || !ADA_ARAB.test(rowsV2[0].arab ?? "")) {
    throw new Error("Ayat tidak ditemukan atau struktur berubah");
  }
  const rows = rowsV2.map(normalizeAyat);

  // Kalau audio v3 gagal, teks tetap tampil (tombol putar nonaktif) dan tidak di-cache.
  let audioRows = [];
  try {
    audioRows = await getAyatAudioV3(nomor, from, to);
  } catch (err) {
    console.warn("Audio v3 gagal dimuat:", err);
  }
  const audioMap = new Map(audioRows.map((item) => [item.nomor, item.audio]));

  const result = rows.map((ayat) => ({
    ...ayat,
    audio: audioMap.get(ayat.nomor) || null,
  }));

  if (audioRows.length) {
    try {
      localStorage.setItem(CK, JSON.stringify(result));
    } catch {}
  }
  return result;
}

/* ================= JADWAL SHOLAT ================= */
export async function getHari(loc, offset = 0) {
  const d = nowInTz(loc.tz);
  d.setDate(d.getDate() + offset);
  const date = ymd(d);

  const bulan = await getBulan(loc.id, date.slice(0, 7), loc.tz);
  const hari = bulan.find((h) => h.date === date);
  if (!hari) throw new Error("Jadwal tidak tersedia");
  return hari;
}

export async function cariKota(keyword) {
  const res = await fetch(`${API}/kabkota/cari/${encodeURIComponent(keyword)}`);
  if (!res.ok) throw new Error("Gagal cari kota");
  const json = await res.json();
  return json?.data ?? []; // [{ id, lokasi }]
}

// Endpoint bulanan dibatasi 5 req/menit, jadi di-cache di memori + localStorage
const mem = {};
export async function getBulan(kotaId, ym, tz) {
  const key = `${kotaId}|${ym}|${tz}`;
  if (mem[key]) return mem[key];

  try {
    const c = localStorage.getItem("bulan:" + key);
    if (c) return (mem[key] = JSON.parse(c));
  } catch {}

  const res = await fetch(`${API}/jadwal/${kotaId}/${ym}?tz=${tz}`);
  if (!res.ok) throw new Error("Gagal ambil jadwal");
  const json = await res.json();

  const raw = json?.data?.jadwal ?? json?.data ?? [];
  const arr = Array.isArray(raw) ? raw : Object.values(raw);

  const rows = arr.map((d, i) => ({
    ...d, // imsak, subuh, dzuhur, ashar, maghrib, isya, dst.
    date: /^\d{4}-\d{2}-\d{2}$/.test(d.date) ? d.date : `${ym}-${pad(i + 1)}`,
  }));

  mem[key] = rows;
  try {
    localStorage.setItem("bulan:" + key, JSON.stringify(rows));
  } catch {}
  return rows;
}

/* ================= DOA HARIAN ================= */
const DOA = "https://api.myquran.com/v2/doa";

export async function getDoaList() {
  const CK = "doa:list:v1";
  try {
    const c = JSON.parse(localStorage.getItem(CK));
    if (c?.length) return c;
  } catch {}

  const res = await fetch(`${DOA}/all`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();

  const list = extractList(json)
    .map((d, i) => ({
      nomor: i + 1,
      judul: d.judul || d.title || d.nama || `Doa ${i + 1}`,
      arab: d.doa,
      latin: d.latin,
      arti: d.artinya,
      sumber: d.source || d.ayat,
    }))
    .filter((d) => ADA_ARAB.test(d.arab ?? ""));

  if (!list.length) {
    console.warn("Struktur data doa tidak dikenali", json);
    throw new Error("Struktur data tidak dikenali");
  }
  try {
    localStorage.setItem(CK, JSON.stringify(list));
  } catch {}
  return list;
}

/* ================= HADIS ================= */
const HADIS = "https://api.myquran.com/v2/hadits";

export const PERAWI = {
  bukhari: "Bukhari",
  muslim: "Muslim",
  "abu-daud": "Abu Daud",
  tirmidzi: "Tirmidzi",
  nasai: "Nasa'i",
  "ibnu-majah": "Ibnu Majah",
  ahmad: "Ahmad",
  malik: "Malik",
  darimi: "Darimi",
};

const normalizeHadis = (d, nomor) => ({
  nomor,
  judul: d?.judul || `Hadis No. ${nomor}`,
  arab: d?.arab || d?.ar,
  // bm: terjemahan ada di "id" dan diawali "Hadis No. X"
  arti: String(
    d?.indo || d?.arti || d?.terjemah || (isNaN(d?.id) ? (d?.id ?? "") : ""),
  )
    .replace(/^\s*Hadis No\.?\s*\d+\s*/i, "")
    .trim(),
});

async function fetchHadis(path) {
  const res = await fetch(HADIS + path);
  if (!res.ok) throw new Error(`HTTP ${res.status} di ${path}`);
  const json = await res.json();
  if (!json?.data) throw new Error(`Data kosong di ${path}`);
  return json.data;
}

export async function getArbain() {
  const data = await fetchHadis("/arbain/semua");
  return [].concat(data).map((d, i) => normalizeHadis(d, i + 1));
}

// kitab: "bm" atau kunci PERAWI. Alamat perawi belum pasti, jadi dicoba dua format.
export async function getHadis(kitab, nomor) {
  const paths =
    kitab === "bm"
      ? [`/bm/${nomor}`]
      : [`/${kitab}/${nomor}`, `/perawi/${kitab}/${nomor}`];
  let error;
  for (const path of paths) {
    try {
      const data = await fetchHadis(path);
      const hadis = normalizeHadis(data.contents ?? data, nomor);
      if (ADA_ARAB.test(hadis.arab ?? "")) return hadis;
      console.log("Contoh data hadis:", path, JSON.stringify(data));
      throw new Error("Struktur data tidak dikenali");
    } catch (err) {
      error = err;
    }
  }
  throw error;
}

/* ================= ASMAUL HUSNA ================= */
export async function getHusna() {
  const res = await fetch("https://api.myquran.com/v2/husna/semua");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();

  const list = extractList(json)
    .map((d, i) => ({
      nomor: i + 1,
      arab: d.arab,
      latin: d.latin,
      arti: d.indo || d.arti || d.artinya,
    }))
    .filter((d) => ADA_ARAB.test(d.arab ?? ""));

  if (!list.length) {
    console.log("Contoh data husna:", JSON.stringify(json.data?.[0] ?? json));
    throw new Error("Struktur data tidak dikenali");
  }
  return list;
}

/* ================= JADWAL SHOLAT PER KOTA (v2) =================
 * Id kota di sini adalah id dari pencarian di city-modal.js (CityStore).
 * Dipakai bersama oleh kartu jadwal sholat, hitung mundur, imsakiyah, dan
 * kalender sholat. Satu bulan = satu request, lalu disimpan di memori dan
 * localStorage. (getBulan/getHari/cariKota di atas memakai API v3 dengan id
 * kota yang berbeda.)
 */
const API_V2 = "https://api.myquran.com/v2/sholat";
export const WAKTU_SHOLAT = [
  "imsak",
  "subuh",
  "terbit",
  "dhuha",
  "dzuhur",
  "ashar",
  "maghrib",
  "isya",
];
const BULAN_PREFIX = "jadwal.bulan.";
const bulanMem = new Map(); // "kota.tahun-bulan" -> Promise<{lokasi, daerah, jadwal}>

// Buang cache bulan yang sudah lebih dari 3 bulan lalu agar localStorage tidak menumpuk
let sudahBersih = false;
function bersihkanBulan() {
  if (sudahBersih) return;
  sudahBersih = true;
  try {
    const now = new Date();
    const batas = new Date(now.getFullYear(), now.getMonth() - 3, 1);
    const batasYm = `${batas.getFullYear()}-${pad(batas.getMonth() + 1)}`;
    Object.keys(localStorage).forEach((k) => {
      if (k.startsWith(BULAN_PREFIX) && k.split(".").pop() < batasYm) {
        localStorage.removeItem(k);
      }
    });
  } catch {}
}

export function getJadwalBulan(kotaId, y, m) {
  const ym = `${y}-${pad(m)}`;
  const key = `${kotaId}.${ym}`;
  if (bulanMem.has(key)) return bulanMem.get(key);

  const p = (async () => {
    bersihkanBulan();
    try {
      const c = JSON.parse(localStorage.getItem(BULAN_PREFIX + key));
      if (c?.jadwal?.length) return c;
    } catch {}

    const res = await fetch(`${API_V2}/jadwal/${kotaId}/${y}/${pad(m)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const list = json?.data?.jadwal;
    if (!Array.isArray(list) || !list.length) {
      throw new Error("Jadwal tidak tersedia");
    }

    const hasil = {
      lokasi: json.data.lokasi || "",
      daerah: json.data.daerah || "",
      jadwal: list.map((d, i) => {
        const dm = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(d.tanggal || "");
        const date = /^\d{4}-\d{2}-\d{2}$/.test(d.date)
          ? d.date
          : dm
            ? `${dm[3]}-${pad(dm[2])}-${pad(dm[1])}`
            : `${ym}-${pad(i + 1)}`;
        const baris = { date };
        WAKTU_SHOLAT.forEach((k) => (baris[k] = d[k] || ""));
        return baris;
      }),
    };
    try {
      localStorage.setItem(BULAN_PREFIX + key, JSON.stringify(hasil));
    } catch {}
    return hasil;
  })();

  bulanMem.set(key, p);
  p.catch(() => bulanMem.delete(key)); // gagal -> boleh dicoba lagi
  return p;
}

// Jadwal satu hari (iso = "YYYY-MM-DD"): { lokasi, daerah, date, imsak, subuh, ... }
export async function getJadwalHari(kotaId, iso) {
  const bulan = await getJadwalBulan(
    kotaId,
    Number(iso.slice(0, 4)),
    Number(iso.slice(5, 7)),
  );
  const hari = bulan.jadwal.find((d) => d.date === iso);
  if (!hari) throw new Error(`Jadwal ${kotaId} ${iso} tidak tersedia`);
  return { ...hari, lokasi: bulan.lokasi, daerah: bulan.daerah };
}
