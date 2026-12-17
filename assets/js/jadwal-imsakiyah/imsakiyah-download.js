/**
 * imsakiyah-download.js
 * Tombol "Unduh gambar": menggambar poster (latar + bingkai + teks) ke canvas
 * berukuran asli 1728×2304 lalu menyimpannya sebagai PNG.
 *
 * Teks diambil dari DOM (#imsakiyah-wilayah dan #imsakiyah-body), jadi gambar
 * yang diunduh selalu sama dengan yang tampil di layar.
 *
 * Butuh: #imsakiyah-bg, #imsakiyah-frame, #imsakiyah-body,
 *        #imsakiyah-download (tombol), #imsakiyah-download-status (opsional).
 */
(() => {
  "use strict";

  /* ---------- Geometri (piksel pada gambar asli) ---------- */
  // Angka-angka ini sama dengan persentase di HTML.

  const POSTER = { w: 1728, h: 2304 };
  const FRAME = { x: 132, y: 726, w: 1464, h: 1370 };
  const BODY = { x: 0.0219, y: 0.0723, w: 0.957, h: 0.9065 }; // fraksi dari bingkai
  const COL_FR = [213, 259, 152.5, 153, 153, 152, 165, 153.5];
  const ROWS = 30;
  const FIRST_COL_PAD = 0.13; // padding kiri kolom pertama (fraksi lebar kolom)
  const TABLE_FONT_PX = FRAME.w * 0.0193; // 1.93cqw

  const WILAYAH = {
    px: POSTER.w * 0.0203, // 2.03cqw
    lineH: POSTER.w * 0.0203 * 1.25,
    top: POSTER.h * 0.2722,
    maxW: POSTER.w * 0.8,
  };

  const FONT = "Roboto, ui-sans-serif, system-ui, sans-serif";

  /* ---------- Menggambar ---------- */

  function metrics(ctx, px) {
    const m = ctx.measureText("Hg");
    return {
      asc: m.fontBoundingBoxAscent ?? px * 0.927,
      desc: m.fontBoundingBoxDescent ?? px * 0.244,
    };
  }

  // Satu baris teks, rata tengah secara vertikal di dalam kotak (seperti CSS)
  function drawLine(ctx, text, x, boxTop, boxH, px) {
    const { asc, desc } = metrics(ctx, px);
    ctx.textBaseline = "alphabetic";
    ctx.fillText(text, x, boxTop + (boxH - (asc + desc)) / 2 + asc);
  }

  function wrapLines(ctx, text, maxW) {
    const lines = [];
    let line = "";
    text.split(/\s+/).forEach((word) => {
      const test = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(test).width > maxW) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    });
    if (line) lines.push(line);
    return lines;
  }

  /**
   * ctx    : CanvasRenderingContext2D berukuran 1728×2304
   * assets : { bg, frame }  -> gambar latar dan gambar bingkai
   * data   : { rows, wilayah }
   *          rows    = [[ramadhan, hariTanggal, imsak, subuh, dzuhur, ashar, maghrib, isya], ...]
   *          wilayah = "Untuk wilayah KOTA JAKARTA"
   */
  function draw(ctx, { bg, frame }, { rows, wilayah }) {
    ctx.drawImage(bg, 0, 0, POSTER.w, POSTER.h);
    ctx.drawImage(frame, FRAME.x, FRAME.y, FRAME.w, FRAME.h);

    // Teks wilayah (putih, tengah, kapital)
    if (wilayah) {
      ctx.font = `700 ${WILAYAH.px}px ${FONT}`;
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      wrapLines(ctx, wilayah.toUpperCase(), WILAYAH.maxW).forEach((line, i) =>
        drawLine(
          ctx,
          line,
          POSTER.w / 2,
          WILAYAH.top + i * WILAYAH.lineH,
          WILAYAH.lineH,
          WILAYAH.px,
        ),
      );
    }

    // Isi tabel
    const bx = FRAME.x + FRAME.w * BODY.x;
    const by = FRAME.y + FRAME.h * BODY.y;
    const bw = FRAME.w * BODY.w;
    const bh = FRAME.h * BODY.h;
    const rowH = bh / ROWS;
    const total = COL_FR.reduce((a, b) => a + b, 0);
    const colX = [bx];
    COL_FR.forEach((fr) =>
      colX.push(colX[colX.length - 1] + (bw * fr) / total),
    );

    ctx.font = `400 ${TABLE_FONT_PX}px ${FONT}`;
    ctx.fillStyle = "#000";

    rows.slice(0, ROWS).forEach((cells, r) => {
      cells.slice(0, COL_FR.length).forEach((text, c) => {
        const left = colX[c];
        const right = colX[c + 1];
        const boxTop = by + r * rowH;
        if (c === 0) {
          ctx.textAlign = "left";
          drawLine(
            ctx,
            text,
            left + (right - left) * FIRST_COL_PAD,
            boxTop,
            rowH,
            TABLE_FONT_PX,
          );
        } else {
          ctx.textAlign = "center";
          drawLine(ctx, text, (left + right) / 2, boxTop, rowH, TABLE_FONT_PX);
        }
      });
    });
  }

  // Diekspos supaya bisa dipakai/diuji terpisah dari tombol
  window.ImsakiyahDownload = { draw, POSTER };

  /* ---------- Tombol & unduhan ---------- */

  const btn = document.getElementById("imsakiyah-download");
  const body = document.getElementById("imsakiyah-body");
  if (!btn || !body) return;

  const bgEl = document.getElementById("imsakiyah-bg");
  const frameEl = document.getElementById("imsakiyah-frame");
  const wilayahEl = document.getElementById("imsakiyah-wilayah");
  const statusEl = document.getElementById("imsakiyah-download-status");
  const labelEl = btn.querySelector("[data-label]");
  const LABEL_IDLE = labelEl ? labelEl.textContent : "";

  let busy = false;

  const setStatus = (text) => {
    if (statusEl) statusEl.textContent = text;
  };

  const readRows = () =>
    [...body.querySelectorAll(":scope > div")].map((row) =>
      [...row.children].map((cell) => cell.textContent.trim()),
    );

  // Tombol aktif hanya kalau tabel sudah terisi
  function sync() {
    btn.disabled = busy || readRows().length === 0;
    if (labelEl) labelEl.textContent = busy ? "Menyiapkan…" : LABEL_IDLE;
  }

  const loadImage = (src) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Gagal memuat gambar: ${src}`));
      img.src = src;
    });

  function fileName() {
    const slug = (wilayahEl?.textContent || "")
      .replace(/^untuk wilayah\s*/i, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    return `jadwal-imsakiyah-1448h${slug ? `-${slug}` : ""}.png`;
  }

  function save(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function download() {
    busy = true;
    setStatus("");
    sync();

    try {
      // Pastikan font sudah siap sebelum digambar ke canvas
      await Promise.all([
        document.fonts.load(`700 35px Roboto`),
        document.fonts.load(`400 28px Roboto`),
      ]);
      const [bg, frame] = await Promise.all([
        loadImage(bgEl.currentSrc || bgEl.src),
        loadImage(frameEl.currentSrc || frameEl.src),
      ]);

      const canvas = document.createElement("canvas");
      canvas.width = POSTER.w;
      canvas.height = POSTER.h;
      draw(
        canvas.getContext("2d"),
        { bg, frame },
        { rows: readRows(), wilayah: (wilayahEl?.textContent || "").trim() },
      );

      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!blob) throw new Error("Canvas tidak menghasilkan gambar");
      save(blob, fileName());
    } catch (err) {
      console.error(err);
      setStatus(
        "Gagal menyiapkan gambar. Jika halaman dibuka lewat file://, jalankan lewat server lokal.",
      );
    } finally {
      busy = false;
      sync();
    }
  }

  btn.addEventListener("click", download);
  new MutationObserver(sync).observe(body, { childList: true });
  sync();
})();
