// Tombol: <button data-tab="quran">, panel: <div data-panel="quran">
const tombol = document.querySelectorAll("[data-tab]");
const panel = document.querySelectorAll("[data-panel]");

function buka(nama) {
  panel.forEach((p) => p.classList.toggle("hidden", p.dataset.panel !== nama));
  tombol.forEach((t) =>
    t.setAttribute("aria-selected", String(t.dataset.tab === nama)),
  );
}

tombol.forEach((t) =>
  t.addEventListener("click", () => {
    location.hash = t.dataset.tab; // #quran, #doa, #hadis, ...
    buka(t.dataset.tab);
  }),
);

function dariHash() {
  const h = location.hash.slice(1);
  if (h.startsWith("doa")) buka("doa");
  else if (h.startsWith("hadis")) buka("hadis");
  else if (h.startsWith("kalender")) buka("kalender");
  else if (h.startsWith("surat") || h === "quran") buka("quran");
  else if (["husna", "tahlil"].includes(h)) buka(h);
  else buka("quran");
}

window.addEventListener("hashchange", dariHash);
dariHash();
