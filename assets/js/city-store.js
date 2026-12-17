/**
 * city-store.js
 * Satu-satunya sumber "kota terpilih" untuk seluruh situs. Disimpan di
 * localStorage (tetap ada setelah refresh dan di tab lain).
 *
 *   CityStore.get()           -> { id, lokasi } atau null kalau belum pernah disimpan
 *   CityStore.current()       -> kota tersimpan, atau DEFAULT (Jakarta)
 *   CityStore.set(city)       -> simpan { id, lokasi } dan kabari semua pelanggan
 *   CityStore.subscribe(fn)   -> fn(city) dipanggil tiap kota berubah, baik dari
 *                                halaman ini maupun dari tab lain. Mengembalikan
 *                                fungsi untuk berhenti berlangganan.
 *
 * Tautan dengan ?city=ID otomatis menjadi kota terpilih saat modul ini dimuat.
 */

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

const current = () => get() ?? { ...DEFAULT };

const pelanggan = new Set();
let terakhir = current(); // untuk mencegah panggilan berulang tanpa perubahan

const sama = (a, b) => a.id === b.id && a.lokasi === b.lokasi;

function kabari(city) {
  if (sama(city, terakhir)) return;
  terakhir = { ...city };
  pelanggan.forEach((fn) => fn({ ...city }));
}

function set(city) {
  if (!city || !city.id) return;
  const baru = { id: String(city.id), lokasi: city.lokasi || "" };
  try {
    localStorage.setItem(KEY, JSON.stringify(baru));
  } catch {
    // mode privat / penyimpanan penuh: kota tetap jalan di halaman ini
  }
  kabari(baru);
}

function subscribe(fn) {
  pelanggan.add(fn);
  return () => pelanggan.delete(fn);
}

// Kota diganti di tab lain
window.addEventListener("storage", (e) => {
  if (e.key === KEY) kabari(current());
});

// ?city=ID dari tautan bagikan
const param = new URLSearchParams(location.search).get("city");
if (param && param !== current().id) {
  set({ id: param, lokasi: "" }); // nama lokasi diisi nanti dari respons API
}

export const CityStore = { KEY, DEFAULT, get, current, set, subscribe };
