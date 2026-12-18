/**
 * share-modal.js
 * Modal "Bagikan": salin tautan dan kode embed (iframe). Vanilla JS.
 *
 * Otomatis : elemen apa pun dengan atribut [data-share] membuka modal.
 *            Opsional di tombol itu: data-url="..." dan data-embed-url="..."
 *            untuk menimpa nilai bawaan.
 * Manual   : ShareModal.open({ url, embedUrl, city, embedPath });
 *            ShareModal.close();
 *
 * Nilai bawaan:
 *   tautan = alamat halaman saat tombol ditekan (termasuk #panel/#surat-5, dst.)
 *            + ?city=ID dari kota yang sedang dipilih (CityStore)
 *   embed  = <origin>/jadwal-imsakiyah?city=ID   (ubah EMBED_PATH kalau berbeda)
 *
 * Pengaturan lewat atribut, di tombol atau di elemen induk mana pun (cukup
 * dipasang sekali di pembungkus halaman; yang paling dekat dengan tombol menang):
 *   data-share-city="off"     tidak menyertakan ?city= (panel yang tidak
 *                             bergantung pada kota, mis. Al-Quran, doa, hadis)
 *   data-embed-path="self"    embed memakai halaman ini beserta #hash-nya
 *   data-embed-path="/path"   embed memakai path tertentu
 */
import { CityStore } from "./city-store.js";

function main() {
  const EMBED_PATH = "/jadwal-imsakiyah";
  const COPIED_MS = 2000;

  let currentCityId = CityStore.current().id;
  let root = null;
  let els = {};

  /* ---------- Nilai bawaan ---------- */

  function defaultUrl(withCity) {
    const url = new URL(window.location.href);
    if (withCity && currentCityId) url.searchParams.set("city", currentCityId);
    else url.searchParams.delete("city");
    return url.toString();
  }

  function defaultEmbedUrl(withCity, embedPath) {
    const path = !embedPath
      ? EMBED_PATH
      : embedPath === "self"
        ? window.location.pathname
        : embedPath;
    const query =
      withCity && currentCityId
        ? `?city=${encodeURIComponent(currentCityId)}`
        : "";
    const hash = embedPath === "self" ? window.location.hash : "";
    return `${window.location.origin}${path}${query}${hash}`;
  }

  // Atribut dibaca dari tombol atau induk terdekat yang memilikinya
  const attr = (el, name) =>
    el?.closest(`[${name}]`)?.getAttribute(name) ?? null;

  const buildEmbedCode = (embedUrl) => `<iframe
  src="${embedUrl}"
  width="100%"
  height="100%"
  frameborder="0"
  style="border-radius: 10px; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
</iframe>`;

  /* ---------- Salin ---------- */

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Cadangan untuk halaman non-HTTPS atau izin clipboard ditolak
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      ta.remove();
      return ok;
    }
  }

  // Ubah tampilan tombol jadi "Tersalin!" sementara lalu kembalikan
  const BTN = {
    link: {
      base: "flex shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg px-4 py-2 text-xs font-medium text-white transition-colors",
      idle: "bg-ungu hover:opacity-90 transition-opacity duration-200",
      done: "bg-ungu",
      idleHTML: "Salin",
    },
    embed: {
      base: "absolute right-2 top-2 cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-all",
      idle: "border border-gray-300 bg-white text-[#6c6c6c] hover:border-emerald-600 hover:bg-emerald-800 hover:text-white",
      done: "border border-transparent bg-emerald-700 text-white",
      idleHTML: "Salin kode",
    },
  };

  const DONE_HTML =
    '<span class="flex items-center gap-1"><i class="bi bi-check-lg" aria-hidden="true"></i>Tersalin!</span>';

  function setButton(kind, copied) {
    const cfg = BTN[kind];
    const btn = els[kind];
    btn.className = `${cfg.base} ${copied ? cfg.done : cfg.idle}`;
    btn.innerHTML = copied ? DONE_HTML : cfg.idleHTML;
  }

  const timers = {};
  async function handleCopy(kind, text) {
    if (!(await copyText(text))) return;
    setButton(kind, true);
    clearTimeout(timers[kind]);
    timers[kind] = setTimeout(() => setButton(kind, false), COPIED_MS);
  }

  /* ---------- Markup ---------- */

  const MODAL_HTML = `
    <div class="font-jakarta max-h-[90vh] w-full max-w-xl overflow-auto rounded-2xl bg-white shadow-2xl">
      <!-- Header -->
      <div class="flex items-center justify-between border-b border-black/10 px-6 py-4">
        <div>
          <h2 class="text-base font-semibold leading-none">Bagikan</h2>
          <span class="text-sm text-[#6c6c6c]">Salin link atau kode embed</span>
        </div>
        <button type="button" data-close class="transition-colors" aria-label="Tutup dialog">
          <i class="bi bi-x-lg inline-block cursor-pointer text-lg duration-200 hover:scale-110" aria-hidden="true"></i>
        </button>
      </div>

      <!-- Body -->
      <div class="space-y-6 p-6">
        <!-- Tautan -->
        <div>
          <label for="share-url" class="mb-2 block text-sm font-medium">Tautan</label>
          <div class="flex gap-2">
            <input
              id="share-url"
              type="text"
              readonly
              class="min-w-0 flex-1 rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 text-sm text-[#6c6c6c] focus:outline-none"
            />
            <button type="button" data-copy-link></button>
          </div>
        </div>

        <!-- Kode embed -->
        <div>
          <div class="mb-2 flex items-center gap-2">
            <i class="bi bi-code-slash text-sm" aria-hidden="true"></i>
            <span class="block text-sm font-medium">Kode Embed</span>
          </div>
          <div class="relative">
            <pre class="overflow-x-auto rounded-lg border border-gray-300 bg-gray-100 p-4 text-xs text-[#6c6c6c]"><code data-embed-code></code></pre>
            <button type="button" data-copy-embed></button>
          </div>
        </div>
      </div>
    </div>
  `;

  /* ---------- Buka / tutup ---------- */

  function onKeydown(e) {
    if (e.key === "Escape") close();
  }

  function build() {
    root = document.createElement("div");
    root.className =
      "hidden fixed inset-0 z-[100] items-center justify-center bg-black/50 px-6 py-4";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-label", "Bagikan");
    root.innerHTML = MODAL_HTML;
    document.body.appendChild(root);

    els = {
      url: root.querySelector("#share-url"),
      code: root.querySelector("[data-embed-code]"),
      link: root.querySelector("[data-copy-link]"),
      embed: root.querySelector("[data-copy-embed]"),
    };

    // Klik di luar panel menutup modal
    root.addEventListener("click", (e) => {
      if (e.target === root) close();
    });
    root.querySelector("[data-close]").addEventListener("click", close);
    els.link.addEventListener("click", () => handleCopy("link", els.url.value));
    els.embed.addEventListener("click", () =>
      handleCopy("embed", els.code.textContent),
    );
  }

  function open({ url, embedUrl, city = true, embedPath = null } = {}) {
    if (!root) build();

    els.url.value = url || defaultUrl(city);
    els.code.textContent = buildEmbedCode(
      embedUrl || defaultEmbedUrl(city, embedPath),
    );
    setButton("link", false);
    setButton("embed", false);

    root.classList.remove("hidden");
    root.classList.add("flex");
    document.addEventListener("keydown", onKeydown);
    els.url.focus();
    els.url.select();
  }

  function close() {
    if (!root) return;
    root.classList.add("hidden");
    root.classList.remove("flex");
    document.removeEventListener("keydown", onKeydown);
  }

  /* ---------- Pemicu ---------- */

  CityStore.subscribe((city) => {
    currentCityId = city.id;
  });

  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-share]");
    if (!trigger) return;
    open({
      url: trigger.dataset.url,
      embedUrl: trigger.dataset.embedUrl,
      city: attr(trigger, "data-share-city") !== "off",
      embedPath: attr(trigger, "data-embed-path"),
    });
  });

  window.ShareModal = { open, close };
}

main();
