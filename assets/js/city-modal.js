/**
 * city-modal.js
 * Modal "Pilih Kota" (vanilla JS, tanpa dependensi).
 * Markup modal dibuat sekali saat pertama kali dibuka lalu dipakai ulang.
 *
 * Pemakaian:
 *   CityModal.open({
 *     currentCity: "KOTA JAKARTA",
 *     onSelect: (city) => console.log(city.id, city.lokasi),
 *   });
 *   CityModal.close();
 */
(() => {
  "use strict";

  const SEARCH_URL = "https://api.myquran.com/v2/sholat/kota/cari/";
  const MIN_CHARS = 2;
  const DEBOUNCE_MS = 300;

  const toTitleCase = (str = "") =>
    str.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

  const escapeHtml = (str = "") =>
    String(str).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );

  const state = {
    term: "",
    cities: [],
    loading: false,
    error: null,
    currentCity: "",
    onSelect: null,
  };

  let root = null;
  let els = {};
  let debounceTimer = null;
  let requestId = 0;

  /* ---------- Markup ---------- */

  const MODAL_HTML = `
    <div data-panel class="font-jakarta max-h-[600px] w-full max-w-[500px] overflow-hidden rounded-2xl bg-white shadow-xl">
      <!-- Header -->
      <div class="flex items-center justify-between border-b border-black/10 px-6 py-4">
        <div>
          <h2 class="text-base font-semibold leading-none">Pilih Kota</h2>
          <span class="text-sm text-[#6c6c6c]">Cari kota untuk melihat jadwal sholat di daerahmu</span>
        </div>
        <button type="button" data-close class="transition-colors" aria-label="Tutup dialog">
          <i class="bi bi-x-lg inline-block cursor-pointer text-lg duration-200 hover:scale-110" aria-hidden="true"></i>
        </button>
      </div>

      <!-- Kota saat ini -->
      <div class="flex items-center gap-1 rounded-xl px-6 py-3">
        <span class="text-sm font-medium">Kota saat ini: </span>
        <div class="flex items-center">
          <i class="bi bi-geo-alt-fill text-xs text-ungu" aria-hidden="true"></i>
          <span data-current-city class="ml-1 text-sm font-semibold text-ungu"></span>
        </div>
      </div>

      <!-- Pencarian -->
      <div class="mt-3 px-6">
        <div class="relative mb-4">
          <i class="bi bi-search absolute left-3 top-1/2 -translate-y-1/2 text-base text-[#6c6c6c]" aria-hidden="true"></i>
          <input
            data-search
            type="text"
            autocomplete="off"
            placeholder="Cari nama kota..."
            class="w-full rounded-xl border border-gray-300 py-2.5 pl-10 pr-4 text-sm focus:border-ungu focus:outline-none focus:ring-2 focus:ring-ungu-muda/40"
          />
        </div>

        <!-- Hasil pencarian -->
        <div data-results class="no-scrollbar max-h-[300px] overflow-y-auto pb-4"></div>
      </div>
    </div>
  `;

  const message = (text) =>
    `<div class="pb-4 text-left"><p class="text-sm text-[#6c6c6c]">${escapeHtml(text)}</p></div>`;

  const spinner = `
    <div class="flex items-center justify-center py-8">
      <div class="h-8 w-8 animate-spin rounded-full border-b-2 border-ungu"></div>
    </div>`;

  const cityItem = (city, index) => `
    <button
      type="button"
      data-city-index="${index}"
      class="group w-full cursor-pointer rounded-lg border border-black/10 p-3 text-left shadow-xs transition-colors hover:border-ungu hover:bg-ungu-muda/40"
    >
      <div class="flex items-center">
        <i class="bi bi-geo-alt-fill mr-3 text-sm text-ungu transition-colors" aria-hidden="true"></i>
        <div class="flex w-full flex-row items-center justify-between">
          <p class="text-sm font-medium text-[#6c6c6c] transition-colors group-hover:text-ungu">
            ${escapeHtml(toTitleCase(city.lokasi))}
          </p>
          <p class="text-xs text-gray-500">ID: ${escapeHtml(city.id)}</p>
        </div>
      </div>
    </button>`;

  /* ---------- Render ---------- */

  function renderResults() {
    const { term, cities, loading, error } = state;
    let html = "";

    if (loading) html += spinner;
    if (error) html += message(error);

    if (!loading && !error && term.length < MIN_CHARS) {
      html += message("Masukkan minimal 2 karakter untuk mencari kota");
    }

    if (!loading && !error && cities.length === 0 && term.length >= MIN_CHARS) {
      html += message("Tidak ada kota yang ditemukan");
    }

    if (!loading && cities.length > 0) {
      html += `<div class="space-y-2">${cities.map(cityItem).join("")}</div>`;
    }

    els.results.innerHTML = html;
  }

  function reset() {
    clearTimeout(debounceTimer);
    requestId++; // batalkan permintaan yang masih berjalan
    state.term = "";
    state.cities = [];
    state.loading = false;
    state.error = null;
    if (els.search) els.search.value = "";
  }

  /* ---------- Pencarian ---------- */

  async function searchCities(keyword) {
    const id = ++requestId;
    state.loading = true;
    state.error = null;
    renderResults();

    try {
      const response = await fetch(SEARCH_URL + encodeURIComponent(keyword));
      const data = await response.json();
      if (id !== requestId) return;

      if (data.status && data.data) {
        state.cities = data.data;
      } else {
        state.cities = [];
        state.error = "Kota tidak ditemukan";
      }
    } catch {
      if (id !== requestId) return;
      state.error = "Gagal mencari kota";
      state.cities = [];
    } finally {
      if (id === requestId) {
        state.loading = false;
        renderResults();
      }
    }
  }

  function handleInput(e) {
    state.term = e.target.value;
    clearTimeout(debounceTimer);

    if (state.term.length >= MIN_CHARS) {
      state.loading = true; // spinner tampil selama jeda debounce
      state.error = null;
      renderResults();
      debounceTimer = setTimeout(() => searchCities(state.term), DEBOUNCE_MS);
    } else {
      requestId++;
      state.cities = [];
      state.loading = false;
      state.error = null;
      renderResults();
    }
  }

  function handleResultsClick(e) {
    const btn = e.target.closest("[data-city-index]");
    if (!btn) return;
    const city = state.cities[Number(btn.dataset.cityIndex)];
    if (!city) return;

    const callback = state.onSelect;
    close();
    if (typeof callback === "function") callback(city);
  }

  /* ---------- Buka / tutup ---------- */

  function onKeydown(e) {
    if (e.key === "Escape") close();
  }

  function build() {
    root = document.createElement("div");
    root.className =
      "hidden fixed inset-0 z-[100] items-center justify-center bg-black/40 px-4";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-label", "Pilih kota");
    root.innerHTML = MODAL_HTML;
    document.body.appendChild(root);

    els = {
      search: root.querySelector("[data-search]"),
      results: root.querySelector("[data-results]"),
      currentCity: root.querySelector("[data-current-city]"),
    };

    // Klik di luar panel menutup modal
    root.addEventListener("click", (e) => {
      if (e.target === root) close();
    });
    root.querySelector("[data-close]").addEventListener("click", close);
    els.search.addEventListener("input", handleInput);
    els.results.addEventListener("click", handleResultsClick);
  }

  function open({ currentCity = "", onSelect = null } = {}) {
    if (!root) build();

    state.currentCity = currentCity;
    state.onSelect = onSelect;
    els.currentCity.textContent = toTitleCase(currentCity);

    reset();
    renderResults();

    root.classList.remove("hidden");
    root.classList.add("flex");
    document.addEventListener("keydown", onKeydown);
    els.search.focus();
  }

  function close() {
    if (!root) return;
    root.classList.add("hidden");
    root.classList.remove("flex");
    document.removeEventListener("keydown", onKeydown);
    reset();
    renderResults();
  }

  window.CityModal = { open, close };
})();
