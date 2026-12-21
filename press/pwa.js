(() => {
  "use strict";
  const standalone = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    navigator.standalone === true;

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./service-worker.js", { scope: new URL("./", location.href).pathname })
        .catch(error => console.warn("Protoveres Press offline support:", error));
    });
  }

  if (standalone()) return;

  let installPrompt = null;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "↓ Install Press";
  button.setAttribute("aria-label", "Install Protoveres Press as an app");
  button.style.cssText = [
    "position:fixed","right:18px","bottom:18px","z-index:2147483000",
    "border:1px solid #ffffff35","border-radius:999px","padding:12px 17px",
    "background:#10243b","color:#fff","font:700 12px/1.2 'DM Sans',Arial,sans-serif",
    "box-shadow:0 12px 30px #10243b30","cursor:pointer"
  ].join(";");
  document.body.appendChild(button);

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installPrompt = event;
  });
  window.addEventListener("appinstalled", () => button.remove());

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
      steps = "Trên Android: mở trang bằng Chrome, chạm ⋮ → “Cài đặt ứng dụng” hoặc “Thêm vào màn hình chính” → xác nhận.";
    } else if (/Windows/i.test(ua)) {
      steps = "Trên Windows: Chrome: ⋮ → Cast, save and share → Install page as app. Edge: ⋯ → Apps → Install this site as an app.";
    }
    alert("Cài Protoveres Press\n\n" + steps + "\n\nCác nội dung mới, tài khoản, dữ liệu bài viết và thông báo vẫn cần kết nối Internet.");
  });
})();