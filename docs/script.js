/* =========================
   ClearLagPlus Dashboard JS
   ========================= */

(() => {
  // -------------------------
  // Config
  // -------------------------
  const MODRINTH_PROJECT = "clearlagplus";
  const CURSEFORGE_SLUG = "clearlagplus-1-0-0";
  const REFRESH_MS = 300000; // 5 min

  // -------------------------
  // State
  // -------------------------
  let curseforgeDownloads = 0;
  let modrinthDownloads = 0;
  let lastTotal = 0;

  let chart = null;
  let chartMouseMoveHandler = null;
  let chartMouseLeaveHandler = null;

  let mouseX = 0;
  let mouseY = 0;

  // Logos (préchargés)
  const curseforgeLogo = new Image();
  curseforgeLogo.src = "img/curseforge.png";
  const modrinthLogo = new Image();
  modrinthLogo.src = "img/modrinth.png";

  // -------------------------
  // Utils
  // -------------------------
  const $ = (id) => document.getElementById(id);

  function imagesReady(...imgs) {
    return Promise.all(
      imgs.map(
        (img) =>
          new Promise((resolve) => {
            if (img.complete) return resolve(true);
            img.onload = () => resolve(true);
            img.onerror = () => resolve(false);
          })
      )
    );
  }

  function animateNumber(el, from, to, durationMs = 900) {
    if (!el) return;

    const start = performance.now();
    const diff = to - from;

    function step(now) {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const value = Math.round(from + diff * eased);
      el.textContent = value.toLocaleString("fr-FR");
      if (t < 1) requestAnimationFrame(step);
    }

    requestAnimationFrame(step);
  }

  // -------------------------
  // Mouse tracking (tooltip follow)
  // -------------------------
  window.addEventListener("mousemove", (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
  });

  // -------------------------
  // Modal Télécharger
  // -------------------------
  window.openDownloadModal = function openDownloadModal() {
    const modal = $("downloadModal");
    if (!modal) return;
    modal.style.display = "flex";
  };

  window.closeDownloadModal = function closeDownloadModal() {
    const modal = $("downloadModal");
    if (!modal) return;
    modal.style.display = "none";
  };

  function setupModalUX() {
    const modal = $("downloadModal");
    if (!modal) return;

    // clic sur le fond sombre => ferme
    modal.addEventListener("click", (e) => {
      if (e.target === modal) window.closeDownloadModal();
    });

    // ESC => ferme
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") window.closeDownloadModal();
    });
  }

  // -------------------------
  // API Fetch (no cache)
  // -------------------------
  async function fetchModrinth() {
    const url = `https://api.modrinth.com/v2/project/${MODRINTH_PROJECT}?t=${Date.now()}`;
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw new Error("Modrinth HTTP " + r.status);
    const data = await r.json();
    modrinthDownloads = Number(data.downloads ?? 0);
  }

  async function fetchCurseforge() {
    const url = `https://api.cfwidget.com/minecraft/mc-mods/${CURSEFORGE_SLUG}?t=${Date.now()}`;
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw new Error("CurseForge HTTP " + r.status);
    const data = await r.json();
    curseforgeDownloads = Number(data?.downloads?.total ?? 0);
  }

  // -------------------------
  // Chart render
  // -------------------------
  function renderChart() {
    const canvas = $("downloadsChart");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");

    if (chart) chart.destroy();

    chart = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels: ["CurseForge", "Modrinth"],
        datasets: [
          {
            data: [curseforgeDownloads, modrinthDownloads],
            backgroundColor: ["#f16436", "#1bd96a"],
            borderWidth: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        cutout: "68%",
        interaction: {
          mode: "nearest",
          intersect: true,
        },
        plugins: {
          legend: { display: false },

          // Tooltip HTML externe (logo + chiffre + %)
          tooltip: {
            enabled: false,
            external: (context) => {
              const tooltip = context.tooltip;

              const tt = $("chartTooltip");
              const ttLogo = $("ttLogo");
              const ttTitle = $("ttTitle");
              const ttValue = $("ttValue");
              if (!tt || !ttLogo || !ttTitle || !ttValue) return;

              if (!tooltip || tooltip.opacity === 0) {
                tt.style.display = "none";
                return;
              }

              const dp = tooltip.dataPoints?.[0];
              if (!dp) {
                tt.style.display = "none";
                return;
              }

              const label = dp.label;
              const value = Number(dp.raw ?? 0);

              const arr = (context.chart.data.datasets[0].data || []).map(Number);
              const total = arr.reduce((a, b) => a + b, 0);
              const pct = total > 0 ? ((value / total) * 100).toFixed(1) : "0.0";

              if (label === "CurseForge") {
                ttLogo.src = "img/curseforge.png";
                ttLogo.alt = "CurseForge";
              } else {
                ttLogo.src = "img/modrinth.png";
                ttLogo.alt = "Modrinth";
              }

              ttTitle.textContent = label;
              ttValue.textContent = `${value.toLocaleString("fr-FR")} téléchargements • ${pct}%`;

              // afficher avant mesurer
              tt.style.display = "block";

              // position = souris
              let left = mouseX + 14;
              let top = mouseY + 14;

              // anti-bord
              const pad = 12;
              const box = tt.getBoundingClientRect();

              if (left + box.width + pad > window.innerWidth) {
                left = window.innerWidth - box.width - pad;
              }
              if (top + box.height + pad > window.innerHeight) {
                top = window.innerHeight - box.height - pad;
              }

              tt.style.left = `${left}px`;
              tt.style.top = `${top}px`;
            },
          },
        },
      },
    });

    // Force recalcul tooltip à chaque mouvement => follow réel
    const canvasEl = chart.canvas;

    if (chartMouseMoveHandler) canvasEl.removeEventListener("mousemove", chartMouseMoveHandler);
    if (chartMouseLeaveHandler) canvasEl.removeEventListener("mouseleave", chartMouseLeaveHandler);

    chartMouseMoveHandler = (evt) => {
      const points = chart.getElementsAtEventForMode(evt, "nearest", { intersect: true }, true);

      if (points.length) {
        chart.tooltip.setActiveElements(points, { x: evt.offsetX, y: evt.offsetY });
      } else {
        chart.tooltip.setActiveElements([], { x: evt.offsetX, y: evt.offsetY });
        const tt = $("chartTooltip");
        if (tt) tt.style.display = "none";
      }

      chart.update("none");
    };

    chartMouseLeaveHandler = () => {
      chart.tooltip.setActiveElements([], { x: 0, y: 0 });
      chart.update("none");
      const tt = $("chartTooltip");
      if (tt) tt.style.display = "none";
    };

    canvasEl.addEventListener("mousemove", chartMouseMoveHandler);
    canvasEl.addEventListener("mouseleave", chartMouseLeaveHandler);

    // Texte sous le chart
    const total = curseforgeDownloads + modrinthDownloads;
    const textEl = $("downloadText");
    if (textEl) {
      textEl.innerText =
        `Total: ${total.toLocaleString("fr-FR")} — ` +
        `CurseForge: ${curseforgeDownloads.toLocaleString("fr-FR")} | ` +
        `Modrinth: ${modrinthDownloads.toLocaleString("fr-FR")}`;
    }

    // Compteur animé
    const totalEl = $("totalCount");
    if (totalEl) {
      setTimeout(() => {
        animateNumber(totalEl, lastTotal, total, 900);
        lastTotal = total;
      }, 250);
    }
  }

  // -------------------------
  // Update loop
  // -------------------------
  async function updateData() {
    const textEl = $("downloadText");
    if (textEl) textEl.innerText = "Mise à jour des données...";

    const results = await Promise.allSettled([fetchCurseforge(), fetchModrinth()]);
    const cf = results[0];
    const mr = results[1];

    if (cf.status === "rejected") console.error("CurseForge fetch error:", cf.reason);
    if (mr.status === "rejected") console.error("Modrinth fetch error:", mr.reason);

    renderChart();

    if (textEl) {
      if (cf.status === "rejected" && mr.status === "fulfilled") {
        textEl.innerText += " — (CurseForge non accessible depuis le navigateur)";
      } else if (mr.status === "rejected" && cf.status === "fulfilled") {
        textEl.innerText += " — (Modrinth non accessible)";
      }
    }
  }

  // -------------------------
  // Reveal animations (IntersectionObserver)
  // -------------------------
  function setupReveal() {
    const els = document.querySelectorAll(".reveal");
    if (!els.length) return;

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("active");
            io.unobserve(entry.target); // joue une fois (plus propre)
          }
        });
      },
      { threshold: 0.15 }
    );

    els.forEach((el) => io.observe(el));
  }

  // -------------------------
  // Start
  // -------------------------
  document.addEventListener("DOMContentLoaded", async () => {
    setupModalUX();
    setupReveal();

    await imagesReady(curseforgeLogo, modrinthLogo);
    await updateData();
    setInterval(updateData, REFRESH_MS);
  });
})();