// Kalender sholat bulanan: pilih Masehi/Hijriah, bulan, kota, dan unduh PDF.
// Hash: #kalender
//
// Kota, jadwal, dan tanggal Hijriah memakai modul yang sama dengan kartu jadwal
// sholat dan imsakiyah (city-store.js, city-modal.js, api.js, utils.js), jadi
// kota yang dipilih di mana pun otomatis sama di sini. Kalau belum pernah
// memilih, kota awalnya Jakarta.
import { CityStore } from "../city-store.js";
import { openCityModal } from "../city-modal.js";
import { createDropdown } from "./dropdown-kalender.js";
import { getJadwalBulan } from "../api.js";
import {
  $,
  pad,
  DAY,
  BULAN,
  BULAN_PENDEK,
  BULAN_HIJRI,
  HARI_UTC as HARI,
  escapeHtml as esc,
  title as judulKata,
  hijriDari,
  awalHijri,
} from "../utils.js";

const WAKTU = [
  ["imsak", "Imsak"],
  ["subuh", "Subuh"],
  ["terbit", "Terbit"],
  ["dhuha", "Dhuha"],
  ["dzuhur", "Dzuhur"],
  ["ashar", "Asar"],
  ["maghrib", "Magrib"],
  ["isya", "Isya"],
];
const KOSONG = "--:--";
const MODE_KEY = "kalender.mode";

// jsPDF dimuat hanya saat tombol PDF ditekan
const JSPDF_URL =
  "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
const AUTOTABLE_URL =
  "https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js";

const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

/* ---------- State ---------- */

const hariIni = (() => {
  const d = new Date();
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
})();

const state = {
  mode: "masehi", // "masehi" | "hijri"
  anchor: hariIni, // satu hari di dalam bulan yang tampil (UTC tengah malam)
  kota: CityStore.current(),
  tabel: null, // hasil render terakhir, dipakai untuk PDF
  sibuk: false,
};
try {
  const m = localStorage.getItem(MODE_KEY);
  if (m === "masehi" || m === "hijri") state.mode = m;
} catch {}

// Bulan yang tampil sebagai {y, m} dengan m 0-11, sesuai mode aktif
function periode() {
  if (state.mode === "masehi") {
    const d = new Date(state.anchor);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() };
  }
  const h = hijriDari(state.anchor);
  return { y: h.y, m: h.m - 1 };
}

function aturPeriode(y, m) {
  state.anchor =
    state.mode === "masehi"
      ? Date.UTC(y, m, 15)
      : awalHijri(y, m + 1) + 14 * DAY;
}

function geser(n) {
  const p = periode();
  const idx = p.y * 12 + p.m + n;
  aturPeriode(Math.floor(idx / 12), ((idx % 12) + 12) % 12);
}

// Semua hari (UTC tengah malam) pada bulan yang tampil
function hariBulan() {
  if (state.mode === "masehi") {
    const { y, m } = periode();
    const n = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return Array.from({ length: n }, (_, i) => Date.UTC(y, m, i + 1));
  }
  const { y, m } = periode();
  const out = [];
  for (let ms = awalHijri(y, m + 1); out.length < 31; ms += DAY) {
    const h = hijriDari(ms);
    if (h.y !== y || h.m - 1 !== m) break;
    out.push(ms);
  }
  return out;
}

/* ---------- Teks judul ---------- */

const tglMasehi = (ms) => {
  const d = new Date(ms);
  return `${d.getUTCDate()} ${BULAN_PENDEK[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

function rentangHijri(hari) {
  const a = hijriDari(hari[0]);
  const b = hijriDari(hari[hari.length - 1]);
  const nm = (h) => BULAN_HIJRI[h.m - 1];
  if (a.y === b.y && a.m === b.m) return `${nm(a)} ${a.y} H`;
  if (a.y === b.y) return `${nm(a)} - ${nm(b)} ${a.y} H`;
  return `${nm(a)} ${a.y} - ${nm(b)} ${b.y} H`;
}

function teksJudul(hari) {
  const { y, m } = periode();
  if (state.mode === "masehi") {
    return { judul: `${BULAN[m]} ${y}`, sub: rentangHijri(hari) };
  }
  return {
    judul: `${BULAN_HIJRI[m]} ${y} H`,
    sub: `${tglMasehi(hari[0])} - ${tglMasehi(hari[hari.length - 1])}`,
  };
}

/* ---------- Render ---------- */

const el = {
  mode: document.querySelectorAll("#kal-mode [data-mode]"),
  prev: $("kal-prev"),
  next: $("kal-next"),
  bulan: $("kal-bulan"),
  tahun: $("kal-tahun"),
  kota: $("kal-kota"),
  kotaLabel: $("kal-kota-label"),
  pdf: $("kal-pdf"),
  judul: $("kal-judul"),
  sub: $("kal-sub"),
  body: $("kal-body"),
  status: $("kal-status"),
};
const ddBulan = createDropdown(el.bulan, { onChange: () => ubahPilihan() });
const ddTahun = createDropdown(el.tahun, { onChange: () => ubahPilihan() });
const pdfLabel = el.pdf?.querySelector("[data-label]");
const PDF_LABEL_AWAL = pdfLabel?.textContent ?? "";

function isiSelect(sel, key, opsi, nilai) {
  if (sel.dataset.key !== key) {
    sel.dataset.key = key;
    sel.replaceChildren(
      ...opsi.map(([v, t]) => {
        const o = document.createElement("option");
        o.value = v;
        o.textContent = t;
        return o;
      }),
    );
  }
  sel.value = String(nilai);
}

function renderKontrol() {
  const { y, m } = periode();
  el.mode.forEach((b) =>
    b.setAttribute("aria-pressed", String(b.dataset.mode === state.mode)),
  );

  const namaBulan = state.mode === "masehi" ? BULAN : BULAN_HIJRI;
  ddBulan.setOptions(
    state.mode,
    namaBulan.map((n, i) => [i, n]),
    m,
  );

  const sekarang =
    state.mode === "masehi"
      ? new Date(hariIni).getUTCFullYear()
      : hijriDari(hariIni).y;
  const dari = Math.min(sekarang - 1, y);
  const sampai = Math.max(sekarang + 2, y);
  const tahun = [];
  for (let t = dari; t <= sampai; t++) {
    tahun.push([t, state.mode === "masehi" ? String(t) : `${t} H`]);
  }
  ddTahun.setOptions(`${state.mode}:${dari}-${sampai}`, tahun, y);
}

function renderKota() {
  el.kotaLabel.textContent = state.kota.lokasi
    ? judulKata(state.kota.lokasi)
    : "Memuat…";
  el.kota.setAttribute(
    "aria-label",
    `Pilih kota, saat ini ${state.kota.lokasi || "belum diketahui"}`,
  );
}

function setStatus(teks) {
  el.status.textContent = teks;
}

function setSibuk(sibuk) {
  state.sibuk = sibuk;
  el.pdf.disabled = sibuk || !state.tabel;
  if (pdfLabel) pdfLabel.textContent = sibuk ? "Menyiapkan…" : PDF_LABEL_AWAL;
}

function barisHtml(r) {
  const [utama, kedua] = r.sel;
  const kelas = r.hariIni
    ? "bg-ungu-muda/40 font-semibold"
    : r.jumat
      ? "bg-black/[0.03]"
      : "";
  return `
    <tr class="border-b border-black/10 last:border-0 ${kelas}">
      <th scope="row" class="whitespace-nowrap px-3 py-2 text-left font-medium">
        ${esc(utama)}
        <span class="block text-xs font-normal text-[#6c6c6c]">${esc(kedua)}</span>
      </th>
      ${r.waktu
        .map(
          (w) =>
            `<td class="px-2 py-2 text-center tabular-nums">${esc(w)}</td>`,
        )
        .join("")}
    </tr>`;
}

let urutan = 0; // abaikan respons lama kalau user sudah pindah

async function muat() {
  const tiket = ++urutan;
  const hari = hariBulan();
  const { judul, sub } = teksJudul(hari);

  renderKontrol();
  renderKota();
  el.judul.textContent = judul;
  el.sub.textContent = sub;
  state.tabel = null;
  setSibuk(false);
  setStatus("Memuat jadwal…");
  el.body.replaceChildren();

  // satu bulan Hijriah bisa menyeberang dua bulan Masehi
  const bulanMasehi = [
    ...new Set(
      hari.map((ms) => {
        const d = new Date(ms);
        return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`;
      }),
    ),
  ];
  const hasil = await Promise.allSettled(
    bulanMasehi.map((ym) => {
      const [y, m] = ym.split("-").map(Number);
      return getJadwalBulan(state.kota.id, y, m);
    }),
  );
  if (tiket !== urutan) return;

  const peta = new Map();
  hasil.forEach((r) => {
    if (r.status !== "fulfilled") return;
    if (!state.kota.lokasi && r.value.lokasi) {
      state.kota.lokasi = r.value.lokasi;
      renderKota();
      CityStore.set(state.kota); // simpan nama lokasi yang baru diketahui
    }
    r.value.jadwal.forEach((d) => peta.set(d.date, d));
  });

  if (peta.size === 0) {
    setStatus("Jadwal belum tersedia untuk kota atau bulan ini.");
    return;
  }

  const baris = hari.map((ms) => {
    const d = peta.get(iso(ms)) || {};
    const h = hijriDari(ms);
    const masehi = `${HARI.format(ms)}, ${new Date(ms).getUTCDate()} ${BULAN_PENDEK[new Date(ms).getUTCMonth()]}`;
    const hijri = `${h.d} ${BULAN_HIJRI[h.m - 1]}`;
    return {
      masehi,
      hijri,
      sel:
        state.mode === "masehi"
          ? [masehi, `${hijri} ${h.y} H`]
          : [`${hijri} ${h.y} H`, `${masehi} ${new Date(ms).getUTCFullYear()}`],
      waktu: WAKTU.map(([k]) => d[k] || KOSONG),
      hariIni: ms === hariIni,
      jumat: new Date(ms).getUTCDay() === 5,
    };
  });

  el.body.innerHTML = baris.map(barisHtml).join("");
  state.tabel = { baris, judul, sub, mode: state.mode, hari };
  setSibuk(false);
  setStatus(
    hasil.some((r) => r.status === "rejected")
      ? "Sebagian jadwal gagal dimuat. Coba ganti bulan lalu kembali lagi."
      : "",
  );
}

/* ---------- PDF ---------- */

const skrip = new Map();
function muatSkrip(url) {
  if (!skrip.has(url)) {
    skrip.set(
      url,
      new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = url;
        s.onload = resolve;
        s.onerror = () => {
          skrip.delete(url);
          reject(new Error(`Gagal memuat ${url}`));
        };
        document.head.appendChild(s);
      }),
    );
  }
  return skrip.get(url);
}

// Warna tema (bg-ungu) dibaca dari CSS supaya PDF seragam dengan situs
function warnaTema() {
  const cadangan = [91, 60, 196];
  try {
    const probe = document.createElement("span");
    probe.className = "bg-ungu";
    probe.style.display = "none";
    document.body.appendChild(probe);
    const c = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(c);
    if (m && (m[4] === undefined || Number(m[4]) > 0)) {
      return [Number(m[1]), Number(m[2]), Number(m[3])];
    }
  } catch {}
  return cadangan;
}

const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

async function unduhPdf() {
  const t = state.tabel;
  if (!t || state.sibuk) return;
  setSibuk(true);
  setStatus("");

  try {
    await muatSkrip(JSPDF_URL);
    await muatSkrip(AUTOTABLE_URL);
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });
    const W = doc.internal.pageSize.getWidth();
    const warna = warnaTema();
    const kota = judulKata(state.kota.lokasi || "");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.setTextColor(...warna);
    doc.text("Jadwal Sholat Bulanan", W / 2, 16, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.setTextColor(40);
    doc.text(`Untuk wilayah ${kota} dan sekitarnya`, W / 2, 23, {
      align: "center",
    });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(
      t.mode === "masehi"
        ? `${t.judul} M  |  ${t.sub}`
        : `${t.judul}  |  ${t.sub} M`,
      W / 2,
      29,
      { align: "center" },
    );

    const masehiDulu = t.mode === "masehi";
    const kepala = masehiDulu
      ? ["Tanggal (M)", "Tanggal (H)"]
      : ["Tanggal (H)", "Tanggal (M)"];

    doc.autoTable({
      startY: 34,
      margin: { left: 10, right: 10 },
      head: [[...kepala, ...WAKTU.map(([, n]) => n)]],
      body: t.baris.map((r) => [
        masehiDulu ? r.masehi : r.hijri,
        masehiDulu ? r.hijri : r.masehi,
        ...r.waktu,
      ]),
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: 8,
        cellPadding: 1.4,
        halign: "center",
        valign: "middle",
        lineColor: [215, 215, 215],
        lineWidth: 0.1,
        textColor: 30,
      },
      headStyles: { fillColor: warna, textColor: 255, fontStyle: "bold" },
      columnStyles: {
        0: { halign: "left", cellWidth: 32 },
        1: { halign: "left", cellWidth: 26 },
      },
      didParseCell: (d) => {
        if (d.section === "body" && t.baris[d.row.index]?.jumat) {
          d.cell.styles.fillColor = [238, 238, 246];
          d.cell.styles.fontStyle = "bold";
        }
      },
    });

    const y = doc.lastAutoTable.finalY + 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(110);
    doc.text(
      "Baris Jumat diberi warna. Waktu setempat. Sumber data: api.myquran.com",
      10,
      y,
    );

    const periodeFile = (() => {
      const { y, m } = periode();
      return `${y}-${pad(m + 1)}`;
    })();
    doc.save(
      `kalender-sholat-${slug(kota) || "kota"}-${t.mode === "masehi" ? "masehi" : "hijriah"}-${periodeFile}.pdf`,
    );
  } catch (err) {
    console.error(err);
    setStatus("Gagal membuat PDF. Periksa koneksi internet lalu coba lagi.");
  } finally {
    setSibuk(false);
  }
}

/* ---------- Kota: sama dengan jadwal sholat ---------- */

// Dipanggil CityStore tiap kota berubah (modal, kartu jadwal, tab lain)
CityStore.subscribe((k) => {
  const beda = k.id !== state.kota.id;
  state.kota = {
    id: k.id,
    lokasi: k.lokasi || (beda ? "" : state.kota.lokasi),
  };
  if (beda && mulai) muat();
  else renderKota();
});

el.kota.addEventListener("click", () => {
  openCityModal({
    currentCity: state.kota.lokasi,
    onSelect: (k) => CityStore.set(k), // hasilnya ditangani langganan di atas
  });
});

/* ---------- Kontrol ---------- */

el.mode.forEach((b) =>
  b.addEventListener("click", () => {
    if (b.dataset.mode === state.mode) return;
    state.mode = b.dataset.mode;
    try {
      localStorage.setItem(MODE_KEY, state.mode);
    } catch {}
    muat();
  }),
);
el.prev.addEventListener("click", () => {
  geser(-1);
  muat();
});
el.next.addEventListener("click", () => {
  geser(1);
  muat();
});
const ubahPilihan = () => {
  aturPeriode(Number(ddTahun.value), Number(ddBulan.value));
  muat();
};
el.bulan.addEventListener("change", ubahPilihan);
el.tahun.addEventListener("change", ubahPilihan);
el.pdf.addEventListener("click", unduhPdf);

/* ---------- Mulai ---------- */

// Jadwal baru diambil saat panel pertama kali dibuka
renderKontrol();
renderKota();
el.pdf.disabled = true;

const panel = document.querySelector('[data-panel="kalender"]');
let mulai = false;
const start = () => {
  if (mulai) return;
  mulai = true;
  muat();
};
if (panel && "IntersectionObserver" in window) {
  const io = new IntersectionObserver((entri) => {
    if (entri.some((e) => e.isIntersecting)) {
      io.disconnect();
      start();
    }
  });
  io.observe(panel);
} else {
  start();
}
