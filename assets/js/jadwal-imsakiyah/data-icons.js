/**
 * prayer-icons.js
 * Ikon waktu sholat (SVG animasi) dalam JS biasa. Setiap ikon adalah fungsi
 * yang mengembalikan string SVG.
 *
 * Pemakaian:
 *   el.innerHTML = PrayerIcons.subuh({ size: 38 });
 *   // opsi: size (default 56), className, animated (default true)
 */
(() => {
  "use strict";

  // Warna primer #480C70 dan turunannya (400 paling terang, 700 paling gelap)
  const PRIMARY = {
    400: "#8623c7",
    500: "#641599",
    600: "#480c70",
    700: "#32084e",
  };
  const PRIMARY_SHADOW = "rgba(72,12,112,0.25)";

  // Keyframes + aturan animasi. Hanya aktif kalau <svg> punya class "pi-on".
  const ANIM_CSS = `
@keyframes pi-spin { to { transform: rotate(360deg); } }
@keyframes pi-pulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.1); } }
@keyframes pi-drift { 0%,100% { transform: translateX(-2px); } 50% { transform: translateX(2.5px); } }
@keyframes pi-float { 0%,100% { transform: translateY(0) rotate(-4deg); } 50% { transform: translateY(-1.5px) rotate(4deg); } }
@keyframes pi-twinkle { 0%,100% { transform: scale(0.55); opacity: 0.45; } 50% { transform: scale(1.2); opacity: 1; } }

.pi-on .pi-spin    { animation: pi-spin 24s linear infinite; }
.pi-on .pi-pulse   { animation: pi-pulse 3.2s ease-in-out infinite; }
.pi-on .pi-drift   { animation: pi-drift 5s ease-in-out infinite; }
.pi-on .pi-float   { animation: pi-float 4.5s ease-in-out infinite; }
.pi-on .pi-twinkle { animation: pi-twinkle 2.4s ease-in-out infinite; }

@media (prefers-reduced-motion: reduce) {
  .pi-on .pi-spin, .pi-on .pi-pulse, .pi-on .pi-drift,
  .pi-on .pi-float, .pi-on .pi-twinkle { animation: none; }
}
`;

  // Style disuntik sekali ke <head>, bukan di tiap <svg>
  function injectStyle() {
    if (document.getElementById("pi-anim-style")) return;
    const style = document.createElement("style");
    style.id = "pi-anim-style";
    style.textContent = ANIM_CSS;
    document.head.appendChild(style);
  }

  // `name` unik per jenis ikon -> ID gradient stabil
  function base(
    name,
    { size = 56, className = "", animated = true } = {},
    draw,
  ) {
    const uid = `pi-${name}`;
    const ids = {
      sun: `${uid}-s`,
      moon: `${uid}-m`,
      cd: `${uid}-d`, // awan tua
      cm: `${uid}-c`, // awan sedang
      cp: `${uid}-p`, // awan terang
    };

    const verticalGradient = (id, top, bottom) => `
      <linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${top}" />
        <stop offset="1" stop-color="${bottom}" />
      </linearGradient>`;

    const cloudGradient = (id, top, bottom) => `
      <linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="22">
        <stop offset="0" stop-color="${top}" />
        <stop offset="1" stop-color="${bottom}" />
      </linearGradient>`;

    const classes = `${animated ? "pi-on" : ""} ${className}`.trim();

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 48" width="${size}" height="${size * 0.75}" overflow="visible"${
      classes ? ` class="${classes}"` : ""
    } style="filter: drop-shadow(0 2px 2px ${PRIMARY_SHADOW})" aria-hidden="true">
      <defs>
        ${verticalGradient(ids.sun, PRIMARY[400], PRIMARY[600])}
        ${verticalGradient(ids.moon, PRIMARY[400], PRIMARY[600])}
        ${cloudGradient(ids.cd, PRIMARY[600], PRIMARY[700])}
        ${cloudGradient(ids.cm, PRIMARY[500], PRIMARY[600])}
        ${cloudGradient(ids.cp, PRIMARY[400], PRIMARY[500])}
      </defs>
      ${draw(ids)}
    </svg>`;
  }

  // ---------- bagian-bagian ----------

  const sun = (ids, { cx, cy, r, r1, r2 }) => {
    const origin = `transform-origin: ${cx}px ${cy}px`;
    // sinar: berputar pelan
    const rays = [0, 45, 90, 135, 180, 225, 270, 315]
      .map((a) => {
        const t = (a * Math.PI) / 180;
        return `<line x1="${(cx + r1 * Math.cos(t)).toFixed(2)}" y1="${(cy + r1 * Math.sin(t)).toFixed(2)}" x2="${(cx + r2 * Math.cos(t)).toFixed(2)}" y2="${(cy + r2 * Math.sin(t)).toFixed(2)}" stroke="${PRIMARY[500]}" stroke-width="2.6" stroke-linecap="round" />`;
      })
      .join("");

    return `
      <g class="pi-spin" style="${origin}">${rays}</g>
      <circle class="pi-pulse" style="${origin}" cx="${cx}" cy="${cy}" r="${r}" fill="url(#${ids.sun})" />`;
  };

  // <g transform> luar = posisi statis, <g class> dalam = animasi
  // (dipisah supaya animasi CSS tidak menimpa atribut transform)
  const moon = (ids, { x, y, s }) => `
    <g transform="translate(${x} ${y}) scale(${s})">
      <g class="pi-float" style="transform-origin: 12px 12px">
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" fill="url(#${ids.moon})" />
      </g>
    </g>`;

  const cloud = ({
    x,
    y,
    s = 1,
    gid,
    delay = 0,
    duration = 5,
    reverse = false,
  }) => `
    <g transform="translate(${x} ${y}) scale(${s})">
      <g class="pi-drift" style="animation-delay: ${delay}s; animation-duration: ${duration}s; animation-direction: ${reverse ? "reverse" : "normal"}">
        <g fill="url(#${gid})">
          <circle cx="9" cy="13" r="9" />
          <circle cx="19" cy="10" r="10" />
          <circle cx="28" cy="15" r="7" />
          <rect x="3" y="13" width="30" height="9" rx="4.5" />
        </g>
      </g>
    </g>`;

  const sparkle = ({ cx, cy, s = 4, delay = 0 }) => `
    <path class="pi-twinkle" style="transform-origin: ${cx}px ${cy}px; animation-delay: ${delay}s" fill="${PRIMARY[500]}"
      d="M${cx} ${cy - s}Q${cx} ${cy} ${cx + s} ${cy}Q${cx} ${cy} ${cx} ${cy + s}Q${cx} ${cy} ${cx - s} ${cy}Q${cx} ${cy} ${cx} ${cy - s}Z" />`;

  // ---------- delapan ikon ----------

  const make = (name, draw) => (props) => base(name, props, draw);

  const IconImsyak = make(
    "imsyak",
    (ids) =>
      moon(ids, { x: 10.8, y: 4.8, s: 1.6 }) +
      sparkle({ cx: 47, cy: 17, s: 5 }),
  );

  const IconSubuh = make(
    "subuh",
    (ids) =>
      sun(ids, { cx: 19, cy: 17, r: 7.5, r1: 11, r2: 15 }) +
      cloud({ x: 24, y: 19, s: 1.05, gid: ids.cp }),
  );

  const IconTerbit = make(
    "terbit",
    (ids) =>
      sun(ids, { cx: 19, cy: 17, r: 7.5, r1: 11, r2: 15 }) +
      cloud({ x: 24, y: 19, s: 1.05, gid: ids.cd }),
  );

  const IconDhuha = make(
    "dhuha",
    (ids) =>
      sun(ids, { cx: 19, cy: 17, r: 7.5, r1: 11, r2: 15 }) +
      cloud({ x: 24, y: 19, s: 1.05, gid: ids.cm }),
  );

  const IconDzuhur = make("dzuhur", (ids) =>
    sun(ids, { cx: 32, cy: 24, r: 9, r1: 13.5, r2: 19 }),
  );

  const IconAsar = make(
    "asar",
    (ids) =>
      cloud({ x: 36, y: 8, s: 0.6, gid: ids.cp, duration: 4, reverse: true }) +
      cloud({ x: 10, y: 18, s: 1.1, gid: ids.cd, duration: 6, delay: -1.5 }),
  );

  const IconMaghrib = make(
    "maghrib",
    (ids) =>
      moon(ids, { x: 30.8, y: 2.8, s: 1.1 }) +
      sparkle({ cx: 57, cy: 10, s: 3.5 }) +
      cloud({ x: 8, y: 20, gid: ids.cm }),
  );

  const IconIsya = make(
    "isya",
    (ids) =>
      moon(ids, { x: 30.8, y: 2.8, s: 1.1 }) +
      sparkle({ cx: 57, cy: 10, s: 3.5 }) +
      cloud({ x: 8, y: 20, gid: ids.cd }),
  );

  window.PrayerIcons = {
    imsyak: IconImsyak,
    imsak: IconImsyak,
    subuh: IconSubuh,
    fajr: IconSubuh,
    terbit: IconTerbit,
    dhuha: IconDhuha,
    dzuhur: IconDzuhur,
    zhuhur: IconDzuhur,
    zuhur: IconDzuhur,
    asar: IconAsar,
    ashar: IconAsar,
    maghrib: IconMaghrib,
    isya: IconIsya,
    isha: IconIsya,
  };

  injectStyle();
})();
