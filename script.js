/**
 * NEXUS TECH — script.js
 * Phase 3 · Checkout, Mock Payments & Final Polish
 * Vanilla JavaScript (ES6+), zero dependencies.
 *
 * Modules:
 *   Header       — sticky glass state (Phase 1)
 *   Navigation   — mobile menu + active filter link (Phase 1)
 *   SmoothScroll — animated in-page anchors (Phase 1)
 *   Cart         — persistent cart state, drawer UI, localStorage
 *   Checkout     — overlay, validation, mock payment, success state
 *   Catalog      — product data, card rendering, filtering/search
 *   Search       — submits the header search into the catalog
 *
 * Phase 3 bridge: `window.NexusTech.cart` and the `checkout:requested`
 * event carry the current line items and subtotal.
 */

"use strict";

const NexusTech = (() => {
  /* ==========================================================
     Configuration & helpers
     ========================================================== */
  const CONFIG = Object.freeze({
    scrollThreshold: 50,
    storageKey: "nexus-tech-cart-v1",
    ordersKey: "nexus-tech-orders-v1",
    locale: "en-US",
    currency: "TND",
    selectors: {
      header: "#siteHeader",
      nav: "#primaryNav",
      navToggle: "#navToggle",
      navLinks: ".nav__link",
      filterLinks: "[data-filter]",
      searchForm: "#searchForm",
      searchInput: "#searchInput",
      productGrid: "#productGrid",
      productCount: "#productCount",
      cartButton: "#cartButton",
      cartBadge: "#cartCount",
      cartDrawer: "#cartDrawer",
      cartOverlay: "#cartOverlay",
      cartItems: "#cartItems",
      cartTotal: "#cartTotal",
      cartClose: "#cartClose",
      checkoutButton: "#checkoutButton",
      checkoutOverlay: "#checkout-overlay",
      checkoutPanel: "#checkoutPanel",
      checkoutForm: "#checkoutForm",
      checkoutItems: "#checkoutItems",
      checkoutSubtotal: "#checkoutSubtotal",
      checkoutShipping: "#checkoutShipping",
      checkoutTotal: "#checkoutTotal",
      checkoutClose: "#checkoutClose",
      checkoutBack: "#checkoutBack",
      checkoutPay: "#checkoutPay",
      checkoutPayLabel: "#payLabel",
      successMessage: "#success-message",
      successOrder: "#successOrder",
      successInvoice: "#successInvoice",
      successPhone: "#successPhone",
      viewInvoice: "#viewInvoice",
      continueShopping: "#continueShopping",
      historyButton: "#historyButton",
      historyBadge: "#historyCount",
      historyDrawer: "#historyDrawer",
      historyOverlay: "#historyOverlay",
      historyList: "#historyList",
      historyClose: "#historyClose",
      historyConfirm: "#historyConfirm",
      invoiceOverlay: "#invoice-overlay",
      invoiceShell: "#invoiceShell",
      invoiceSheet: "#invoiceSheet",
      invoicePrint: "#invoicePrint",
      invoiceDownload: "#invoiceDownload",
      invoiceClose: "#invoiceClose",
    },
  });

  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );

  const $ = (selector, context = document) => context.querySelector(selector);
  const $$ = (selector, context = document) =>
    Array.from(context.querySelectorAll(selector));

  const priceFormatter = new Intl.NumberFormat(CONFIG.locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  /** Formats 6800 → "6,800.00 TND" (Tunisian market pricing) */
  const formatPrice = (value) =>
    `${priceFormatter.format(Number(value) || 0)} ${CONFIG.currency}`;

  /** Escapes interpolated text before it reaches innerHTML */
  const escapeHtml = (value) =>
    String(value).replace(/[&<>"']/g, (char) => {
      const entities = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      };
      return entities[char];
    });

  /* ---------- Tunisian phone helpers (Phase 4) ---------- */

  /** Strips every non-digit and caps the result at 8 national digits */
  const normalizePhone = (value) =>
    String(value == null ? "" : value)
      .replace(/\D/g, "")
      .slice(0, 8);

  /** 22123456 → "22 123 456" (Tunisian national format) */
  const formatPhone = (value) => {
    const digits = normalizePhone(value);
    if (digits.length <= 2) return digits;
    if (digits.length <= 5) return `${digits.slice(0, 2)} ${digits.slice(2)}`;
    return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5)}`;
  };

  const isPhoneValid = (value) => {
    const digits = normalizePhone(value);
    return digits.length === 8 && /^[24579]/.test(digits);
  };

  /* ---------- Order date formatting (fr-TN) ---------- */

  const dateTimeFormatter = new Intl.DateTimeFormat("fr-TN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false, // 22:52, not "10:52 PM", on a French invoice
  });

  const shortDateFormatter = new Intl.DateTimeFormat("fr-TN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const toValidDate = (iso) => {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? null : date;
  };

  /** "4 décembre 2026 à 14:32" */
  const formatDateTime = (iso) => {
    const date = toValidDate(iso);
    if (!date) return "—";
    try {
      return dateTimeFormatter.format(date);
    } catch (error) {
      return date.toLocaleString("fr-FR");
    }
  };

  /** "04 déc. 2026" */
  const formatOrderDate = (iso) => {
    const date = toValidDate(iso);
    if (!date) return "—";
    try {
      return shortDateFormatter.format(date);
    } catch (error) {
      return date.toLocaleDateString("fr-FR");
    }
  };

  /* ---------- Mock company details (invoice letterhead) ---------- */

  const COMPANY = Object.freeze({
    address: "Avenue Habib Bourguiba, Tunis 1000, Tunisie",
    phone: "+216 71 123 456",
    email: "contact@nexustech.tn",
    fiscal: "MF: 1234567/A/M/000",
  });

  /* ==========================================================
     PRODUCT DATA MODEL
     24 products across four categories, priced for the Tunisian
     market (TND).
     Images: Unsplash (verified, hotlink-friendly CDN).
     ========================================================== */
  const PRODUCTS = Object.freeze(
    [
      /* ---------- COMPONENTS ---------- */
      {
        id: "gpu-rtx-4090",
        name: "NVIDIA GeForce RTX 4090",
        category: "components",
        price: 6800,
        image:
          "https://images.unsplash.com/photo-1591488320449-011701bb6704?auto=format&fit=crop&w=600&q=80",
        specs: "24GB GDDR6X · 4K/240 · DLSS 3",
      },
      {
        id: "gpu-rtx-4070-ti",
        name: "NVIDIA GeForce RTX 4070 Ti",
        category: "components",
        price: 3200,
        image:
          "https://images.unsplash.com/photo-1587202372775-e229f172b9d7?auto=format&fit=crop&w=600&q=80",
        specs: "12GB GDDR6X · 1440p/240 · DLSS 3",
      },
      {
        id: "cpu-ryzen-9-7950x",
        name: "AMD Ryzen 9 7950X",
        category: "components",
        price: 2400,
        image:
          "https://images.unsplash.com/photo-1555617981-dac3880eac6e?auto=format&fit=crop&w=600&q=80",
        specs: "16 cores · 32 threads · 5.7GHz boost",
      },
      {
        id: "ram-vengeance-ddr5-32gb",
        name: "Corsair Vengeance DDR5 32GB",
        category: "components",
        price: 550,
        image:
          "https://images.unsplash.com/photo-1541029071515-84cc54f84dc5?auto=format&fit=crop&w=600&q=80",
        specs: "6000MHz · CL30 · 2 × 16GB",
      },
      {
        id: "ssd-samsung-990-pro-2tb",
        name: "Samsung 990 Pro 2TB NVMe",
        category: "components",
        price: 650,
        image:
          "https://images.unsplash.com/photo-1618410320928-25228d811631?auto=format&fit=crop&w=600&q=80",
        specs: "PCIe 4.0 · 7450MB/s · M.2 2280",
      },
      {
        id: "mb-rog-strix-x670e",
        name: "ASUS ROG Strix X670E-E",
        category: "components",
        price: 1250,
        image:
          "https://images.unsplash.com/photo-1591799264318-7e6ef8ddb7ea?auto=format&fit=crop&w=600&q=80",
        specs: "AM5 · DDR5 · PCIe 5.0 · WiFi 6E",
      },

      /* ---------- LAPTOPS ---------- */
      {
        id: "laptop-rog-strix-g16",
        name: "ASUS ROG Strix G16",
        category: "laptops",
        price: 5800,
        image:
          "https://images.unsplash.com/photo-1603302576837-37561b2e2302?auto=format&fit=crop&w=600&q=80",
        specs: 'i9-13980HX · RTX 4070 · 16" 165Hz',
      },
      {
        id: "laptop-legion-pro-5",
        name: "Lenovo Legion Pro 5",
        category: "laptops",
        price: 4500,
        image:
          "https://images.unsplash.com/photo-1593642702821-c8da6771f0c6?auto=format&fit=crop&w=600&q=80",
        specs: 'Ryzen 7 7745HX · RTX 4060 · 16" 165Hz',
      },
      {
        id: "laptop-macbook-pro-14-m3",
        name: 'MacBook Pro 14" M3',
        category: "laptops",
        price: 6200,
        image:
          "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=600&q=80",
        specs: "M3 Pro · 18GB unified · 512GB SSD",
      },
      {
        id: "laptop-hp-victus-15",
        name: "HP Victus 15",
        category: "laptops",
        price: 2800,
        image:
          "https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?auto=format&fit=crop&w=600&q=80",
        specs: 'Core i5-13420H · RTX 3050 · 15.6" 144Hz',
      },
      {
        id: "laptop-zenbook-14-oled",
        name: "ASUS Zenbook 14 OLED",
        category: "laptops",
        price: 3400,
        image:
          "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=600&q=80",
        specs: "Core Ultra 7 · 3K OLED · 1TB",
      },
      {
        id: "laptop-dell-xps-13-plus",
        name: "Dell XPS 13 Plus",
        category: "laptops",
        price: 4900,
        image:
          "https://images.unsplash.com/photo-1611186871348-b1ce696e52c9?auto=format&fit=crop&w=600&q=80",
        specs: 'Core i7-1360P · 13.4" 3.5K OLED · 16GB',
      },

      /* ---------- PHONES ---------- */
      {
        id: "phone-iphone-15-pro-max",
        name: "iPhone 15 Pro Max",
        category: "phones",
        price: 4800,
        image:
          "https://images.unsplash.com/photo-1592750475338-74b7b21085ab?auto=format&fit=crop&w=600&q=80",
        specs: "A17 Pro · 256GB · Titanium",
      },
      {
        id: "phone-galaxy-s24-ultra",
        name: "Samsung Galaxy S24 Ultra",
        category: "phones",
        price: 4200,
        image:
          "https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?auto=format&fit=crop&w=600&q=80",
        specs: "Snapdragon 8 Gen 3 · 200MP · S Pen",
      },
      {
        id: "phone-xiaomi-14-ultra",
        name: "Xiaomi 14 Ultra",
        category: "phones",
        price: 3600,
        image:
          "https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=600&q=80",
        specs: 'Leica optics · 1" sensor · 90W',
      },
      {
        id: "phone-pixel-8-pro",
        name: "Google Pixel 8 Pro",
        category: "phones",
        price: 3100,
        image:
          "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=600&q=80",
        specs: "Tensor G3 · 50MP · 7 years updates",
      },
      {
        id: "phone-iphone-13",
        name: "iPhone 13",
        category: "phones",
        price: 2200,
        image:
          "https://images.unsplash.com/photo-1567581935884-3349723552ca?auto=format&fit=crop&w=600&q=80",
        specs: "A15 Bionic · 128GB · Dual camera",
      },
      {
        id: "phone-galaxy-a55",
        name: "Samsung Galaxy A55 5G",
        category: "phones",
        price: 1400,
        image:
          "https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?auto=format&fit=crop&w=600&q=80",
        specs: "Exynos 1480 · 50MP · 5000mAh",
      },

      /* ---------- PERIPHERALS ---------- */
      {
        id: "monitor-lg-ultragear-27",
        name: 'LG UltraGear 27" 1440p 165Hz',
        category: "peripherals",
        price: 1200,
        image:
          "https://images.unsplash.com/photo-1527814050087-3793815479db?auto=format&fit=crop&w=600&q=80",
        specs: "QHD · 165Hz · 1ms · HDR10",
      },
      {
        id: "monitor-samsung-odyssey-g5",
        name: 'Samsung Odyssey G5 32"',
        category: "peripherals",
        price: 950,
        image:
          "https://images.unsplash.com/photo-1531492746076-161ca9bcad58?auto=format&fit=crop&w=600&q=80",
        specs: "QHD · 165Hz · 1000R curve",
      },
      {
        id: "mouse-logitech-g-pro-x",
        name: "Logitech G Pro X Superlight",
        category: "peripherals",
        price: 450,
        image:
          "https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?auto=format&fit=crop&w=600&q=80",
        specs: "25K DPI · 63g · Wireless",
      },
      {
        id: "keyboard-razer-blackwidow-v4-pro",
        name: "Razer BlackWidow V4 Pro",
        category: "peripherals",
        price: 650,
        image:
          "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=600&q=80",
        specs: "Mechanical Green · RGB · Wrist rest",
      },
      {
        id: "headset-steelseries-nova-pro",
        name: "SteelSeries Arctis Nova Pro Wireless",
        category: "peripherals",
        price: 1100,
        image:
          "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=600&q=80",
        specs: "ANC · Dual battery · Hi-Res",
      },
      {
        id: "keyboard-keychron-q1-pro",
        name: "Keychron Q1 Pro",
        category: "peripherals",
        price: 480,
        image:
          "https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=600&q=80",
        specs: "75% · Hot-swap · Wireless",
      },
    ].map(Object.freeze)
  );

  const CATEGORY_LABELS = Object.freeze({
    components: "Components",
    laptops: "Laptops",
    phones: "Phones",
    peripherals: "Peripherals",
  });

  const getProduct = (productId) =>
    PRODUCTS.find((product) => product.id === productId) || null;

  /** Inline SVG shown if an Unsplash image fails to load */
  const FALLBACK_IMAGE =
    "data:image/svg+xml;charset=UTF-8," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 450">' +
        '<rect width="600" height="450" fill="#141418"/>' +
        '<g fill="none" stroke="#00f0ff" stroke-opacity=".35" stroke-width="2">' +
        '<rect x="250" y="165" width="100" height="100" rx="14"/>' +
        '<path d="M275 165v-20M325 165v-20M275 285v-20M325 285v-20M230 190h20M230 240h20M350 190h20M350 240h20"/>' +
        "</g>" +
        '<text x="300" y="330" fill="#6d6d75" font-family="Inter,Arial,sans-serif" font-size="16" text-anchor="middle" letter-spacing="4">NEXUS TECH</text>' +
        "</svg>"
    );

  /** Shared image-error fallback (capture phase, since error doesn't bubble) */
  const handleImageError = (event) => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement)) return;
    if (image.dataset.fallbackApplied === "true") return;
    image.dataset.fallbackApplied = "true";
    image.src = FALLBACK_IMAGE;
  };

  /* ==========================================================
     Header — glass opacity swap after 50px (Phase 1)
     ========================================================== */
  const Header = (() => {
    let header = null;
    let ticking = false;

    const update = () => {
      if (!header) return;
      header.classList.toggle(
        "is-scrolled",
        window.scrollY > CONFIG.scrollThreshold
      );
      ticking = false;
    };

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    };

    const init = () => {
      header = $(CONFIG.selectors.header);
      if (!header) return;
      update();
      window.addEventListener("scroll", onScroll, { passive: true });
    };

    return { init };
  })();

  /* ==========================================================
     Navigation — mobile menu, active state (Phase 1)
     ========================================================== */
  const Navigation = (() => {
    let header = null;
    let toggle = null;
    let links = [];

    const isOpen = () => header.classList.contains("nav-open");

    const openMenu = () => {
      header.classList.add("nav-open");
      toggle.setAttribute("aria-expanded", "true");
    };

    const closeMenu = () => {
      header.classList.remove("nav-open");
      toggle.setAttribute("aria-expanded", "false");
    };

    const toggleMenu = () => (isOpen() ? closeMenu() : openMenu());

    /** Highlights a nav link (used by the category filters) */
    const setActive = (activeLink) => {
      links.forEach((link) => {
        const isActive = link === activeLink;
        link.classList.toggle("is-active", isActive);
        if (isActive) {
          link.setAttribute("aria-current", "true");
        } else {
          link.removeAttribute("aria-current");
        }
      });
    };

    const init = () => {
      header = $(CONFIG.selectors.header);
      toggle = $(CONFIG.selectors.navToggle);

      if (!header || !toggle || !$(CONFIG.selectors.nav)) return;

      links = $$(CONFIG.selectors.navLinks);

      toggle.addEventListener("click", toggleMenu);

      // Any nav link closes the mobile panel; filtering is handled by Catalog
      links.forEach((link) => {
        link.addEventListener("click", closeMenu);
      });

      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && isOpen()) {
          closeMenu();
          toggle.focus();
        }
      });

      document.addEventListener("click", (event) => {
        if (!isOpen() || header.contains(event.target)) return;
        closeMenu();
      });

      const desktop = window.matchMedia("(min-width: 900px)");
      const handleBreakpoint = (event) => {
        if (event.matches) closeMenu();
      };

      if (typeof desktop.addEventListener === "function") {
        desktop.addEventListener("change", handleBreakpoint);
      } else {
        desktop.addListener(handleBreakpoint); // Safari < 14
      }
    };

    return { init, setActive };
  })();

  /* ==========================================================
     SmoothScroll — in-page anchors (Phase 1)
     ========================================================== */
  const SmoothScroll = (() => {
    const init = () => {
      document.addEventListener("click", (event) => {
        const link = event.target.closest('a[href^="#"]');
        if (!link) return;

        const hash = link.getAttribute("href");
        if (!hash || hash === "#") return;

        const target = document.querySelector(hash);
        if (!target) return;

        event.preventDefault();

        target.scrollIntoView({
          behavior: prefersReducedMotion.matches ? "auto" : "smooth",
          block: "start",
        });

        if (window.history.replaceState) {
          window.history.replaceState(null, "", hash);
        }
      });
    };

    return { init };
  })();

  /* ==========================================================
     CART — state, localStorage, drawer UI
     ========================================================== */
  const Cart = (() => {
    const MAX_QTY = 99;

    /** @type {{ id: string, qty: number }[]} */
    let items = [];
    let els = {};
    let isOpen = false;
    let lastFocused = null;
    let bumpTimer = null;

    const EMPTY_MARKUP = `
      <div class="cart-empty">
        <i class="fa-solid fa-cart-shopping" aria-hidden="true"></i>
        <h3>Your cart is empty</h3>
        <p>Add some hardware to get started.</p>
        <button class="btn btn--ghost" type="button" data-cart-action="browse">
          Browse products
        </button>
      </div>`;

    /* ---------- Persistence ---------- */

    /** Reads and sanitises the saved cart; drops unknown products. */
    const loadCart = () => {
      try {
        const raw = window.localStorage.getItem(CONFIG.storageKey);
        if (!raw) return [];

        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];

        const merged = new Map();

        parsed.forEach((line) => {
          if (!line || typeof line.id !== "string" || !getProduct(line.id)) {
            return;
          }

          const quantity = Math.min(
            MAX_QTY,
            Math.max(1, Math.floor(Number(line.qty)) || 1)
          );

          merged.set(line.id, {
            id: line.id,
            qty: Math.min(MAX_QTY, (merged.get(line.id)?.qty || 0) + quantity),
          });
        });

        return Array.from(merged.values());
      } catch (error) {
        console.warn("[NEXUS TECH] Could not read the saved cart:", error);
        return [];
      }
    };

    /** Persists the current cart. Fails quietly in private/storage-less modes. */
    const saveCart = () => {
      try {
        window.localStorage.setItem(CONFIG.storageKey, JSON.stringify(items));
      } catch (error) {
        console.warn("[NEXUS TECH] Could not persist the cart:", error);
      }
    };

    /* ---------- Derived values ---------- */

    const getItems = () => items.map((line) => ({ ...line }));

    const getCount = () =>
      items.reduce((total, line) => total + line.qty, 0);

    const getSubtotal = () =>
      items.reduce((total, line) => {
        const product = getProduct(line.id);
        return product ? total + product.price * line.qty : total;
      }, 0);

    /* ---------- Rendering ---------- */

    const renderCartItem = (line) => {
      const product = getProduct(line.id);
      if (!product) return "";

      const name = escapeHtml(product.name);
      const unitPrice = formatPrice(product.price);
      const lineTotal = formatPrice(product.price * line.qty);

      return `
        <li class="cart-item" data-cart-id="${product.id}">
          <img
            class="cart-item__img"
            src="${product.image}"
            alt="${name}"
            loading="lazy"
            decoding="async"
          />
          <div class="cart-item__main">
            <h3 class="cart-item__name">${name}</h3>
            <span class="cart-item__price">${unitPrice}</span>
            <div class="qty" role="group" aria-label="Quantity for ${name}">
              <button
                class="qty__btn"
                type="button"
                data-cart-action="decrease"
                data-id="${product.id}"
                aria-label="Decrease quantity of ${name}"
              >
                <i class="fa-solid fa-minus" aria-hidden="true"></i>
              </button>
              <span class="qty__value">${line.qty}</span>
              <button
                class="qty__btn"
                type="button"
                data-cart-action="increase"
                data-id="${product.id}"
                aria-label="Increase quantity of ${name}"
              >
                <i class="fa-solid fa-plus" aria-hidden="true"></i>
              </button>
            </div>
          </div>
          <div class="cart-item__side">
            <button
              class="cart-item__remove"
              type="button"
              data-cart-action="remove"
              data-id="${product.id}"
              aria-label="Remove ${name} from cart"
            >
              <i class="fa-solid fa-trash" aria-hidden="true"></i>
            </button>
            <span class="cart-item__total">${lineTotal}</span>
          </div>
        </li>`;
    };

    const updateBadge = (animate = true) => {
      if (!els.button || !els.badge) return;

      const count = getCount();

      els.badge.textContent = count > 99 ? "99+" : String(count);
      els.badge.dataset.count = String(count);
      els.button.classList.toggle("has-items", count > 0);
      els.button.setAttribute(
        "aria-label",
        `Open cart, ${count} ${count === 1 ? "item" : "items"}`
      );

      if (!animate) return;

      els.badge.classList.remove("is-bump");
      void els.badge.offsetWidth; // restart the animation
      els.badge.classList.add("is-bump");

      window.clearTimeout(bumpTimer);
      bumpTimer = window.setTimeout(() => {
        els.badge.classList.remove("is-bump");
      }, 340);
    };

    /** Rebuilds the drawer from cart state. Runs on every cart:updated. */
    const renderCart = (animate = true) => {
      if (!els.list || !els.total) return;

      // Preserve keyboard focus across innerHTML replacement
      const focused =
        isOpen && els.list.contains(document.activeElement)
          ? {
              action: document.activeElement.dataset.cartAction,
              id: document.activeElement.dataset.id,
            }
          : null;

      els.list.innerHTML = items.length
        ? items.map(renderCartItem).join("")
        : EMPTY_MARKUP;

      els.total.textContent = formatPrice(getSubtotal());
      if (els.checkout) els.checkout.disabled = items.length === 0;

      if (focused && focused.action) {
        const restored = els.list.querySelector(
          `[data-cart-action="${focused.action}"][data-id="${focused.id}"]`
        );
        if (restored) {
          restored.focus();
        } else if (isOpen && els.close) {
          els.close.focus();
        }
      }

      updateBadge(animate);
    };

    /* ---------- Mutations ---------- */

    /** Announces state changes; renderCart listens for this event. */
    const notify = () => {
      document.dispatchEvent(
        new CustomEvent("cart:updated", {
          detail: {
            items: getItems(),
            count: getCount(),
            subtotal: getSubtotal(),
          },
        })
      );
    };

    const commit = () => {
      saveCart();
      notify();
    };

    const addToCart = (productId) => {
      if (!getProduct(productId)) return;

      const line = items.find((entry) => entry.id === productId);

      if (line) {
        line.qty = Math.min(MAX_QTY, line.qty + 1);
      } else {
        items.push({ id: productId, qty: 1 });
      }

      commit();
      open();
    };

    const removeFromCart = (productId) => {
      const next = items.filter((line) => line.id !== productId);
      if (next.length === items.length) return;
      items = next;
      commit();
    };

    /** change = +1 / -1. Dropping below 1 removes the line. */
    const updateQuantity = (productId, change) => {
      const line = items.find((entry) => entry.id === productId);
      if (!line) return;

      const nextQty = line.qty + Number(change);

      if (nextQty <= 0) {
        removeFromCart(productId);
        return;
      }

      line.qty = Math.min(MAX_QTY, nextQty);
      commit();
    };

    const clear = () => {
      if (!items.length) return;
      items = [];
      commit();
    };

    /* ---------- Drawer open / close ---------- */

    const handleKeydown = (event) => {
      if (!isOpen) return;

      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }

      if (event.key !== "Tab") return;

      // Focus trap inside the dialog
      const focusable = $$(
        'button:not([disabled]), a[href], input, [tabindex]:not([tabindex="-1"])',
        els.drawer
      );
      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    const open = () => {
      if (!els.drawer || isOpen) return;

      isOpen = true;
      lastFocused = document.activeElement;
      document.body.classList.add("is-cart-open");
      els.drawer.setAttribute("aria-hidden", "false");
      els.overlay.setAttribute("aria-hidden", "false");
      els.button.setAttribute("aria-expanded", "true");
      document.addEventListener("keydown", handleKeydown);

      // Only one drawer at a time (Phase 4 history listens for this)
      document.dispatchEvent(new CustomEvent("cart:opened"));

      window.setTimeout(() => {
        if (isOpen && els.close) els.close.focus();
      }, 120);
    };

    const close = () => {
      if (!els.drawer || !isOpen) return;

      isOpen = false;
      document.body.classList.remove("is-cart-open");
      document.removeEventListener("keydown", handleKeydown);
      els.drawer.setAttribute("aria-hidden", "true");
      els.overlay.setAttribute("aria-hidden", "true");
      els.button.setAttribute("aria-expanded", "false");

      if (lastFocused && typeof lastFocused.focus === "function") {
        lastFocused.focus();
      }
    };

    /* ---------- Event wiring ---------- */

    const handleListClick = (event) => {
      const control = event.target.closest("[data-cart-action]");
      if (!control) return;

      const { cartAction: action, id } = control.dataset;

      if (action === "increase") {
        updateQuantity(id, 1);
      } else if (action === "decrease") {
        updateQuantity(id, -1);
      } else if (action === "remove") {
        removeFromCart(id);
      } else if (action === "browse") {
        close();
        const products = $("#products");
        if (products) {
          products.scrollIntoView({
            behavior: prefersReducedMotion.matches ? "auto" : "smooth",
            block: "start",
          });
        }
      }
    };

    const handleCheckout = () => {
      if (!items.length) return;

      document.dispatchEvent(
        new CustomEvent("checkout:requested", {
          detail: { items: getItems(), subtotal: getSubtotal() },
        })
      );

      // The Checkout module listens for this event and takes over the view.
      // Cart.close() runs there too, so the drawer never sits behind the dialog.
    };

    const init = () => {
      els = {
        button: $(CONFIG.selectors.cartButton),
        badge: $(CONFIG.selectors.cartBadge),
        drawer: $(CONFIG.selectors.cartDrawer),
        overlay: $(CONFIG.selectors.cartOverlay),
        list: $(CONFIG.selectors.cartItems),
        total: $(CONFIG.selectors.cartTotal),
        close: $(CONFIG.selectors.cartClose),
        checkout: $(CONFIG.selectors.checkoutButton),
      };

      if (!els.button || !els.badge || !els.drawer || !els.list) return;

      // Restore the persisted cart before the first paint
      items = loadCart();

      els.button.setAttribute("aria-expanded", "false");
      els.button.addEventListener("click", open);
      els.overlay.addEventListener("click", close);

      if (els.close) els.close.addEventListener("click", close);
      if (els.checkout) els.checkout.addEventListener("click", handleCheckout);

      els.list.addEventListener("click", handleListClick);
      els.list.addEventListener("error", handleImageError, true);

      // Re-render whenever any part of the app mutates the cart
      document.addEventListener("cart:updated", () => renderCart(true));

      renderCart(false);
    };

    return {
      init,
      open,
      close,
      addToCart,
      removeFromCart,
      updateQuantity,
      clear,
      renderCart,
      saveCart,
      loadCart,
      getItems,
      getCount,
      getSubtotal,
    };
  })();

  /* ==========================================================
     CATALOG — rendering, category filters, search
     ========================================================== */
  const Catalog = (() => {
    const state = { category: "all", query: "" };

    let grid = null;
    let countEl = null;

    const matchesFilters = (product) => {
      const inCategory =
        state.category === "all" || product.category === state.category;
      const matchesQuery =
        !state.query ||
        product.name.toLowerCase().includes(state.query.toLowerCase());
      return inCategory && matchesQuery;
    };

    const describeResults = (count) => {
      const noun = count === 1 ? "product" : "products";

      if (state.query) {
        return `${count} ${noun} for “${state.query}”`;
      }

      if (state.category === "all") {
        return `${count} ${noun} · all categories`;
      }

      return `${count} ${noun} · ${CATEGORY_LABELS[
        state.category
      ].toLowerCase()}`;
    };

    const renderProductCard = (product, index) => {
      const name = escapeHtml(product.name);
      const category =
        CATEGORY_LABELS[product.category] || product.category;

      return `
        <article
          class="product-card"
          style="--card-delay: ${Math.min(index * 45, 315)}ms"
        >
          <div class="product-card__media">
            <img
              src="${product.image}"
              alt="${name}"
              loading="lazy"
              decoding="async"
            />
            <span class="product-card__tag">${category}</span>
          </div>
          <div class="product-card__body">
            <h3 class="product-card__name">${name}</h3>
            <p class="product-card__specs">${escapeHtml(product.specs)}</p>
            <div class="product-card__footer">
              <span class="product-card__price">${formatPrice(
                product.price
              )}</span>
              <button
                class="btn btn--primary product-card__add"
                type="button"
                data-add-to-cart="${product.id}"
                aria-label="Add ${name} to cart"
              >
                <i class="fa-solid fa-plus" aria-hidden="true"></i>
                Add
              </button>
            </div>
          </div>
        </article>`;
    };

    const renderProducts = (productsArray) => {
      if (!grid) return;

      if (!productsArray.length) {
        grid.innerHTML = `
          <div class="product-empty">
            <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
            <h3>No products match your filters</h3>
            <p>Try another search term or reset the category filter.</p>
            <button class="btn btn--ghost" type="button" data-reset-filters>
              Reset filters
            </button>
          </div>`;
      } else {
        grid.innerHTML = productsArray.map(renderProductCard).join("");
      }

      if (countEl) countEl.textContent = describeResults(productsArray.length);
    };

    const applyFilters = () => {
      renderProducts(PRODUCTS.filter(matchesFilters));
    };

    const resetFilters = () => {
      state.category = "all";
      state.query = "";

      const allLink = $('[data-filter="all"]');
      if (allLink) Navigation.setActive(allLink);

      const input = $(CONFIG.selectors.searchInput);
      if (input) input.value = "";

      applyFilters();
    };

    const scrollToProducts = () => {
      const section = $("#products");
      if (!section) return;
      section.scrollIntoView({
        behavior: prefersReducedMotion.matches ? "auto" : "smooth",
        block: "start",
      });
    };

    const init = () => {
      grid = $(CONFIG.selectors.productGrid);
      countEl = $(CONFIG.selectors.productCount);
      if (!grid) return;

      // Initial catalog render
      renderProducts(PRODUCTS);

      // Category filters (All / Components / Laptops / Phones)
      $$(CONFIG.selectors.filterLinks).forEach((link) => {
        link.addEventListener("click", () => {
          state.category = link.dataset.filter || "all";
          Navigation.setActive(link);
          applyFilters();
        });
      });

      // Search submitted from the header
      document.addEventListener("search:submitted", (event) => {
        state.query = String(event.detail?.query || "").trim();
        applyFilters();
        scrollToProducts();
      });

      // Clearing the input resets the query without a submit
      const input = $(CONFIG.selectors.searchInput);
      if (input) {
        input.addEventListener("input", () => {
          if (input.value.trim() !== "" || !state.query) return;
          state.query = "";
          applyFilters();
        });
      }

      // Delegated: add-to-cart + empty-state reset
      grid.addEventListener("click", (event) => {
        const addButton = event.target.closest("[data-add-to-cart]");
        if (addButton) {
          Cart.addToCart(addButton.dataset.addToCart);
          return;
        }

        if (event.target.closest("[data-reset-filters]")) {
          resetFilters();
        }
      });

      grid.addEventListener("error", handleImageError, true);
    };

    return { init, renderProducts, resetFilters };
  })();

  /* ==========================================================
     SEARCH — header form → `search:submitted` custom event
     ========================================================== */
  const Search = (() => {
    const init = () => {
      const form = $(CONFIG.selectors.searchForm);
      const input = $(CONFIG.selectors.searchInput);
      if (!form || !input) return;

      form.addEventListener("submit", (event) => {
        event.preventDefault();

        const query = input.value.trim();

        if (!query) {
          input.focus();
          return;
        }

        document.dispatchEvent(
          new CustomEvent("search:submitted", { detail: { query } })
        );
      });
    };

    return { init };
  })();

  /* ==========================================================
     CHECKOUT — overlay, form validation, mock payment (Phase 3)
     Opens when the Cart dispatches `checkout:requested`.
     ========================================================== */
  const Checkout = (() => {
    const SHIPPING = 15; // TND — flat nationwide delivery in Tunisia
    const PROCESSING_MS = 2500;

    let els = {};
    let isOpen = false;
    let isProcessing = false;
    let focusTimer = null;
    let lastOrder = null;

    /* ---------- Validation rules (keyed by input name) ---------- */

    const validators = {
      name(value) {
        const name = value.trim();
        if (!name) return "Please enter your full name.";
        return name.length < 2 ? "That name looks too short." : "";
      },

      email(value) {
        const email = value.trim();
        if (!email) return "Please enter your email address.";
        return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)
          ? ""
          : "Enter a valid email address.";
      },

      phone(value) {
        const digits = normalizePhone(value);
        if (!digits) return "Veuillez saisir votre numéro de téléphone.";
        if (!isPhoneValid(digits)) {
          return "Numéro invalide (8 chiffres, ex: 22 123 456).";
        }
        return "";
      },

      address(value) {
        const address = value.trim();
        if (!address) return "Please enter your shipping address.";
        return address.length < 6 ? "Add a street, city and postcode." : "";
      },

      card(value) {
        const digits = value.replace(/\D/g, "");
        if (!digits) return "Please enter your card number.";
        return digits.length === 16 ? "" : "Card number must be 16 digits.";
      },

      expiry(value) {
        const match = /^(\d{2})\s*\/\s*(\d{2})$/.exec(value.trim());
        if (!match) return "Use the MM/YY format.";

        const month = Number(match[1]);
        if (month < 1 || month > 12) return "Month must be between 01 and 12.";

        // A card is valid through the last day of its printed month
        const expiresAt = new Date(2000 + Number(match[2]), month, 1);
        return expiresAt <= new Date() ? "That card has expired." : "";
      },

      cvv(value) {
        return /^\d{3,4}$/.test(value.trim())
          ? ""
          : "CVV must be 3 or 4 digits.";
      },
    };

    /* ---------- Error painting ---------- */

    const setFieldError = (input, message) => {
      const field = input.closest(".field");
      const error = document.getElementById(`err-${input.name}`);

      input.classList.toggle("is-invalid", Boolean(message));
      input.setAttribute("aria-invalid", message ? "true" : "false");
      if (field) field.classList.toggle("has-error", Boolean(message));
      if (error) error.textContent = message;
    };

    const validateField = (input) => {
      const validate = validators[input.name];
      if (!validate) return true;

      const message = validate(input.value);
      setFieldError(input, message);
      return message === "";
    };

    const formInputs = () => (els.form ? $$("input[name]", els.form) : []);

    /** Validates every field and focuses the first offender. */
    const validateForm = () => {
      const invalid = formInputs().filter((input) => !validateField(input));
      if (invalid.length) invalid[0].focus({ preventScroll: true });
      return invalid.length === 0;
    };

    /* ---------- Order summary ---------- */

    const renderSummary = (items) => {
      const subtotal = items.reduce((total, line) => {
        const product = getProduct(line.id);
        return product ? total + product.price * line.qty : total;
      }, 0);

      if (els.items) {
        els.items.innerHTML = items
          .map((line) => {
            const product = getProduct(line.id);
            if (!product) return "";

            const name = escapeHtml(product.name);

            return `
            <li class="checkout__item">
              <img
                src="${product.image}"
                alt="${name}"
                loading="lazy"
                decoding="async"
              />
              <div>
                <p class="checkout__item-name">${name}</p>
                <p class="checkout__item-meta">Qty ${line.qty} · ${formatPrice(
              product.price
            )} each</p>
              </div>
              <span class="checkout__item-price">${formatPrice(
                product.price * line.qty
              )}</span>
            </li>`;
          })
          .join("");
      }

      if (els.subtotal) els.subtotal.textContent = formatPrice(subtotal);
      if (els.shipping) els.shipping.textContent = formatPrice(SHIPPING);
      if (els.total) {
        // Tunisia prices are TTC — the total is simply items + shipping.
        els.total.textContent = formatPrice(subtotal + SHIPPING);
      }
    };

    /* ---------- Payment state ---------- */

    const startProcessing = () => {
      isProcessing = true;
      if (!els.pay) return;

      els.pay.disabled = true;
      els.pay.classList.add("is-processing");
      els.pay.setAttribute("aria-busy", "true");
      if (els.payLabel) els.payLabel.textContent = "Processing…";
    };

    const stopProcessing = () => {
      isProcessing = false;
      if (!els.pay) return;

      els.pay.disabled = false;
      els.pay.classList.remove("is-processing");
      els.pay.removeAttribute("aria-busy");
      if (els.payLabel) els.payLabel.textContent = "Pay Now";
    };

    /* ---------- Order object (Phase 4) ---------- */

    const fieldValue = (name) => {
      const input = els.form ? $(`input[name="${name}"]`, els.form) : null;
      return input ? input.value.trim() : "";
    };

    const readCustomer = () => ({
      name: fieldValue("name"),
      email: fieldValue("email"),
      phone: normalizePhone(fieldValue("phone")),
      address: fieldValue("address"),
    });

    /** Snapshot of the cart + customer, priced TTC (subtotal + shipping). */
    const buildOrder = () => {
      const items = Cart.getItems()
        .map((line) => {
          const product = getProduct(line.id);
          if (!product) return null;
          return {
            id: product.id,
            name: product.name,
            price: product.price,
            qty: line.qty,
            image: product.image,
          };
        })
        .filter(Boolean);

      const subtotal = items.reduce(
        (total, item) => total + item.price * item.qty,
        0
      );

      return {
        id: `NX-${String(Date.now()).slice(-6)}`,
        invoiceNumber: "", // assigned by Orders.add (FAC-YYYY-0001)
        date: new Date().toISOString(),
        customer: readCustomer(),
        items,
        subtotal,
        shipping: SHIPPING,
        total: subtotal + SHIPPING, // TTC — no tax line
      };
    };

    /** Mock success: persist the order, then reveal the checkmark. */
    const completeOrder = () => {
      stopProcessing();

      // Persist BEFORE clearing the cart so the history always has the items
      const order = Orders.add(buildOrder());
      lastOrder = order;

      if (els.successOrder) els.successOrder.textContent = `#${order.id}`;
      if (els.successInvoice) {
        els.successInvoice.textContent = order.invoiceNumber;
      }
      if (els.successPhone) {
        els.successPhone.textContent = `+216 ${formatPhone(order.customer.phone)}`;
      }

      if (els.panel) els.panel.classList.add("is-complete");
      if (els.success) els.success.setAttribute("aria-hidden", "false");

      // Empties state + localStorage; cart:updated repaints badge and drawer
      Cart.clear();

      window.setTimeout(() => {
        if (isOpen && els.invoiceButton) {
          els.invoiceButton.focus({ preventScroll: true });
        }
      }, 600);
    };

    const handleSubmit = (event) => {
      event.preventDefault();
      if (isProcessing || !isOpen) return;
      if (!validateForm()) return;

      startProcessing();

      // Simulated payment gateway round-trip
      window.setTimeout(() => {
        if (!isOpen) return;
        completeOrder();
      }, PROCESSING_MS);
    };

    /* ---------- Open / close ---------- */

    const open = () => {
      if (!els.overlay || isOpen) return;

      const items = Cart.getItems();
      if (!items.length) return;

      isOpen = true;
      isProcessing = false;

      renderSummary(items);
      formInputs().forEach((input) => setFieldError(input, ""));
      stopProcessing();

      if (els.panel) els.panel.classList.remove("is-complete");
      if (els.success) els.success.setAttribute("aria-hidden", "true");

      Cart.close(); // the drawer must not linger behind the dialog
      document.body.classList.add("is-checkout-open");
      els.overlay.setAttribute("aria-hidden", "false");
      document.addEventListener("keydown", handleKeydown);

      window.clearTimeout(focusTimer);
      focusTimer = window.setTimeout(() => {
        if (isOpen && els.firstInput) {
          els.firstInput.focus({ preventScroll: true });
        }
      }, 430);
    };

    const close = ({ reopenCart = false } = {}) => {
      if (!els.overlay || !isOpen) return;

      isOpen = false;
      isProcessing = false;
      window.clearTimeout(focusTimer);
      stopProcessing();

      document.body.classList.remove("is-checkout-open");
      els.overlay.setAttribute("aria-hidden", "true");
      document.removeEventListener("keydown", handleKeydown);

      // "Back to Cart" returns to the drawer with the same line items
      if (reopenCart && Cart.getItems().length) {
        Cart.open();
        return;
      }

      const cartButton = $(CONFIG.selectors.cartButton);
      if (cartButton) cartButton.focus({ preventScroll: true });
    };

    /** "Continue Shopping" — reset the whole flow and return to the store. */
    const handleContinue = () => {
      if (els.form) els.form.reset();
      formInputs().forEach((input) => setFieldError(input, ""));
      if (els.panel) els.panel.classList.remove("is-complete");
      if (els.success) els.success.setAttribute("aria-hidden", "true");
      stopProcessing();

      close();

      const products = $("#products");
      if (products) {
        products.scrollIntoView({
          behavior: prefersReducedMotion.matches ? "auto" : "smooth",
          block: "start",
        });
      }
    };

    /* ---------- Input helpers ---------- */

    /** Formats card/expiry/CVV as the user types and clears stale errors. */
    const handleInput = (event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement)) return;

      if (input.name === "card") {
        const digits = input.value.replace(/\D/g, "").slice(0, 16);
        input.value = digits.replace(/(\d{4})(?=\d)/g, "$1 ");
      } else if (input.name === "expiry") {
        const digits = input.value.replace(/\D/g, "").slice(0, 4);
        input.value =
          digits.length > 2
            ? `${digits.slice(0, 2)}/${digits.slice(2)}`
            : digits;
      } else if (input.name === "cvv") {
        input.value = input.value.replace(/\D/g, "").slice(0, 4);
      } else if (input.name === "phone") {
        input.value = formatPhone(input.value);
      }

      const validate = validators[input.name];
      if (validate && input.classList.contains("is-invalid") && !validate(input.value)) {
        setFieldError(input, "");
      }
    };

    /** Flags a bad value as soon as the user leaves a filled field. */
    const handleBlur = (event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement)) return;
      if (!validators[input.name]) return;
      if (!input.value.trim()) return; // empty fields are flagged on submit

      validateField(input);
    };

    /** Escape to close (unless paying) + focus trap inside the panel. */
    const handleKeydown = (event) => {
      if (!isOpen) return;
      // The invoice dialog stacks on top and owns the keyboard while open
      if (document.body.classList.contains("is-invoice-open")) return;

      if (event.key === "Escape") {
        event.preventDefault();
        if (!isProcessing) close();
        return;
      }

      if (event.key !== "Tab" || !els.panel) return;

      const focusable = $$(
        'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        els.panel
      ).filter((element) => element.offsetParent !== null);

      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    /* ---------- Wiring ---------- */

    const init = () => {
      els = {
        overlay: $(CONFIG.selectors.checkoutOverlay),
        panel: $(CONFIG.selectors.checkoutPanel),
        form: $(CONFIG.selectors.checkoutForm),
        items: $(CONFIG.selectors.checkoutItems),
        subtotal: $(CONFIG.selectors.checkoutSubtotal),
        shipping: $(CONFIG.selectors.checkoutShipping),
        total: $(CONFIG.selectors.checkoutTotal),
        close: $(CONFIG.selectors.checkoutClose),
        back: $(CONFIG.selectors.checkoutBack),
        pay: $(CONFIG.selectors.checkoutPay),
        payLabel: $(CONFIG.selectors.checkoutPayLabel),
        success: $(CONFIG.selectors.successMessage),
        successOrder: $(CONFIG.selectors.successOrder),
        successInvoice: $(CONFIG.selectors.successInvoice),
        successPhone: $(CONFIG.selectors.successPhone),
        invoiceButton: $(CONFIG.selectors.viewInvoice),
        continue: $(CONFIG.selectors.continueShopping),
      };

      if (!els.overlay || !els.form) return;

      els.firstInput = $('input[name="name"]', els.form);

      els.form.addEventListener("submit", handleSubmit);
      els.form.addEventListener("input", handleInput);
      els.form.addEventListener("blur", handleBlur, true);

      if (els.close) els.close.addEventListener("click", () => close());
      if (els.back) {
        els.back.addEventListener("click", () => close({ reopenCart: true }));
      }
      if (els.continue) els.continue.addEventListener("click", handleContinue);
      if (els.invoiceButton) {
        els.invoiceButton.addEventListener("click", () => {
          if (lastOrder) Invoice.open(lastOrder, { from: "checkout" });
        });
      }
      if (els.items) els.items.addEventListener("error", handleImageError, true);

      // Phase 2 → 3 bridge
      document.addEventListener("checkout:requested", open);
    };

    return { init, open, close };
  })();

  /* ==========================================================
     ORDERS — persisted purchase history (Phase 4)
     localStorage key: nexus-tech-orders-v1
     ========================================================== */
  const Orders = (() => {
    const MAX_ORDERS = 100;

    /** @type {object[]} newest first */
    let orders = [];
    let els = {};

    const load = () => {
      try {
        const raw = window.localStorage.getItem(CONFIG.ordersKey);
        if (!raw) return [];

        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];

        return parsed
          .filter(
            (order) =>
              order &&
              typeof order.id === "string" &&
              typeof order.invoiceNumber === "string" &&
              Array.isArray(order.items)
          )
          .slice(0, MAX_ORDERS);
      } catch (error) {
        console.warn("[NEXUS TECH] Could not read saved orders:", error);
        return [];
      }
    };

    const save = () => {
      try {
        window.localStorage.setItem(CONFIG.ordersKey, JSON.stringify(orders));
      } catch (error) {
        console.warn("[NEXUS TECH] Could not persist orders:", error);
      }
    };

    const getAll = () =>
      orders.map((order) => ({
        ...order,
        customer: { ...(order.customer || {}) },
        items: (order.items || []).map((item) => ({ ...item })),
      }));

    const get = (id) => orders.find((order) => order.id === id) || null;
    const getCount = () => orders.length;

    const notify = () => {
      document.dispatchEvent(
        new CustomEvent("orders:updated", {
          detail: { orders: getAll(), count: getCount() },
        })
      );
    };

    /** FAC-2026-0001 — sequential, restarting at 1 each calendar year */
    const nextInvoiceNumber = () => {
      const prefix = `FAC-${new Date().getFullYear()}-`;
      const highest = orders.reduce((max, order) => {
        const number =
          order.invoiceNumber && order.invoiceNumber.startsWith(prefix)
            ? Number.parseInt(order.invoiceNumber.slice(prefix.length), 10)
            : 0;
        return Number.isFinite(number) && number > max ? number : max;
      }, 0);

      return `${prefix}${String(highest + 1).padStart(4, "0")}`;
    };

    const add = (draft) => {
      const order = {
        ...draft,
        invoiceNumber: draft.invoiceNumber || nextInvoiceNumber(),
      };

      orders = [order, ...orders].slice(0, MAX_ORDERS);
      save();
      notify();
      return order;
    };

    const clear = () => {
      orders = [];
      save();
      notify();
    };

    /** Header badge — hidden while there is nothing saved. */
    const updateBadge = () => {
      if (!els.button || !els.badge) return;

      const count = getCount();

      els.badge.textContent = count > 99 ? "99+" : String(count);
      els.badge.dataset.count = String(count);
      els.badge.hidden = count === 0;
      els.button.classList.toggle("has-items", count > 0);
      els.button.setAttribute(
        "aria-label",
        count
          ? `Historique des commandes, ${count} commande${count > 1 ? "s" : ""}`
          : "Historique des commandes"
      );
    };

    const init = () => {
      els = {
        button: $(CONFIG.selectors.historyButton),
        badge: $(CONFIG.selectors.historyBadge),
      };

      orders = load();
      updateBadge();
      document.addEventListener("orders:updated", updateBadge);
    };

    return { init, add, clear, get, getAll, getCount, updateBadge };
  })();

  /* ==========================================================
     INVOICE — "La Facture" (Phase 4)
     Premium dark sheet on screen, black-on-white for print/download.
     ========================================================== */
  const Invoice = (() => {
    let els = {};
    let isOpen = false;
    let activeOrder = null;
    let lastFocused = null;
    let returnTo = null;

    /* Self-contained stylesheet for the downloaded .html file */
    const STANDALONE_CSS = `
      * { box-sizing: border-box; }
      body {
        margin: 0;
        padding: 28px;
        background: #f3f4f7;
        color: #15171c;
        font-family: "Inter", "Segoe UI", Arial, sans-serif;
        font-size: 13px;
        line-height: 1.55;
      }
      .invoice {
        max-width: 820px;
        margin: 0 auto;
        padding: 42px 46px;
        background: #fff;
        border: 1px solid #e2e4e9;
      }
      .invoice__head {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 24px;
        padding-bottom: 22px;
        border-bottom: 2px solid #15171c;
      }
      .invoice__logo {
        margin: 0 0 8px;
        font-size: 22px;
        font-weight: 800;
        letter-spacing: 0.14em;
      }
      .invoice__logo span { color: #0a8f9b; }
      .invoice__company { font-style: normal; color: #4a4f5a; font-size: 12px; }
      .invoice__ident { text-align: right; }
      .invoice__title {
        margin: 0;
        font-size: 26px;
        font-weight: 800;
        letter-spacing: 0.22em;
      }
      .invoice__number { margin: 4px 0 0; font-size: 14px; font-weight: 600; }
      .invoice__ref, .invoice__date { margin: 2px 0 0; color: #5a606c; font-size: 12px; }
      .invoice__paid {
        display: inline-block;
        margin-top: 10px;
        padding: 3px 10px;
        border: 1px solid #0a8f9b;
        color: #0a7f8a;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
      }
      .invoice__party { margin: 24px 0 22px; }
      .invoice__party-title {
        margin: 0 0 6px;
        color: #6a7080;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.16em;
        text-transform: uppercase;
      }
      .invoice__party p { margin: 1px 0; font-size: 12.5px; }
      .invoice__party-name { font-size: 14px !important; font-weight: 600; }
      .invoice__table { width: 100%; border-collapse: collapse; margin-bottom: 22px; }
      .invoice__table th {
        padding: 9px 8px;
        border-bottom: 1px solid #15171c;
        background: #f5f6f8;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.1em;
        text-align: left;
        text-transform: uppercase;
      }
      .invoice__table td {
        padding: 10px 8px;
        border-bottom: 1px solid #e6e8ed;
        vertical-align: top;
      }
      .invoice__designation { font-weight: 500; }
      .invoice__qty { width: 60px; text-align: center; }
      .invoice__amount { width: 130px; text-align: right; white-space: nowrap; }
      .invoice__totals { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
      .invoice__totals dl { width: 280px; margin: 0; }
      .invoice__total-row {
        display: flex;
        justify-content: space-between;
        gap: 16px;
        padding: 4px 0;
        color: #4a4f5a;
        font-size: 12.5px;
      }
      .invoice__total-row--grand {
        margin-top: 6px;
        padding-top: 10px;
        border-top: 2px solid #15171c;
        color: #15171c;
        font-size: 15px;
        font-weight: 800;
      }
      .invoice__total-row--grand dd { color: #0a8f9b; }
      .invoice__ttc { margin: 4px 0 0; color: #6a7080; font-size: 11px; }
      .invoice__foot {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 8px;
        margin-top: 30px;
        padding-top: 16px;
        border-top: 1px solid #e2e4e9;
        color: #5a606c;
        font-size: 11.5px;
      }
      .invoice__thanks { font-weight: 700; color: #15171c; }
      .invoice__foot p { margin: 0; }
    `;

    const totalsOf = (order) => {
      const items = Array.isArray(order.items) ? order.items : [];
      const subtotal =
        typeof order.subtotal === "number"
          ? order.subtotal
          : items.reduce(
              (sum, item) =>
                sum + (Number(item.price) || 0) * (Number(item.qty) || 0),
              0
            );
      const shipping = Number(order.shipping) || 0;
      const total =
        typeof order.total === "number" ? order.total : subtotal + shipping;

      return { subtotal, shipping, total };
    };

    /** Single markup source: styled dark on screen, light in print/download. */
    const invoiceMarkup = (order) => {
      const customer = order.customer || {};
      const items = Array.isArray(order.items) ? order.items : [];
      const { subtotal, shipping, total } = totalsOf(order);

      const rows = items
        .map((item) => {
          const price = Number(item.price) || 0;
          const qty = Number(item.qty) || 0;

          return `
              <tr>
                <td class="invoice__designation">${escapeHtml(item.name)}</td>
                <td class="invoice__qty">${qty}</td>
                <td class="invoice__amount">${formatPrice(price)}</td>
                <td class="invoice__amount">${formatPrice(price * qty)}</td>
              </tr>`;
        })
        .join("");

      return `
        <article class="invoice">
          <header class="invoice__head">
            <div class="invoice__brand">
              <p class="invoice__logo">NEXUS <span>TECH</span></p>
              <address class="invoice__company">
                ${COMPANY.address}<br />
                Tél : ${COMPANY.phone}<br />
                Email : ${COMPANY.email}<br />
                ${COMPANY.fiscal}
              </address>
            </div>

            <div class="invoice__ident">
              <h2 class="invoice__title">FACTURE</h2>
              <p class="invoice__number">${escapeHtml(
                order.invoiceNumber || "—"
              )}</p>
              <p class="invoice__ref">Commande #${escapeHtml(order.id)}</p>
              <p class="invoice__date">${escapeHtml(
                formatDateTime(order.date)
              )}</p>
              <p class="invoice__paid">Statut : PAYÉE</p>
            </div>
          </header>

          <section class="invoice__party">
            <h3 class="invoice__party-title">Facturé à</h3>
            <p class="invoice__party-name">${escapeHtml(
              customer.name || "—"
            )}</p>
            <p>${escapeHtml(customer.email || "—")}</p>
            <p>+216 ${escapeHtml(formatPhone(customer.phone || ""))}</p>
            <p class="invoice__party-address">${escapeHtml(
              customer.address || "—"
            )}</p>
          </section>

          <table class="invoice__table">
            <caption class="sr-only">Détail des articles facturés</caption>
            <thead>
              <tr>
                <th scope="col">Désignation</th>
                <th scope="col" class="invoice__qty">Qté</th>
                <th scope="col" class="invoice__amount">Prix unitaire</th>
                <th scope="col" class="invoice__amount">Total</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>

          <div class="invoice__totals">
            <dl>
              <div class="invoice__total-row">
                <dt>Sous-total</dt>
                <dd>${formatPrice(subtotal)}</dd>
              </div>
              <div class="invoice__total-row">
                <dt>Livraison</dt>
                <dd>${formatPrice(shipping)}</dd>
              </div>
              <div class="invoice__total-row invoice__total-row--grand">
                <dt>TOTAL À PAYER</dt>
                <dd>${formatPrice(total)}</dd>
              </div>
            </dl>
            <p class="invoice__ttc">Prix TTC — TVA incluse</p>
          </div>

          <footer class="invoice__foot">
            <p class="invoice__thanks">Merci de votre confiance !</p>
            <p>Paiement : Carte bancaire (simulé)</p>
            <p class="invoice__status">Statut : PAYÉE</p>
          </footer>
        </article>`;
    };

    /* ---------- Print & download ---------- */

    const printInvoice = () => {
      if (!activeOrder) return;
      // @media print in style.css renders only the invoice, black on white
      window.print();
    };

    const buildStandalone = (order) => `<!DOCTYPE html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(order.invoiceNumber)} — NEXUS TECH</title>
    <style>${STANDALONE_CSS}</style>
  </head>
  <body>
${invoiceMarkup(order)}
  </body>
</html>`;

    const downloadInvoice = () => {
      if (!activeOrder) return;

      const blob = new Blob([buildStandalone(activeOrder)], {
        type: "text/html;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = `${activeOrder.invoiceNumber}.html`;
      link.rel = "noopener";

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    };

    /* ---------- Open / close ---------- */

    const open = (order, options = {}) => {
      if (!els.overlay || !els.sheet || !order) return;

      activeOrder = order;
      returnTo = options.from === "history" ? "history" : null;
      isOpen = true;
      lastFocused =
        document.activeElement && document.activeElement !== document.body
          ? document.activeElement
          : null;

      els.sheet.innerHTML = invoiceMarkup(order);
      document.body.classList.add("is-invoice-open");
      els.overlay.setAttribute("aria-hidden", "false");
      document.addEventListener("keydown", handleKeydown);

      if (els.scroll) els.scroll.scrollTop = 0;

      window.setTimeout(() => {
        if (isOpen && els.close) els.close.focus({ preventScroll: true });
      }, 160);
    };

    const close = () => {
      if (!isOpen || !els.overlay) return;

      const backToHistory = returnTo === "history";

      isOpen = false;
      returnTo = null;
      document.body.classList.remove("is-invoice-open");
      document.removeEventListener("keydown", handleKeydown);

      // "Fermer" returns to wherever the invoice was opened from
      if (backToHistory) {
        // Move focus out before hiding the dialog from assistive tech
        if (els.overlay.contains(document.activeElement)) {
          document.activeElement.blur();
        }
        els.overlay.setAttribute("aria-hidden", "true");
        History.open();
        return;
      }

      if (
        lastFocused &&
        document.contains(lastFocused) &&
        typeof lastFocused.focus === "function"
      ) {
        lastFocused.focus({ preventScroll: true });
      } else {
        const historyButton = $(CONFIG.selectors.historyButton);
        if (historyButton) historyButton.focus({ preventScroll: true });
      }

      els.overlay.setAttribute("aria-hidden", "true");
    };

    /* ---------- Keyboard: Escape + focus trap ---------- */

    const handleKeydown = (event) => {
      if (!isOpen) return;

      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }

      if (event.key !== "Tab" || !els.shell) return;

      const focusable = $$(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        els.shell
      ).filter((element) => element.offsetParent !== null);

      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    const init = () => {
      els = {
        overlay: $(CONFIG.selectors.invoiceOverlay),
        shell: $(CONFIG.selectors.invoiceShell),
        sheet: $(CONFIG.selectors.invoiceSheet),
        scroll: $("#invoiceScroll"),
        print: $(CONFIG.selectors.invoicePrint),
        download: $(CONFIG.selectors.invoiceDownload),
        close: $(CONFIG.selectors.invoiceClose),
      };

      if (!els.overlay || !els.sheet) return;

      if (els.print) els.print.addEventListener("click", printInvoice);
      if (els.download) els.download.addEventListener("click", downloadInvoice);
      if (els.close) els.close.addEventListener("click", close);

      els.overlay.addEventListener("click", (event) => {
        if (event.target === els.overlay) close();
      });
    };

    return { init, open, close, print: printInvoice, download: downloadInvoice };
  })();

  /* ==========================================================
     HISTORY — "Mes commandes" drawer (Phase 4)
     ========================================================== */
  const History = (() => {
    let els = {};
    let isOpen = false;
    let lastFocused = null;
    let confirmOpen = false;

    const EMPTY_MARKUP = `
      <li class="history-empty">
        <i class="fa-solid fa-receipt" aria-hidden="true"></i>
        <h3>Aucune commande pour le moment</h3>
        <p>Vos factures apparaîtront ici après votre premier achat.</p>
        <button class="btn btn--ghost" type="button" data-history-action="browse">
          Découvrir nos produits
        </button>
      </li>`;

    const itemCount = (order) =>
      (Array.isArray(order.items) ? order.items : []).reduce(
        (total, item) => total + (Number(item.qty) || 0),
        0
      );

    const thumbnails = (order) => {
      const items = Array.isArray(order.items) ? order.items : [];
      const shown = items.slice(0, 4);
      const rest = items.length - shown.length;

      return `
        <ul class="history-card__thumbs" aria-hidden="true">
          ${shown
            .map(
              (item) => `
            <li>
              <img src="${item.image}" alt="" loading="lazy" decoding="async" />
            </li>`
            )
            .join("")}
          ${rest > 0 ? `<li class="history-card__more">+${rest}</li>` : ""}
        </ul>`;
    };

    const renderCard = (order) => {
      const count = itemCount(order);

      return `
        <li class="history-card">
          <div class="history-card__top">
            <span class="history-card__invoice">${escapeHtml(
              order.invoiceNumber
            )}</span>
            <span class="history-card__paid">Payée</span>
          </div>
          <p class="history-card__meta">
            Commande #${escapeHtml(order.id)} · ${count} article${
        count > 1 ? "s" : ""
      }
          </p>
          <p class="history-card__date">${escapeHtml(
            formatOrderDate(order.date)
          )}</p>
          ${thumbnails(order)}
          <div class="history-card__foot">
            <strong class="history-card__total">${formatPrice(
              order.total
            )}</strong>
            <button
              class="btn btn--ghost history-card__btn"
              type="button"
              data-invoice-id="${escapeHtml(order.id)}"
            >
              <i class="fa-solid fa-file-invoice" aria-hidden="true"></i>
              Voir la facture
            </button>
          </div>
        </li>`;
    };

    const renderFooter = () => {
      const hasOrders = Orders.getCount() > 0;

      if (els.confirm) els.confirm.hidden = !confirmOpen;
      if (els.clear) els.clear.hidden = !hasOrders || confirmOpen;
    };

    const render = () => {
      if (!els.list) return;

      const orders = Orders.getAll();

      els.list.innerHTML = orders.length
        ? orders.map(renderCard).join("")
        : EMPTY_MARKUP;

      confirmOpen = false;
      renderFooter();
    };

    /* ---------- Open / close ---------- */

    const open = () => {
      if (!els.drawer || isOpen) return;

      Cart.close(); // one drawer at a time
      isOpen = true;
      lastFocused =
        document.activeElement && document.activeElement !== document.body
          ? document.activeElement
          : els.button;
      render();

      document.body.classList.add("is-history-open");
      els.drawer.setAttribute("aria-hidden", "false");
      if (els.overlay) els.overlay.setAttribute("aria-hidden", "false");
      if (els.button) els.button.setAttribute("aria-expanded", "true");
      document.addEventListener("keydown", handleKeydown);

      window.setTimeout(() => {
        if (isOpen && els.close) els.close.focus({ preventScroll: true });
      }, 140);
    };

    const close = () => {
      if (!isOpen || !els.drawer) return;

      isOpen = false;
      document.body.classList.remove("is-history-open");
      document.removeEventListener("keydown", handleKeydown);

      // Restore focus BEFORE hiding the drawer, so aria-hidden never traps focus.
      // Only visible, focusable triggers are restored (never a body or a hidden
      // element inside another closed dialog).
      const canRestore =
        lastFocused &&
        document.contains(lastFocused) &&
        lastFocused !== document.body &&
        lastFocused.offsetParent !== null &&
        typeof lastFocused.focus === "function";

      if (canRestore) {
        lastFocused.focus({ preventScroll: true });
      } else if (els.button) {
        els.button.focus({ preventScroll: true });
      }

      els.drawer.setAttribute("aria-hidden", "true");
      if (els.overlay) els.overlay.setAttribute("aria-hidden", "true");
      if (els.button) els.button.setAttribute("aria-expanded", "false");
    };

    /* ---------- Actions ---------- */

    const handleClick = (event) => {
      const invoiceButton = event.target.closest("[data-invoice-id]");

      if (invoiceButton) {
        const order = Orders.get(invoiceButton.dataset.invoiceId);
        if (order) {
          close();
          Invoice.open(order, { from: "history" });
        }
        return;
      }

      const control = event.target.closest("[data-history-action]");
      if (!control) return;

      const action = control.dataset.historyAction;

      if (action === "browse") {
        close();
        const products = $("#products");
        if (products) {
          products.scrollIntoView({
            behavior: prefersReducedMotion.matches ? "auto" : "smooth",
            block: "start",
          });
        }
      } else if (action === "clear") {
        confirmOpen = true;
        renderFooter();
        const confirmButton = els.confirm
          ? $('[data-history-action="confirm"]', els.confirm)
          : null;
        if (confirmButton) confirmButton.focus({ preventScroll: true });
      } else if (action === "cancel") {
        confirmOpen = false;
        renderFooter();
        if (els.clear) els.clear.focus({ preventScroll: true });
      } else if (action === "confirm") {
        // Custom in-drawer confirmation only — never window.confirm()
        confirmOpen = false;
        Orders.clear();
        render();
      }
    };

    /* ---------- Keyboard ---------- */

    const handleKeydown = (event) => {
      if (!isOpen) return;
      if (document.body.classList.contains("is-invoice-open")) return;

      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }

      if (event.key !== "Tab") return;

      const focusable = $$(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        els.drawer
      ).filter((element) => element.offsetParent !== null);

      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    const init = () => {
      els = {
        button: $(CONFIG.selectors.historyButton),
        badge: $(CONFIG.selectors.historyBadge),
        drawer: $(CONFIG.selectors.historyDrawer),
        overlay: $(CONFIG.selectors.historyOverlay),
        list: $(CONFIG.selectors.historyList),
        close: $(CONFIG.selectors.historyClose),
        confirm: $(CONFIG.selectors.historyConfirm),
        clear: $("[data-history-action='clear']"),
      };

      if (!els.button || !els.drawer || !els.list) return;

      els.button.setAttribute("aria-expanded", "false");
      els.button.addEventListener("click", open);
      if (els.close) els.close.addEventListener("click", close);
      if (els.overlay) els.overlay.addEventListener("click", close);

      els.drawer.addEventListener("click", handleClick);
      els.drawer.addEventListener("error", handleImageError, true);

      document.addEventListener("orders:updated", () => {
        if (isOpen) render();
      });

      // Mutual exclusion with the cart drawer and the checkout dialog
      document.addEventListener("cart:opened", close);
      document.addEventListener("checkout:requested", close);
    };

    return { init, open, close, render };
  })();

  /* ==========================================================
     Bootstrap
     ========================================================== */
  const init = () => {
    Header.init();
    Navigation.init();
    SmoothScroll.init();
    Cart.init();
    Orders.init();
    Checkout.init();
    Invoice.init();
    History.init();
    Catalog.init();
    Search.init();
  };

  return {
    init,
    cart: Cart,
    checkout: Checkout,
    orders: Orders,
    history: History,
    invoice: Invoice,
    products: PRODUCTS,
  };
})();

/* Expose for Phase 3 checkout wiring and console debugging */
window.NexusTech = NexusTech;

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", NexusTech.init, { once: true });
} else {
  NexusTech.init();
}
