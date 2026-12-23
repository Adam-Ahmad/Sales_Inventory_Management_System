const UI = {
  fmtCurrency(n) {
    const num = Number(n || 0);
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  },

  fmtDate(val) {
    if (!val) return "-";
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val).slice(0, 10);
    return d.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  },

  fmtDateTime(val) {
    if (!val) return "-";
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  },

  esc(value) {
    return String(value ?? "").replace(
      /[&<>"']/g,
      (ch) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[ch],
    );
  },

  initials(name) {
    return String(name || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("");
  },

  debounce(fn, wait = 200) {
    let timer = null;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), wait);
    };
  },

  toast(message, type = "success", duration = 3400) {
    const container = document.getElementById("toast-container");
    if (!container) return;

    const iconMap = {
      success: "bi-check-circle-fill",
      error: "bi-exclamation-octagon-fill",
      info: "bi-info-circle-fill",
    };

    const el = document.createElement("div");
    el.className = `toast-item ${type}`;
    el.innerHTML = `<i class="bi ${iconMap[type] || iconMap.info}"></i><span>${UI.esc(message)}</span>`;
    container.appendChild(el);

    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(8px)";
      el.style.transition = "all 0.2s ease";
      setTimeout(() => el.remove(), 220);
    }, duration);
  },

  statusBadge(status) {
    const s = String(status || "").toLowerCase();
    return `<span class="status-pill status-${UI.esc(s)}">${UI.esc(s)}</span>`;
  },

  emptyRow(colspan, message, icon = "bi-inbox") {
    return `<tr><td colspan="${colspan}"><div class="empty-state"><i class="bi ${icon}"></i><div>${UI.esc(message)}</div></div></td></tr>`;
  },

  exportCsv(filename, headers, rows) {
    const escapeCell = (val) => {
      const str = String(val ?? "");
      if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };
    const lines = [
      headers.map(escapeCell).join(","),
      ...rows.map((r) => r.map(escapeCell).join(",")),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },

  setButtonLoading(btn, isLoading, loadingText = null) {
    if (!btn) return;
    const spinner = btn.querySelector(".spinner-border");
    const label = btn.querySelector(".btn-label");
    btn.disabled = isLoading;
    if (spinner) spinner.classList.toggle("d-none", !isLoading);
    if (loadingText && label) {
      if (isLoading) {
        label.dataset.origText = label.textContent;
        label.textContent = loadingText;
      } else if (label.dataset.origText) {
        label.textContent = label.dataset.origText;
      }
    }
  },

  openModal({ title, bodyHtml, footerHtml, size = "md", onOpen = null }) {
    const backdrop = document.getElementById("app-modal");
    const dialog = document.getElementById("app-modal-dialog");
    const titleEl = document.getElementById("app-modal-title");
    const bodyEl = document.getElementById("app-modal-body");
    const footerEl = document.getElementById("app-modal-footer");

    dialog.classList.toggle("modal-lg", size === "lg");
    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;
    footerEl.innerHTML = footerHtml;
    backdrop.classList.remove("d-none");

    if (typeof onOpen === "function") onOpen(bodyEl, footerEl);
  },

  closeModal() {
    document.getElementById("app-modal")?.classList.add("d-none");
  },

  confirm({ title = "Confirm Action", message, confirmText = "Confirm", variant = "danger" }) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        UI.closeModal();
        resolve(val);
      };

      UI.openModal({
        title,
        bodyHtml: `<p class="mb-0 text-secondary-token">${UI.esc(message)}</p>`,
        footerHtml: `
          <button type="button" class="btn btn-soft btn-sm" id="modal-confirm-cancel">Cancel</button>
          <button type="button" class="btn btn-${UI.esc(variant)} btn-sm" id="modal-confirm-ok">${UI.esc(confirmText)}</button>
        `,
        onOpen: (_, footer) => {
          footer.querySelector("#modal-confirm-cancel")?.addEventListener("click", () => done(false));
          footer.querySelector("#modal-confirm-ok")?.addEventListener("click", () => done(true));
        },
      });
    });
  },

  getTheme() {
    return localStorage.getItem("sis_theme") || "light";
  },

  applyTheme(theme) {
    const next = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("sis_theme", next);
    const icon = document.getElementById("theme-icon");
    if (icon) {
      icon.className = next === "dark" ? "bi bi-sun" : "bi bi-moon-stars";
    }
    window.dispatchEvent(new CustomEvent("theme:change", { detail: { theme: next } }));
  },
};
