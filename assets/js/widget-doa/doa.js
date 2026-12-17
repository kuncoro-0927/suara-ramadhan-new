import { $, pad } from "../utils.js";
import { getDoaList } from "../api.js";

const viewList = $("doa-view-list");
const viewDetail = $("doa-view-detail");
const elList = $("doa-list");
const elStatus = $("doa-status");
const elSearch = $("doa-search");
const tpl = $("doa-item");

let all = [];
let listScroll = 0;
let inDetail = false;

function render(list) {
  const frag = document.createDocumentFragment();
  list.forEach((d) => {
    const node = tpl.content.firstElementChild.cloneNode(true);
    node.href = `#doa-${d.nomor}`;
    node.querySelector('[data-f="nomor"]').textContent = pad(d.nomor);
    node.querySelector('[data-f="judul"]').textContent = d.judul;
    frag.appendChild(node);
  });
  elList.replaceChildren(frag);
  elStatus.textContent = list.length ? "" : "Doa tidak ditemukan.";
}

function route() {
  if (!location.hash.startsWith("#doa")) return; // bukan urusan doa
  const m = location.hash.match(/^#doa-(\d+)$/);
  const doa = m && all[Number(m[1]) - 1];

  if (doa) {
    if (!inDetail) listScroll = window.scrollY;
    inDetail = true;
    $("doa-judul").textContent = doa.judul;
    $("doa-arab").textContent = doa.arab;
    $("doa-latin").textContent = doa.latin ?? "";
    $("doa-arti").textContent = doa.arti ?? "";
    $("doa-sumber").textContent = doa.sumber ? `Sumber: ${doa.sumber}` : "";
  }

  viewList.classList.toggle("hidden", Boolean(doa));
  viewDetail.classList.toggle("hidden", !doa);
  window.scrollTo(0, doa ? 0 : listScroll);
  if (!doa) inDetail = false;
}

elSearch.addEventListener("input", () => {
  const q = elSearch.value.trim().toLowerCase();
  render(all.filter((d) => d.judul.toLowerCase().includes(q)));
});

(async function init() {
  elStatus.textContent = "Memuat doa...";
  try {
    all = await getDoaList();
    render(all);
    window.addEventListener("hashchange", route);
    route();
  } catch (err) {
    console.error(err);
    elStatus.textContent = "Gagal memuat doa. Coba lagi nanti.";
  }
})();
