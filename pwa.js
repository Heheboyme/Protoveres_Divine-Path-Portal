(() => {
  "use strict";
  const base = "/Protoveres_Divine-Path-Portal/";
  const standalone = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    navigator.standalone === true;

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register(base + "firebase-messaging-sw.js", { scope: base })
        .catch(error => console.warn("Protoveres offline support:", error));
    });
  }

  if (standalone()) return;

  let installPrompt = null;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "protoveres-pwa-install";
  button.textContent = "↓ Install Divine Path";
  button.setAttribute("aria-label", "Install Protoveres Divine Path as an app");
  button.style.cssText = [
    "position:fixed","right:18px","bottom:18px","z-index:2147483000",
    "border:1px solid rgba(155,190,255,.35)","border-radius:999px",
    "padding:12px 17px","background:linear-gradient(135deg,#6955ff,#087dba)",
    "color:#fff","font:700 13px/1.2 Inter,Segoe UI,Arial,sans-serif",
    "box-shadow:0 12px 32px #0008","cursor:pointer",
    "backdrop-filter:blur(12px)"
  ].join(";");
  document.body.appendChild(button);

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installPrompt = event;
    button.textContent = "↓ Install Divine Path";
    button.dataset.ready = "true";
  });

  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    button.remove();
  });

  button.addEventListener("click", async () => {
    if (installPrompt) {
      const prompt = installPrompt;
      installPrompt = null;
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice?.outcome === "accepted") button.remove();
      return;
    }

    const ua = navigator.userAgent || "";
    let steps = "Mở menu của trình duyệt và chọn Install app / Cài đặt ứng dụng.";
    if (/Android/i.test(ua)) {
      steps = "Trên Android: mở trang bằng Chrome, chạm ⋮ ở góc trên → chọn “Cài đặt ứng dụng” hoặc “Thêm vào màn hình chính” → xác nhận Cài đặt.";
    } else if (/Windows/i.test(ua)) {
      steps = "Trên Windows: trong Chrome, mở ⋮ → Cast, save and share → Install page as app. Trong Microsoft Edge, mở ⋯ → Apps → Install this site as an app.";
    }
    alert("Cài Protoveres Divine Path\n\n" + steps + "\n\nMột số trình duyệt chỉ hiện lựa chọn cài đặt sau khi trang đã tải và được sử dụng một lúc.");
  });
})();