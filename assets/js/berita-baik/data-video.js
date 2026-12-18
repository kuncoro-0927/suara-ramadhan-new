// data-video.js
// Data saja. Logika tampilannya ada di berita.js.
//
//   gambar   = path/URL gambar (mis. "/assets/images/video/video1.jpg").
//              Boleh dikosongkan kalau url berupa link YouTube: thumbnail YouTube dipakai otomatis.
//   url      = tujuan saat kartu diklik (dibuka di tab baru; hanya http/https)
//   judul    = judul yang tampil di kartu
//   kategori = label kecil di bawah judul
//   tanggal  = "YYYY-MM-DD" (yang terbaru tampil paling atas)
//   tipe     = "landscape" (bawaan, boleh dikosongkan) atau "portrait"
//
// DATA DI BAWAH ADALAH DUMMY: gambar belum ada (tampil placeholder abu-abu)
// dan url masih mengarah ke youtube.com. Ganti dengan data asli.
export const VIDEO = [
  // ---- landscape ----
  {
    gambar: "assets/images/berita-baik/video1.png",
    url: "https://www.youtube.com/",
    judul:
      "Lorem ipsum dolor, sit amet consectetur adipisicing elit. Reprehenderit soluta ipsa ea cumque!",
    kategori: "Ceramah",
    tanggal: "2026-12-18",
  },
  {
    gambar: "assets/images/berita-baik/video2.png",
    url: "https://www.youtube.com/",
    judul:
      "Lorem ipsum dolor, sit amet consectetur adipisicing elit. Reprehenderit soluta ipsa ea cumque!",
    kategori: "Tutorial",
    tanggal: "2026-12-15",
  },
  {
    gambar: "assets/images/berita-baik/video3.png",
    url: "https://www.youtube.com/",
    judul:
      "Lorem ipsum dolor, sit amet consectetur adipisicing elit. Reprehenderit soluta ipsa ea cumque!",
    kategori: "Kesehatan",
    tanggal: "2026-12-12",
  },
  {
    gambar: "assets/images/berita-baik/video4.png",
    url: "https://www.youtube.com/",
    judul:
      "Lorem ipsum dolor, sit amet consectetur adipisicing elit. Reprehenderit soluta ipsa ea cumque!",
    kategori: "Kisah",
    tanggal: "2026-12-09",
  },

  // ---- portrait ----
  {
    tipe: "portrait",
    gambar: "assets/images/berita-baik/video5.jpg",
    url: "https://www.youtube.com/",
    judul:
      "Lorem ipsum dolor, sit amet consectetur adipisicing elit. Reprehenderit soluta ipsa ea cumque!",
    kategori: "Doa",
    tanggal: "2026-12-17",
  },
  {
    tipe: "portrait",
    gambar: "assets/images/berita-baik/video6.jpg",
    url: "https://www.youtube.com/",
    judul:
      "Lorem ipsum dolor, sit amet consectetur adipisicing elit. Reprehenderit soluta ipsa ea cumque!",
    kategori: "Kesehatan",
    tanggal: "2026-12-14",
  },
  {
    tipe: "portrait",
    gambar: "assets/images/berita-baik/video7.jpg",
    url: "https://www.youtube.com/",
    judul:
      "Lorem ipsum dolor, sit amet consectetur adipisicing elit. Reprehenderit soluta ipsa ea cumque!",
    kategori: "Fikih",
    tanggal: "2026-12-11",
  },
  {
    tipe: "portrait",
    gambar: "/assets/images/berita-baik/video8.jpg",
    url: "https://www.youtube.com/",
    judul:
      "Lorem ipsum dolor, sit amet consectetur adipisicing elit. Reprehenderit soluta ipsa ea cumque!",
    kategori: "Murottal",
    tanggal: "2026-12-08",
  },
];
