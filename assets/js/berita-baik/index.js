// berita.js
// Mengisi grid kartu berita dan grid kartu video dari file datanya, memakai
// markup kartu di <template> pada HTML (desain tetap diatur di HTML, bukan di sini).
//
// BERITA (data-artikel.js):
//   <div data-berita data-limit="3" class="grid ..."></div>
//   <template data-berita-template> ...satu kartu... </template>
//   Slot: data-slot="gambar" | "judul" | "kategori" | "link"
//
// VIDEO / KONTEN BERGAMBAR (data-video.js): kartu gambar yang mengarah ke link
//   <div data-video data-tipe="landscape" data-limit="4" class="grid ...">
//     <template data-video-template> <a data-slot="link"> ...satu kartu... </a> </template>
//   </div>
//   Slot: data-slot="link" | "gambar" | "judul" | "kategori"
//   data-tipe = "landscape" (bawaan) atau "portrait"; cocok dengan field tipe di data.
//   Satu halaman boleh punya beberapa grid, masing-masing dengan template sendiri.
//   Gambar kosong + link YouTube -> thumbnail YouTube dipakai otomatis.
//
// data-limit (opsional) = jumlah kartu yang ditampilkan; tanpa itu semua tampil.
// Kalau akar template berupa <a data-slot="link">, href diisi dari field url.
import { BERITA } from "./data-artikel.js";
import { VIDEO } from "./data-video.js";

/* ===================== BERITA ===================== */
const GAMBAR_CADANGAN = "/assets/images/berita-baik/berita1.png";

const grid = document.querySelector("[data-berita]");
const tpl = document.querySelector("[data-berita-template]");

function kartu(item) {
  const node = tpl.content.firstElementChild.cloneNode(true);
  const slot = (nama) => node.querySelector(`[data-slot="${nama}"]`);

  const gambar = slot("gambar");
  if (gambar) {
    gambar.src = item.gambar;
    // gambar belum ada -> pakai gambar cadangan (sekali saja, agar tidak berulang)
    gambar.addEventListener(
      "error",
      () => {
        if (!gambar.src.endsWith(GAMBAR_CADANGAN)) gambar.src = GAMBAR_CADANGAN;
      },
      { once: true },
    );
  }
  const judul = slot("judul");
  if (judul) judul.textContent = item.judul;
  const kategori = slot("kategori");
  if (kategori) kategori.textContent = item.kategori;

  const link = node.matches('[data-slot="link"]') ? node : slot("link");
  if (link && item.url) link.setAttribute("href", item.url);

  return node;
}

if (grid && tpl) {
  const batas = Number(grid.dataset.limit) || BERITA.length;
  const urut = [...BERITA].sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  grid.replaceChildren(...urut.slice(0, batas).map(kartu));
}

/* ===================== VIDEO (GAMBAR + LINK) ===================== */
// Placeholder abu-abu bila gambar tidak ada / gagal dimuat (tanpa file luar)
const GAMBAR_KOSONG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"><rect width="16" height="9" fill="#d4d4d8"/></svg>',
  );

// ID YouTube dari link; null kalau bukan link YouTube
function idYoutube(v) {
  try {
    const u = new URL(String(v ?? "").trim());
    const host = u.hostname.replace(/^www\./, "");
    if (host !== "youtu.be" && !host.endsWith("youtube.com")) return null;
    const id =
      host === "youtu.be"
        ? u.pathname.slice(1)
        : u.searchParams.get("v") || u.pathname.split("/").pop();
    return /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

// Link hanya boleh http(s) agar "javascript:" dan sejenisnya tidak lolos
function urlAman(v) {
  const teks = String(v ?? "").trim();
  if (!teks) return null;
  try {
    const u = new URL(teks, location.href);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}

function kartuVideo(tplVideo, item) {
  const node = tplVideo.content.firstElementChild.cloneNode(true);
  const slot = (nama) => node.querySelector(`[data-slot="${nama}"]`);

  const gambar = slot("gambar");
  if (gambar) {
    const yt = idYoutube(item.url);
    gambar.src =
      item.gambar ||
      (yt ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` : GAMBAR_KOSONG);
    gambar.alt = item.judul;
    gambar.loading = "lazy";
    gambar.addEventListener(
      "error",
      () => {
        if (gambar.src !== GAMBAR_KOSONG) gambar.src = GAMBAR_KOSONG;
      },
      { once: true },
    );
  }
  const judul = slot("judul");
  if (judul) judul.textContent = item.judul;
  const kategori = slot("kategori");
  if (kategori) kategori.textContent = item.kategori ?? "";

  const link = node.matches('[data-slot="link"]') ? node : slot("link");
  const href = urlAman(item.url);
  if (link && href) {
    link.setAttribute("href", href);
    link.setAttribute("target", "_blank");
    link.setAttribute("rel", "noopener noreferrer");
    link.setAttribute("aria-label", `Buka: ${item.judul}`);
  }

  return node;
}

document.querySelectorAll("[data-video]").forEach((gridVideo) => {
  const tplVideo = gridVideo.querySelector("[data-video-template]");
  if (!tplVideo) return;

  const tipe = gridVideo.dataset.tipe || "landscape";
  const valid = VIDEO.filter((d) => (d.tipe || "landscape") === tipe).sort(
    (a, b) => (b.tanggal ?? "").localeCompare(a.tanggal ?? ""),
  );
  const batas = Number(gridVideo.dataset.limit) || valid.length;

  if (valid.length) {
    gridVideo.replaceChildren(
      ...valid.slice(0, batas).map((d) => kartuVideo(tplVideo, d)),
    );
  } else {
    const p = document.createElement("p");
    p.className = "text-sm text-[#6c6c6c]";
    p.textContent = "Belum ada konten.";
    gridVideo.replaceChildren(p);
  }
});
