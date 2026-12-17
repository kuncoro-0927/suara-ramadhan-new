// dropdown.js
// Dropdown kustom (pengganti <select>) tanpa dependensi.
//
// Markup (tombol dan daftar dibuat di HTML, opsi diisi oleh JS):
//
//   <div id="kal-bulan" data-label="Bulan" class="relative">
//     <button type="button" data-trigger class="group ...">
//       <span data-value></span>
//       <i class="bi bi-chevron-down ... group-aria-expanded:rotate-180"></i>
//     </button>
//     <ul data-list class="absolute ... hidden"></ul>
//   </div>
//
// Pemakaian:
//
//   const dd = createDropdown($("kal-bulan"), { onChange: (nilai) => ... });
//   dd.setOptions("kunci", [[0, "Januari"], [1, "Februari"]], 1);
//   dd.value;   // "1" (selalu string, seperti <select>.value)
//
// setOptions mengganti isi daftar hanya kalau "kunci"-nya berubah, lalu
// memilih nilai tanpa memanggil onChange (sama seperti select.value = ...).
//
// Keyboard (fokus di tombol): Panah atas/bawah, Home, End, Enter/Spasi untuk
// memilih, Escape menutup, ketik huruf untuk melompat ke opsi.

let seq = 0;
let terbuka = null; // dropdown yang sedang terbuka; hanya satu pada satu waktu

const OPSI =
  "flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm text-black";
const OPSI_AKTIF = "bg-ungu-muda/40";
const OPSI_TERPILIH = ["font-semibold", "text-ungu"];

export function createDropdown(root, { onChange } = {}) {
  const trigger = root.querySelector("[data-trigger]");
  const valueEl = root.querySelector("[data-value]");
  const list = root.querySelector("[data-list]");
  const nama = root.dataset.label || "";
  const uid = `dd${++seq}`;

  let key = null;
  let opts = []; // [{ value, label, el, check }]
  let value = "";
  let aktif = -1;
  let buka = false;
  let ketik = "";
  let ketikTimer = null;

  list.id ||= `${uid}-list`;
  list.setAttribute("role", "listbox");
  list.setAttribute("tabindex", "-1");
  if (nama) list.setAttribute("aria-label", nama);
  trigger.setAttribute("role", "combobox");
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-controls", list.id);
  trigger.setAttribute("aria-expanded", "false");

  /* ---------- Tampilan ---------- */

  function render() {
    opts = opts.map((o, i) => {
      const el = document.createElement("li");
      el.id = `${uid}-o${i}`;
      el.setAttribute("role", "option");
      el.dataset.index = String(i);
      el.className = OPSI;

      const teks = document.createElement("span");
      teks.textContent = o.label;
      const check = document.createElement("i");
      check.className = "bi bi-check2 text-base opacity-0";
      check.setAttribute("aria-hidden", "true");
      el.append(teks, check);
      return { ...o, el, check };
    });
    list.replaceChildren(...opts.map((o) => o.el));
  }

  function cat() {
    const dipilih = opts.find((o) => o.value === value);
    const label = dipilih ? dipilih.label : value;
    valueEl.textContent = label;
    trigger.setAttribute("aria-label", nama ? `${nama}: ${label}` : label);

    opts.forEach((o, i) => {
      const terpilih = o.value === value;
      o.el.setAttribute("aria-selected", String(terpilih));
      OPSI_TERPILIH.forEach((c) => o.el.classList.toggle(c, terpilih));
      o.el.classList.toggle(OPSI_AKTIF, buka && i === aktif);
      o.check.classList.toggle("opacity-0", !terpilih);
    });

    if (buka && aktif >= 0) {
      trigger.setAttribute("aria-activedescendant", opts[aktif].el.id);
    } else {
      trigger.removeAttribute("aria-activedescendant");
    }
  }

  function gulirKeAktif() {
    if (aktif >= 0) opts[aktif].el.scrollIntoView?.({ block: "nearest" });
  }

  /* ---------- Buka / tutup ---------- */

  function onLuar(e) {
    if (!root.contains(e.target)) tutup();
  }

  function bukaDaftar(indeks) {
    if (buka || !opts.length) return;
    if (terbuka && terbuka !== api) terbuka.close();
    terbuka = api;
    buka = true;
    aktif =
      indeks ??
      Math.max(
        0,
        opts.findIndex((o) => o.value === value),
      );
    list.classList.remove("hidden");
    trigger.setAttribute("aria-expanded", "true");
    cat();
    gulirKeAktif();
    document.addEventListener("pointerdown", onLuar);
  }

  function tutup() {
    if (!buka) return;
    buka = false;
    if (terbuka === api) terbuka = null;
    list.classList.add("hidden");
    trigger.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", onLuar);
    cat();
  }

  function pilih(i) {
    const o = opts[i];
    if (!o) return;
    const berubah = o.value !== value;
    value = o.value;
    tutup();
    trigger.focus();
    cat();
    if (berubah) onChange?.(value);
  }

  function geser(n) {
    aktif = Math.min(opts.length - 1, Math.max(0, aktif + n));
    cat();
    gulirKeAktif();
  }

  function lompat(i) {
    aktif = i;
    cat();
    gulirKeAktif();
  }

  // Ketik beberapa huruf cepat untuk lompat ke opsi yang diawali huruf itu
  function ketikHuruf(ch) {
    clearTimeout(ketikTimer);
    ketik += ch.toLowerCase();
    ketikTimer = setTimeout(() => (ketik = ""), 700);
    const i = opts.findIndex((o) => o.label.toLowerCase().startsWith(ketik));
    if (i < 0) return;
    if (!buka) bukaDaftar(i);
    else lompat(i);
  }

  /* ---------- Event ---------- */

  trigger.addEventListener("click", () => (buka ? tutup() : bukaDaftar()));

  trigger.addEventListener("keydown", (e) => {
    const k = e.key;

    if (!buka) {
      if (k === "ArrowDown" || k === "ArrowUp" || k === "Enter" || k === " ") {
        e.preventDefault();
        bukaDaftar();
      } else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        ketikHuruf(k);
      }
      return;
    }

    switch (k) {
      case "ArrowDown":
        e.preventDefault();
        geser(1);
        break;
      case "ArrowUp":
        e.preventDefault();
        geser(-1);
        break;
      case "Home":
        e.preventDefault();
        lompat(0);
        break;
      case "End":
        e.preventDefault();
        lompat(opts.length - 1);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        pilih(aktif);
        break;
      case "Escape":
        e.preventDefault();
        tutup();
        break;
      case "Tab":
        tutup();
        break;
      default:
        if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          ketikHuruf(k);
        }
    }
  });

  // Spasi pada <button> memicu klik saat dilepas; sudah ditangani di keydown
  trigger.addEventListener("keyup", (e) => {
    if (e.key === " ") e.preventDefault();
  });

  // Jaga fokus tetap di tombol saat daftar diklik
  list.addEventListener("mousedown", (e) => e.preventDefault());
  list.addEventListener("click", (e) => {
    const li = e.target.closest('[role="option"]');
    if (li) pilih(Number(li.dataset.index));
  });
  list.addEventListener("mouseover", (e) => {
    const li = e.target.closest('[role="option"]');
    if (!li) return;
    const i = Number(li.dataset.index);
    if (i !== aktif) {
      aktif = i;
      cat();
    }
  });

  root.addEventListener("focusout", (e) => {
    if (buka && !root.contains(e.relatedTarget)) tutup();
  });

  /* ---------- API ---------- */

  const api = {
    // opsi: [[nilai, teks], ...]. Isi daftar diganti hanya kalau kunci berubah.
    setOptions(kunci, opsi, nilai) {
      if (kunci !== key) {
        tutup(); // tutup dulu, selagi opsi lama masih utuh
        key = kunci;
        opts = opsi.map(([v, t]) => ({ value: String(v), label: String(t) }));
        render();
      }
      value = String(nilai);
      cat();
    },
    get value() {
      return value;
    },
    close: tutup,
  };

  return api;
}
