/**
 * city-store.js
 * Menyimpan kota terpilih di localStorage supaya tetap ada setelah refresh dan
 * bisa dibaca halaman lain. Hilang hanya kalau data browser dihapus.
 *
 *   CityStore.get()      -> { id, lokasi } atau null kalau belum pernah disimpan
 *   CityStore.set(city)  -> simpan { id, lokasi }
 *   CityStore.DEFAULT    -> { id: "1301", lokasi: "KOTA JAKARTA" }
 *
 * Muat file ini paling awal, sebelum jadwal-sholat.js dan countdown.js.
 */
(() => {
  "use strict";

  const KEY = "jadwal.city";
  const DEFAULT = { id: "1301", lokasi: "KOTA JAKARTA" };

  function get() {
    try {
      const value = JSON.parse(localStorage.getItem(KEY));
      if (value && value.id) {
        return { id: String(value.id), lokasi: String(value.lokasi || "") };
      }
    } catch {
      // localStorage tidak tersedia atau isinya rusak
    }
    return null;
  }

  function set(city) {
    if (!city || !city.id) return;
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({ id: String(city.id), lokasi: city.lokasi || "" }),
      );
    } catch {
      // mode privat / penyimpanan penuh: abaikan, kota tetap jalan tanpa simpanan
    }
  }

  window.CityStore = { KEY, DEFAULT, get, set };
})();
