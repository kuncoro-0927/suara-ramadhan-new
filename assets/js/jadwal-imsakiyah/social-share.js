function main() {
  const shareWrapper = document.getElementById("imsakiyah-share-wrapper");
  const shareBtn = document.getElementById("imsakiyah-share-btn");
  const shareMenu = document.getElementById("imsakiyah-share-menu");
  if (!shareWrapper || !shareBtn || !shareMenu) return;

  const url = encodeURIComponent(window.location.href);
  const title = encodeURIComponent(document.title);

  document.getElementById("imsakiyah-share-wa").href =
    `https://wa.me/?text=${title}%20${url}`;
  document.getElementById("imsakiyah-share-x").href =
    `https://twitter.com/intent/tweet?text=${title}&url=${url}`;
  document.getElementById("imsakiyah-share-fb").href =
    `https://www.facebook.com/sharer/sharer.php?u=${url}`;
  document.getElementById("imsakiyah-share-mail").href =
    `mailto:?subject=${title}&body=${url}`;

  function toggleShare(open) {
    shareMenu.classList.toggle("hidden", !open);
    shareBtn.setAttribute("aria-expanded", open);
  }

  shareBtn.addEventListener("click", () => {
    toggleShare(shareMenu.classList.contains("hidden"));
  });

  document.addEventListener("click", (e) => {
    if (!shareWrapper.contains(e.target)) toggleShare(false);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") toggleShare(false);
  });
}

main();
