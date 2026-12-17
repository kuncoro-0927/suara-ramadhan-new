/**
 * jadwal-sholat.js
 * Kartu jadwal sholat. Kota diambil dan disimpan lewat CityStore
 * (?city=ID, lalu kota tersimpan, lalu data-city-id di #jadwal-sholat, lalu
 * Jakarta), dan kartu ikut berubah kalau kota diganti di tempat lain.
 */
import { CityStore } from "../city-store.js";
import { openCityModal } from "../city-modal.js";
import { getJadwalHari } from "../api.js";
import {
  title as toTitleCase,
  escapeHtml,
  BULAN,
  formatHijri,
} from "../utils.js";
import { PrayerIcons } from "./data-icons.js";

function main() {
  const TICK_MS = 30000;

  // key = nama field di respons API, icon = kunci di PrayerIcons (prayer-icons.js)
  const PRAYERS = [
    { name: "Imsyak", key: "imsak", icon: "imsak" },
    { name: "Subuh", key: "subuh", icon: "subuh" },
    { name: "Terbit", key: "terbit", icon: "terbit" },
    { name: "Dhuha", key: "dhuha", icon: "dhuha" },
    { name: "Dzuhur", key: "dzuhur", icon: "dzuhur" },
    { name: "Asar", key: "ashar", icon: "asar" },
    { name: "Magrib", key: "maghrib", icon: "maghrib" },
    { name: "Isya", key: "isya", icon: "isya" },
  ];

  const getPrayerIcon = (item) => {
    const key = String(item.icon || item.name || "")
      .toLowerCase()
      .trim();
    return PrayerIcons[key] ?? null;
  };

  /* ---------- Helper ---------- */

  const toMinutes = (t) => {
    if (!t) return null;
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  };

  const formatMasehiFull = (d = new Date()) =>
    `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;

  const todayISO = (d = new Date()) => {
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${mm}-${dd}`;
  };

  // Hari + tanggal Hijriah (utils.js, ikut HIJRI_OFFSET)
  function getTanggalHijri(date = new Date()) {
    const hari = new Intl.DateTimeFormat("id-ID", { weekday: "long" }).format(
      date,
    );
    const ms = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    return { hari, hijri: formatHijri(ms) };
  }

  /* ---------- State & elemen ---------- */

  const root = document.getElementById("jadwal-sholat");
  if (!root) return;

  const els = {
    cityBtn: root.querySelector("#city-btn"),
    cityLabel: root.querySelector("#city-label"),
    date: root.querySelector("#tanggal-label"),
    grid: root.querySelector("#prayer-grid"),
  };

  const state = {
    jadwal: null,
    tanggalHijri: null,
    city: CityStore.current(),
    nowMinutes: null,
  };

  let jadwalRequestId = 0;
  let lastSignature = "";

  /* ---------- Render ---------- */

  function renderCity() {
    els.cityLabel.textContent = toTitleCase(state.city.lokasi) || "Memuat…";
    els.cityBtn.setAttribute(
      "aria-label",
      `Pilih kota, saat ini ${state.city.lokasi}`,
    );
  }

  function renderDate() {
    const h = state.tanggalHijri;
    els.date.textContent = h
      ? `${h.hari}, ${h.hijri} | ${formatMasehiFull()}`
      : "";
  }

  function renderPrayers() {
    const items = PRAYERS.map((p) => ({
      ...p,
      value: state.jadwal?.[p.key] ?? null,
    }));

    let nextName = null;
    if (state.nowMinutes !== null && state.jadwal) {
      const next = items.find((p) => toMinutes(p.value) > state.nowMinutes);
      nextName = (next ?? items[0]).name;
    }

    // Lewati render ulang kalau tidak ada yang berubah, supaya animasi ikon
    // tidak mulai dari awal setiap 30 detik.
    const signature = JSON.stringify([items.map((p) => p.value), nextName]);
    if (signature === lastSignature) return;
    lastSignature = signature;

    els.grid.innerHTML = items
      .map((item) => {
        const isNext = item.name === nextName;
        const renderIcon = getPrayerIcon(item);
        const label = `${item.name} ${item.value || "belum tersedia"}${isNext ? ", berikutnya" : ""}`;

        return `
          <div
            role="listitem"
            aria-label="${escapeHtml(label)}"
            class="relative flex flex-col items-center justify-center rounded-xl border p-4 text-center font-semibold transition-colors hover:border-ungu hover:shadow-xs ${
              isNext ? "border-ungu bg-ungu-muda/40" : "border-black/20"
            }"
          >
            ${
              isNext
                ? `<span class="absolute -top-2.5 left-1/2 inline-flex h-5 -translate-x-1/2 items-center whitespace-nowrap rounded-xl bg-ungu px-2.5 text-[10px] text-white">Berikutnya</span>`
                : ""
            }

            <div class="leading-none">
              <span class="text-[14px] font-semibold transition-colors ${
                isNext ? " text-ungu" : "text-[#6c6c6c]"
              }">${escapeHtml(item.name)}</span>
            </div>

            <div class="flex flex-1 items-center justify-center py-2">
              ${renderIcon ? renderIcon({ size: 38 }) : ""}
            </div>

            <div>
              <span class="text-[14px] font-semibold tabular-nums text-black md:text-[16px]">${escapeHtml(item.value || "--:--")}</span>
            </div>
          </div>`;
      })
      .join("");
  }

  /* ---------- Data ---------- */

  async function loadJadwal() {
    const id = ++jadwalRequestId;
    try {
      const hari = await getJadwalHari(state.city.id, todayISO());
      if (id !== jadwalRequestId) return;

      state.jadwal = hari;
      if (hari.lokasi) state.city.lokasi = hari.lokasi;
    } catch {
      if (id !== jadwalRequestId) return;
      state.jadwal = null;
    }
    renderCity();
    renderPrayers();
    CityStore.set(state.city); // simpan; nama lokasi dari API sudah terisi
  }

  // Dipanggil CityStore tiap kota berubah (dari modal, kalender, atau tab lain)
  function handleCityChange(city) {
    const sameCity = city.id === state.city.id;
    state.city = {
      id: city.id,
      lokasi: city.lokasi || (sameCity ? state.city.lokasi : ""),
    };
    renderCity();
    if (!sameCity) loadJadwal();
  }

  function tick() {
    const d = new Date();
    state.nowMinutes = d.getHours() * 60 + d.getMinutes();
    renderPrayers();
  }

  /* ---------- Init ---------- */

  els.cityBtn.addEventListener("click", () => {
    openCityModal({
      currentCity: state.city.lokasi,
      onSelect: (city) => CityStore.set(city), // hasilnya ditangani handleCityChange
    });
  });
  CityStore.subscribe(handleCityChange);

  // Kota awal: CityStore (sudah memuat ?city=ID dan pilihan tersimpan);
  // data-city-id hanya dipakai kalau user belum pernah memilih.
  if (!CityStore.get() && root.dataset.cityId) {
    state.city = { id: root.dataset.cityId, lokasi: "" };
  }
  state.tanggalHijri = getTanggalHijri();

  renderCity();
  renderDate();
  renderPrayers();
  tick();
  setInterval(tick, TICK_MS);
  loadJadwal();
}

main();
