import { $ } from "../utils.js";
import { getHusna } from "../api.js";

const elList = $("husna-list");
const elStatus = $("husna-status");
const elSearch = $("husna-search");
const tpl = $("husna-item");
let all = [];

const norm = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

function render(list) {
  const frag = document.createDocumentFragment();
  list.forEach((d) => {
    const node = tpl.content.firstElementChild.cloneNode(true);
    for (const f of ["nomor", "arab", "latin", "arti"]) {
      node.querySelector(`[data-f="${f}"]`).textContent = d[f] ?? "";
    }
    frag.appendChild(node);
  });
  elList.replaceChildren(frag);
  elStatus.textContent = list.length ? "" : "Nama tidak ditemukan.";
}

elSearch.addEventListener("input", () => {
  const q = norm(elSearch.value);
  render(
    all.filter((d) => norm(d.latin).includes(q) || norm(d.arti).includes(q)),
  );
});

(async function init() {
  elStatus.textContent = "Memuat Asmaul Husna...";
  try {
    all = await getHusna();
    render(all);
  } catch (err) {
    console.error(err);
    elStatus.textContent = "Gagal memuat Asmaul Husna. Coba lagi nanti.";
  }
})();
