// Hash: #hadis/arbain, #hadis/bm, #hadis/perawi/bukhari, detail: tambah /nomor
import { $ } from "../utils.js";
import { getArbain, getHadis, PERAWI } from "../api.js";

const PER_HALAMAN = 20;
const tpl = $("hadis-item");
let arbain;
let halaman = 1;
let jumlahHalamanAktif = null; // null selama total belum diketahui
let dasarAktif = "";
let urutan = 0; // abaikan respons lama kalau user sudah pindah

const namaKitab = (kitab) => PERAWI[kitab] ?? "Bulughul Maram";

function baca() {
  const [, jenis = "arbain", a, b] = location.hash.slice(1).split("/");
  if (jenis === "perawi") {
    const kitab = PERAWI[a] ? a : "bukhari";
    return {
      jenis,
      kitab,
      nomor: Number(b) || 0,
      dasar: `#hadis/perawi/${kitab}`,
    };
  }
  const j = jenis === "bm" ? "bm" : "arbain";
  return { jenis: j, kitab: j, nomor: Number(a) || 0, dasar: `#hadis/${j}` };
}

function item(dasar, nomor, judul) {
  const node = tpl.content.firstElementChild.cloneNode(true);
  node.href = `${dasar}/${nomor}`;
  node.querySelector('[data-f="nomor"]').textContent = nomor;
  node.querySelector('[data-f="judul"]').textContent = judul;
  return node;
}

const cari = $("hadis-search");
const norm = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

function renderArbain(dasar) {
  const q = norm(cari.value);
  const hasil = arbain.filter(
    (h) =>
      norm(h.judul).includes(q) ||
      norm(h.arti).includes(q) ||
      String(h.nomor) === q,
  );
  $("hadis-list").replaceChildren(
    ...hasil.map((h) => item(dasar, h.nomor, h.judul)),
  );
  $("hadis-status").textContent = hasil.length ? "" : "Hadis tidak ditemukan.";
}

async function tampilList({ jenis, kitab, dasar }, tiket) {
  const list = $("hadis-list");
  const status = $("hadis-status");
  list.replaceChildren();
  status.textContent = "";

  if (jenis === "arbain") {
    status.textContent = "Memuat hadis...";
    arbain ??= await getArbain();
    if (tiket !== urutan) return;
    renderArbain(dasar);
  } else {
    tampilHalaman(kitab, dasar);
    const total = await getTotal(kitab);
    if (total && tiket === urutan) tampilHalaman(kitab, dasar, total);
  }
}

function tampilHalaman(kitab, dasar, total) {
  const awal = (halaman - 1) * PER_HALAMAN + 1;
  const akhir = Math.min(awal + PER_HALAMAN - 1, total ?? Infinity);
  const items = [];
  for (let n = awal; n <= akhir; n++) {
    items.push(item(dasar, n, `${namaKitab(kitab)} No. ${n}`));
  }
  $("hadis-list").replaceChildren(...items);

  jumlahHalamanAktif = total ? Math.ceil(total / PER_HALAMAN) : null;
  renderNomorHalaman();

  const f = (n) => n.toLocaleString("id-ID");
  const tampil = akhir - awal + 1;
  $("hadis-hal").textContent = total
    ? `Halaman ${f(halaman)} dari ${f(jumlahHalamanAktif)} | Menampilkan: ${f(tampil)} hadis dari total ${f(total)} hadis`
    : `Halaman ${f(halaman)} | Menampilkan: ${f(tampil)} hadis`;
}

// Daftar nomor halaman: angka, atau "…" untuk bagian yang dilompati.
// 13 halaman, aktif 3  -> 1 2 3 4 … 10 11 12 13
// 13 halaman, aktif 7  -> 1 … 6 7 8 … 13
// 13 halaman, aktif 12 -> 1 2 3 4 … 10 11 12 13 (cermin dari awal)
function daftarHalaman(aktif, jumlah) {
  const tampil = [
    ...new Set(
      [1, 2, aktif, jumlah - 1, jumlah].filter((p) => p >= 1 && p <= jumlah),
    ),
  ].sort((a, b) => a - b);

  const hasil = [];
  tampil.forEach((p, i) => {
    const sebelum = tampil[i - 1];
    if (sebelum !== undefined) {
      const selisih = p - sebelum;
      if (selisih === 2) hasil.push(sebelum + 1);
      else if (selisih > 2) hasil.push("…");
    }
    hasil.push(p);
  });
  return hasil;
}

const KELAS_NOMOR =
  "min-w-7 h-7 px-2 rounded-md text-sm text-[#6c6c6c] hover:bg-black/5 " +
  "aria-[current=page]:bg-ungu cursor-pointer aria-[current=page]:font-medium aria-[current=page]:text-white";

function renderNomorHalaman() {
  const jumlah = jumlahHalamanAktif;
  const daftar = jumlah ? daftarHalaman(halaman, jumlah) : [halaman];

  $("hadis-pages").replaceChildren(
    ...daftar.map((p) => {
      if (p === "…") {
        const s = document.createElement("span");
        s.textContent = "…";
        s.className = "px-2 text-neutral-500 select-none";
        s.setAttribute("aria-hidden", "true");
        return s;
      }
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = p;
      b.dataset.hal = p;
      b.className = KELAS_NOMOR;
      b.setAttribute("aria-label", `Halaman ${p}`);
      if (p === halaman) b.setAttribute("aria-current", "page");
      return b;
    }),
  );

  $("hadis-prev").disabled = halaman === 1;
  $("hadis-next").disabled = halaman === jumlah;
  $("hadis-goto-input").max = jumlah ?? "";
}

function keHalaman(n) {
  if (!Number.isInteger(n) || n < 1) return;
  if (jumlahHalamanAktif) n = Math.min(n, jumlahHalamanAktif);
  if (n === halaman) return;
  halaman = n;
  window.scrollTo({ top: $("hadis-list").offsetTop, behavior: "smooth" });
  route();
}

// Total dicari dengan binary search (sekitar 15 request), lalu disimpan.
// Kalau ada gangguan (mis. 429), total tidak ditampilkan dan tidak disimpan.
const hitungan = {};
function getTotal(kitab) {
  const CK = `hadis:total:${kitab}`;
  try {
    const c = Number(localStorage.getItem(CK));
    if (c) return Promise.resolve(c);
  } catch {}

  return (hitungan[kitab] ??= (async () => {
    let bawah = 1; // nomor terbesar yang pasti ada
    let atas = 32768; // nomor yang dianggap pasti tidak ada
    await getHadis(kitab, bawah);
    while (atas - bawah > 1) {
      const tengah = Math.floor((bawah + atas) / 2);
      try {
        await getHadis(kitab, tengah);
        bawah = tengah;
      } catch (err) {
        if (!/^Data kosong|HTTP 404/.test(err.message)) throw err;
        atas = tengah;
      }
    }
    try {
      localStorage.setItem(CK, bawah);
    } catch {}
    return bawah;
  })().catch((err) => {
    console.warn("Total hadis gagal dihitung:", err);
    delete hitungan[kitab];
    return null;
  }));
}

async function route() {
  if (!location.hash.startsWith("#hadis")) return;
  const r = baca();
  const tiket = ++urutan;
  if (r.dasar !== dasarAktif) {
    halaman = 1;
    dasarAktif = r.dasar;
    cari.value = "";
    cari.placeholder =
      r.jenis === "arbain"
        ? "Cari judul, isi, atau nomor hadis..."
        : "Ketik nomor hadis lalu tekan Enter";
  }

  document.querySelectorAll("[data-jenis]").forEach((el) => {
    el.setAttribute("aria-selected", String(el.dataset.jenis === r.jenis));
  });
  $("hadis-perawi").classList.toggle("hidden", r.jenis !== "perawi");
  bukaMenu(false);
  $("perawi-label").textContent = PERAWI[r.kitab] ?? "";
  document.querySelectorAll("#perawi-menu a").forEach((el) => {
    el.setAttribute("aria-current", String(el.dataset.kitab === r.kitab));
  });
  $("hadis-view-list").classList.toggle("hidden", r.nomor > 0);
  $("hadis-view-detail").classList.toggle("hidden", r.nomor === 0);
  $("hadis-nav-nomor").classList.toggle("hidden", r.jenis === "arbain");

  try {
    if (!r.nomor) return await tampilList(r, tiket);

    $("hadis-kembali").href = r.dasar;
    $("hadis-judul").textContent = "Memuat hadis...";
    $("hadis-arab").textContent = "";
    $("hadis-arti").textContent = "";
    window.scrollTo(0, 0);

    let hadis;
    if (r.jenis === "arbain") {
      arbain ??= await getArbain();
      hadis = arbain[r.nomor - 1];
    } else {
      hadis = await getHadis(r.kitab, r.nomor);
    }
    if (tiket !== urutan) return;
    if (!hadis) throw new Error("Nomor tidak ada");

    $("hadis-judul").textContent =
      r.jenis === "arbain"
        ? hadis.judul
        : `${namaKitab(r.kitab)} No. ${r.nomor}`;
    $("hadis-arab").textContent = hadis.arab;
    $("hadis-arti").textContent = hadis.arti ?? "";
  } catch (err) {
    console.error(err);
    if (tiket !== urutan) return;
    $(r.nomor ? "hadis-judul" : "hadis-status").textContent =
      err.message.startsWith("Data kosong")
        ? `Hadis nomor ${r.nomor} tidak ditemukan.`
        : "Gagal memuat hadis.";
  }
}

// dropdown custom 9 perawi
function bukaMenu(buka) {
  $("perawi-menu").classList.toggle("hidden", !buka);
  $("perawi-tombol").setAttribute("aria-expanded", String(buka));
}

$("perawi-menu").replaceChildren(
  ...Object.entries(PERAWI).map(([kunci, nama]) => {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = `#hadis/perawi/${kunci}`;
    a.dataset.kitab = kunci;
    a.textContent = nama;
    a.className =
      "block rounded-xl px-4 py-2 text-sm hover:bg-black/5 aria-[current=true]:bg-ungu aria-[current=true]:text-white";
    a.addEventListener("click", () => bukaMenu(false));
    li.appendChild(a);
    return li;
  }),
);

$("perawi-tombol").addEventListener("click", () => {
  bukaMenu($("perawi-menu").classList.contains("hidden"));
});
document.addEventListener("click", (e) => {
  if (!$("hadis-perawi").contains(e.target)) bukaMenu(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") bukaMenu(false);
});

$("hadis-prev").addEventListener("click", () => keHalaman(halaman - 1));
$("hadis-next").addEventListener("click", () => keHalaman(halaman + 1));
$("hadis-pages").addEventListener("click", (e) => {
  const b = e.target.closest("[data-hal]");
  if (b) keHalaman(Number(b.dataset.hal));
});
$("hadis-goto").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = $("hadis-goto-input");
  keHalaman(Number(input.value));
  input.value = "";
});
cari.addEventListener("input", () => {
  const r = baca();
  if (r.jenis === "arbain" && arbain) renderArbain(r.dasar);
});
cari.addEventListener("keydown", (e) => {
  const r = baca();
  const n = Number(cari.value.trim());
  if (
    e.key === "Enter" &&
    r.jenis !== "arbain" &&
    Number.isInteger(n) &&
    n > 0
  ) {
    location.hash = `${r.dasar}/${n}`;
  }
});

window.addEventListener("hashchange", route);
route();
