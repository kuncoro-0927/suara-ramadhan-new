import { $ } from "../utils.js";

const URL_TAHLIL = "https://islamic-api-zhirrr.vercel.app/api/tahlil";
const CK = "tahlil:v1";

const elList = $("tahlil-list");
const tpl = $("tahlil-item");
let sudahDimuat = false;

async function getTahlil() {
  try {
    const c = JSON.parse(localStorage.getItem(CK));
    if (c?.length) return c;
  } catch {}

  const res = await fetch(URL_TAHLIL);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { data } = await res.json();
  if (!data?.length || !data[0].arabic) {
    throw new Error("Struktur data tidak dikenali");
  }
  try {
    localStorage.setItem(CK, JSON.stringify(data));
  } catch {}
  return data;
}

function paragraf(teks, kelas) {
  const p = document.createElement("p");
  p.textContent = teks ?? "";
  p.className = kelas;
  return p;
}

function buatKartu(b) {
  const node = tpl.content.firstElementChild.cloneNode(true);
  node.querySelector('[data-f="judul"]').textContent = b.title;

  const arab = paragraf(
    b.arabic,
    "text-right font-['Noto_Naskh_Arabic'] text-ungu text-3xl leading-loose",
  );
  arab.dir = "rtl";
  arab.lang = "ar";
  node
    .querySelector('[data-f="isi"]')
    .replaceChildren(arab, paragraf(b.translation, "text-sm text-[#6c6c6c]"));
  return node;
}

async function muat() {
  if (location.hash !== "#tahlil" || sudahDimuat) return;
  sudahDimuat = true;
  elList.textContent = "Memuat tahlil...";
  try {
    const data = await getTahlil();
    elList.replaceChildren(...data.map(buatKartu));
  } catch (err) {
    console.error(err);
    elList.textContent =
      "Gagal memuat tahlil. Buka tab ini lagi untuk mencoba ulang.";
    sudahDimuat = false;
  }
}

window.addEventListener("hashchange", muat);
muat();
