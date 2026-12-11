(() => {
  "use strict";

  const PRODUCTS = window.NEXUS_PRODUCTS || [];
  const CATEGORIES = window.NEXUS_CATEGORIES || [];
  const COUPONS = window.NEXUS_COUPONS || {};
  const PIX_CONFIG = window.NEXUS_PIX_CONFIG || {};
  const PIX_HELPER = window.NEXUS_PIX || null;

  const STORAGE_CART_KEY = "nexus_digital_cart_v1";
  const STORAGE_COUPON_KEY = "nexus_digital_coupon_v1";

  const currencyFormatter = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
  });

  const state = {
    search: "",
    category: "all",
    priceRange: "all",
    discountOnly: false,
    sortBy: "featured",
    cart: loadFromStorage(STORAGE_CART_KEY, []),
    coupon: loadFromStorage(STORAGE_COUPON_KEY, null),
    pendingOrder: null
  };

  // DOM refs
  const els = {
    headerSearchInput: document.getElementById("headerSearchInput"),
    catalogSearchInput: document.getElementById("catalogSearchInput"),
    clearSearchBtn: document.getElementById("clearSearchBtn"),
    priceFilter: document.getElementById("priceFilter"),
    sortSelect: document.getElementById("sortSelect"),
    discountOnlyToggle: document.getElementById("discountOnlyToggle"),
    categoryPills: document.getElementById("categoryPills"),
    activeFiltersBar: document.getElementById("activeFiltersBar"),
    activeFiltersList: document.getElementById("activeFiltersList"),
    resetAllFiltersBtn: document.getElementById("resetAllFiltersBtn"),
    emptyResetBtn: document.getElementById("emptyResetBtn"),
    resultsCounter: document.getElementById("resultsCounter"),
    productsGrid: document.getElementById("productsGrid"),
    emptyState: document.getElementById("emptyState"),
    copyCouponHeroBtn: document.getElementById("copyCouponHeroBtn"),

    // Cart Drawer
    openCartBtn: document.getElementById("openCartBtn"),
    closeCartBtn: document.getElementById("closeCartBtn"),
    cartDrawer: document.getElementById("cartDrawer"),
    cartCountBadge: document.getElementById("cartCountBadge"),
    cartDrawerSubtitle: document.getElementById("cartDrawerSubtitle"),
    cartItemsContainer: document.getElementById("cartItemsContainer"),
    cartFooter: document.getElementById("cartFooter"),
    couponForm: document.getElementById("couponForm"),
    couponInput: document.getElementById("couponInput"),
    couponFeedback: document.getElementById("couponFeedback"),
    cartSubtotal: document.getElementById("cartSubtotal"),
    cartDiscountRow: document.getElementById("cartDiscountRow"),
    appliedCouponCode: document.getElementById("appliedCouponCode"),
    cartDiscountValue: document.getElementById("cartDiscountValue"),
    cartTotal: document.getElementById("cartTotal"),
    checkoutBtn: document.getElementById("checkoutBtn"),
    clearCartBtn: document.getElementById("clearCartBtn"),

    // Modals & Overlay
    backdrop: document.getElementById("backdrop"),
    productModal: document.getElementById("productModal"),
    productModalContent: document.getElementById("productModalContent"),
    closeProductModalBtn: document.getElementById("closeProductModalBtn"),

    checkoutModal: document.getElementById("checkoutModal"),
    closeCheckoutModalBtn: document.getElementById("closeCheckoutModalBtn"),
    checkoutFormView: document.getElementById("checkoutFormView"),
    checkoutPixView: document.getElementById("checkoutPixView"),
    checkoutSuccessView: document.getElementById("checkoutSuccessView"),
    checkoutForm: document.getElementById("checkoutForm"),
    checkoutItemsCount: document.getElementById("checkoutItemsCount"),
    checkoutFinalTotal: document.getElementById("checkoutFinalTotal"),
    pixOrderCode: document.getElementById("pixOrderCode"),
    pixOrderAmount: document.getElementById("pixOrderAmount"),
    pixQrContainer: document.getElementById("pixQrContainer"),
    pixReceiverText: document.getElementById("pixReceiverText"),
    pixKeyText: document.getElementById("pixKeyText"),
    copyPixKeyBtn: document.getElementById("copyPixKeyBtn"),
    pixCopyPasteInput: document.getElementById("pixCopyPasteInput"),
    copyPixCodeBtn: document.getElementById("copyPixCodeBtn"),
    pixWhatsappLink: document.getElementById("pixWhatsappLink"),
    confirmPixSentBtn: document.getElementById("confirmPixSentBtn"),
    backToCheckoutFormBtn: document.getElementById("backToCheckoutFormBtn"),
    checkoutSuccessText: document.getElementById("checkoutSuccessText"),
    purchasedDownloadsList: document.getElementById("purchasedDownloadsList"),
    finishOrderBtn: document.getElementById("finishOrderBtn"),

    toastContainer: document.getElementById("toastContainer")
  };

  function loadFromStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveToStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignora erro caso storage esteja bloqueado
    }
  }

  function escapeHtml(text) {
    const str = String(text ?? "");
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeText(text) {
    return String(text || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function formatBRL(value) {
    if (value === 0) return "Gratuito";
    return currencyFormatter.format(value);
  }

  function formatCurrencyStrict(value) {
    return currencyFormatter.format(value);
  }

  function getDiscountPercent(product) {
    if (!product.oldPrice || product.oldPrice <= product.price) return 0;
    return Math.round(((product.oldPrice - product.price) / product.oldPrice) * 100);
  }

  function createCoverSvg(product) {
    const a = escapeHtml(product.accent || "#00e5ff");
    const b = escapeHtml(product.secondary || "#6366f1");
    const uid = escapeHtml(product.id);
    const label = escapeHtml(product.format);

    let patternArt = "";
    switch (product.pattern) {
      case "code":
        patternArt = `
          <rect x="28" y="34" width="120" height="10" rx="5" fill="${a}" opacity="0.6"/>
          <rect x="28" y="54" width="190" height="8" rx="4" fill="#e2e8f0" opacity="0.22"/>
          <rect x="44" y="72" width="150" height="8" rx="4" fill="${b}" opacity="0.45"/>
          <rect x="44" y="90" width="110" height="8" rx="4" fill="#e2e8f0" opacity="0.18"/>
          <rect x="28" y="108" width="85" height="8" rx="4" fill="${a}" opacity="0.35"/>
          <circle cx="266" cy="116" r="38" fill="none" stroke="${a}" stroke-width="1.5" opacity="0.35"/>
          <path d="M254 116 L262 124 L278 108" fill="none" stroke="${b}" stroke-width="2.5" stroke-linecap="round"/>
        `;
        break;
      case "nodes":
        patternArt = `
          <line x1="65" y1="60" x2="155" y2="95" stroke="${a}" stroke-width="1.6" opacity="0.45"/>
          <line x1="155" y1="95" x2="255" y2="55" stroke="${b}" stroke-width="1.6" opacity="0.5"/>
          <line x1="155" y1="95" x2="235" y2="132" stroke="${a}" stroke-width="1.6" opacity="0.4"/>
          <circle cx="65" cy="60" r="14" fill="#0e131f" stroke="${a}" stroke-width="2"/>
          <circle cx="155" cy="95" r="20" fill="#0e131f" stroke="${b}" stroke-width="2.4"/>
          <circle cx="255" cy="55" r="12" fill="#0e131f" stroke="${a}" stroke-width="2"/>
          <circle cx="235" cy="132" r="15" fill="#0e131f" stroke="${b}" stroke-width="2"/>
        `;
        break;
      case "audio":
        patternArt = `
          <rect x="44" y="74" width="10" height="44" rx="5" fill="${a}" opacity="0.55"/>
          <rect x="64" y="54" width="10" height="84" rx="5" fill="${b}" opacity="0.75"/>
          <rect x="84" y="66" width="10" height="60" rx="5" fill="${a}" opacity="0.8"/>
          <rect x="104" y="42" width="10" height="108" rx="5" fill="${b}" opacity="0.9"/>
          <rect x="124" y="60" width="10" height="72" rx="5" fill="${a}" opacity="0.7"/>
          <rect x="144" y="48" width="10" height="96" rx="5" fill="${b}" opacity="0.85"/>
          <rect x="164" y="72" width="10" height="48" rx="5" fill="${a}" opacity="0.6"/>
          <rect x="184" y="58" width="10" height="76" rx="5" fill="${b}" opacity="0.75"/>
          <rect x="204" y="70" width="10" height="52" rx="5" fill="${a}" opacity="0.55"/>
          <rect x="224" y="62" width="10" height="68" rx="5" fill="${b}" opacity="0.65"/>
          <rect x="244" y="78" width="10" height="36" rx="5" fill="${a}" opacity="0.45"/>
        `;
        break;
      case "waves":
        patternArt = `
          <path d="M0 120 Q80 65 160 110 T320 95 L320 200 L0 200 Z" fill="${a}" opacity="0.14"/>
          <path d="M0 135 Q95 85 190 125 T320 115" fill="none" stroke="${a}" stroke-width="2" opacity="0.65"/>
          <path d="M0 150 Q110 100 210 140 T320 130" fill="none" stroke="${b}" stroke-width="2" opacity="0.55"/>
          <circle cx="245" cy="58" r="22" fill="${b}" opacity="0.22"/>
        `;
        break;
      default:
        patternArt = `
          <rect x="30" y="42" width="105" height="95" rx="10" fill="#0d1424" stroke="${a}" stroke-opacity="0.45"/>
          <rect x="44" y="58" width="77" height="10" rx="4" fill="${a}" opacity="0.65"/>
          <rect x="44" y="78" width="52" height="8" rx="4" fill="#94a3b8" opacity="0.3"/>
          <rect x="44" y="96" width="66" height="24" rx="6" fill="${b}" opacity="0.28"/>
          <rect x="150" y="42" width="140" height="44" rx="10" fill="#0d1424" stroke="${b}" stroke-opacity="0.45"/>
          <rect x="150" y="96" width="140" height="41" rx="10" fill="#0d1424" stroke="${a}" stroke-opacity="0.3"/>
        `;
    }

    return `
      <svg viewBox="0 0 320 190" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeHtml(product.title)}">
        <defs>
          <linearGradient id="bg-${uid}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#070709"/>
            <stop offset="100%" stop-color="#13141b"/>
          </linearGradient>
          <radialGradient id="glow-${uid}" cx="75%" cy="20%" r="65%">
            <stop offset="0%" stop-color="${a}" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="${b}" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="320" height="190" fill="url(#bg-${uid})"/>
        <rect width="320" height="190" fill="url(#glow-${uid})"/>
        <g opacity="0.16" stroke="#94a3b8" stroke-width="0.6">
          <line x1="0" y1="48" x2="320" y2="48"/>
          <line x1="0" y1="96" x2="320" y2="96"/>
          <line x1="0" y1="144" x2="320" y2="144"/>
          <line x1="80" y1="0" x2="80" y2="190"/>
          <line x1="160" y1="0" x2="160" y2="190"/>
          <line x1="240" y1="0" x2="240" y2="190"/>
        </g>
        ${patternArt}
        <g fill="#fef3c7" opacity="0.45">
          <circle cx="38" cy="24" r="1.4"/>
          <circle cx="282" cy="34" r="1.8"/>
          <circle cx="298" cy="148" r="1.2"/>
          <circle cx="195" cy="22" r="1.1"/>
        </g>
        <text x="16" y="174" fill="#a1a1aa" font-family="monospace" font-size="10.5" opacity="0.88">${label}</text>
      </svg>
    `;
  }

  // Filtragem e ordenação
  function getFilteredProducts() {
    const query = normalizeText(state.search.trim());

    const filtered = PRODUCTS.filter((product) => {
      if (state.category !== "all" && product.category !== state.category) {
        return false;
      }

      if (state.discountOnly && getDiscountPercent(product) === 0) {
        return false;
      }

      if (state.priceRange === "free" && product.price !== 0) return false;
      if (state.priceRange === "under-50" && (product.price <= 0 || product.price > 50)) return false;
      if (state.priceRange === "50-150" && (product.price < 50 || product.price > 150)) return false;
      if (state.priceRange === "over-150" && product.price <= 150) return false;

      if (query) {
        const haystack = normalizeText(
          `${product.title} ${product.description} ${product.categoryLabel} ${product.format} ${product.tags.join(" ")}`
        );
        if (!haystack.includes(query)) return false;
      }

      return true;
    });

    const sorted = [...filtered];
    switch (state.sortBy) {
      case "price-asc":
        sorted.sort((a, b) => a.price - b.price);
        break;
      case "price-desc":
        sorted.sort((a, b) => b.price - a.price);
        break;
      case "rating":
        sorted.sort((a, b) => b.rating - a.rating || b.sales - a.sales);
        break;
      case "sales":
        sorted.sort((a, b) => b.sales - a.sales);
        break;
      default:
        sorted.sort((a, b) => Number(b.featured) - Number(a.featured) || b.sales - a.sales);
    }

    return sorted;
  }

  function renderCategoryPills() {
    els.categoryPills.innerHTML = CATEGORIES.map((cat) => {
      const count =
        cat.id === "all"
          ? PRODUCTS.length
          : PRODUCTS.filter((p) => p.category === cat.id).length;
      const isActive = state.category === cat.id;

      return `
        <button
          type="button"
          class="category-pill ${isActive ? "active" : ""}"
          data-category="${escapeHtml(cat.id)}"
          role="tab"
          aria-selected="${isActive ? "true" : "false"}"
        >
          <span>${escapeHtml(cat.label)}</span>
          <span class="pill-count">${count}</span>
        </button>
      `;
    }).join("");
  }

  function renderActiveFilters() {
    const chips = [];

    if (state.search.trim()) {
      chips.push({ key: "search", label: `Busca: "${state.search.trim()}"` });
    }

    if (state.category !== "all") {
      const cat = CATEGORIES.find((c) => c.id === state.category);
      chips.push({ key: "category", label: `Categoria: ${cat ? cat.label : state.category}` });
    }

    if (state.priceRange !== "all") {
      const priceLabels = {
        free: "Gratuitos",
        "under-50": "Até R$ 50",
        "50-150": "R$ 50 a R$ 150",
        "over-150": "Acima de R$ 150"
      };
      chips.push({ key: "priceRange", label: `Preço: ${priceLabels[state.priceRange]}` });
    }

    if (state.discountOnly) {
      chips.push({ key: "discountOnly", label: "Somente ofertas" });
    }

    if (chips.length === 0) {
      els.activeFiltersBar.classList.add("hidden");
      els.activeFiltersList.innerHTML = "";
      return;
    }

    els.activeFiltersBar.classList.remove("hidden");
    els.activeFiltersList.innerHTML = chips
      .map(
        (chip) => `
          <span class="filter-tag">
            ${escapeHtml(chip.label)}
            <button type="button" data-clear-filter="${escapeHtml(chip.key)}" aria-label="Remover filtro ${escapeHtml(chip.label)}">×</button>
          </span>
        `
      )
      .join("");
  }

  function isInCart(productId) {
    return state.cart.some((item) => item.id === productId);
  }

  function renderProducts() {
    const filtered = getFilteredProducts();
    els.resultsCounter.textContent =
      filtered.length === 1
        ? "1 produto encontrado"
        : `${filtered.length} de ${PRODUCTS.length} produtos`;

    renderCategoryPills();
    renderActiveFilters();

    if (filtered.length === 0) {
      els.productsGrid.innerHTML = "";
      els.emptyState.classList.remove("hidden");
      return;
    }

    els.emptyState.classList.add("hidden");

    els.productsGrid.innerHTML = filtered
      .map((product) => {
        const discount = getDiscountPercent(product);
        const inCart = isInCart(product.id);

        let rightBadge = "";
        if (product.price === 0) {
          rightBadge = `<span class="badge badge-free">GRÁTIS</span>`;
        } else if (discount > 0) {
          rightBadge = `<span class="badge badge-discount">-${discount}%</span>`;
        }

        const oldPriceHtml =
          product.oldPrice && product.oldPrice > product.price
            ? `<span class="price-old">${formatCurrencyStrict(product.oldPrice)}</span>`
            : "";

        const tagsHtml = product.tags
          .slice(0, 3)
          .map((tag) => `<span class="product-tag">${escapeHtml(tag)}</span>`)
          .join("");

        return `
          <article class="product-card" data-product-id="${escapeHtml(product.id)}">
            <div class="product-cover">
              ${createCoverSvg(product)}
              <div class="cover-badges">
                <span class="badge badge-category">${escapeHtml(product.categoryLabel)}</span>
                ${rightBadge}
              </div>
            </div>

            <div class="product-body">
              <div class="product-meta-top">
                <span class="product-format">${escapeHtml(product.fileSize)}</span>
                <span class="product-rating" title="Avaliação dos compradores">
                  ★ ${product.rating.toFixed(1)} <span>(${product.sales})</span>
                </span>
              </div>

              <h3 class="product-title">
                <button type="button" data-action="details" data-id="${escapeHtml(product.id)}">
                  ${escapeHtml(product.title)}
                </button>
              </h3>

              <p class="product-desc">${escapeHtml(product.description)}</p>

              <div class="product-tags">${tagsHtml}</div>

              <div class="product-footer">
                <div class="price-block">
                  ${oldPriceHtml}
                  <span class="price-current ${product.price === 0 ? "price-current--free" : ""}">
                    ${formatBRL(product.price)}
                  </span>
                </div>

                <div class="card-actions">
                  <button
                    type="button"
                    class="btn btn-ghost btn-sm"
                    data-action="details"
                    data-id="${escapeHtml(product.id)}"
                    aria-label="Ver detalhes de ${escapeHtml(product.title)}"
                  >
                    Detalhes
                  </button>
                  <button
                    type="button"
                    class="btn btn-primary btn-add-cart ${inCart ? "in-cart" : ""}"
                    data-action="add-cart"
                    data-id="${escapeHtml(product.id)}"
                  >
                    ${inCart ? "No carrinho ✓" : "+ Carrinho"}
                  </button>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  // Carrinho
  function getCartDetails() {
    const detailedItems = state.cart
      .map((entry) => {
        const product = PRODUCTS.find((p) => p.id === entry.id);
        if (!product) return null;
        return {
          ...product,
          quantity: entry.quantity,
          lineTotal: product.price * entry.quantity
        };
      })
      .filter(Boolean);

    const totalQuantity = detailedItems.reduce((sum, item) => sum + item.quantity, 0);
    const subtotal = detailedItems.reduce((sum, item) => sum + item.lineTotal, 0);

    let discountAmount = 0;
    if (state.coupon && COUPONS[state.coupon]) {
      discountAmount = subtotal * COUPONS[state.coupon].rate;
    }

    const total = Math.max(0, subtotal - discountAmount);

    return {
      items: detailedItems,
      totalQuantity,
      subtotal,
      discountAmount,
      total
    };
  }

  function renderCart() {
    const { items, totalQuantity, subtotal, discountAmount, total } = getCartDetails();

    els.cartCountBadge.textContent = String(totalQuantity);
    els.cartDrawerSubtitle.textContent =
      totalQuantity === 1 ? "1 item selecionado" : `${totalQuantity} itens selecionados`;

    if (items.length === 0) {
      els.cartItemsContainer.innerHTML = `
        <div class="cart-empty">
          <div class="cart-empty-icon" aria-hidden="true">🛒</div>
          <h3>Seu carrinho está vazio</h3>
          <p>Explore o catálogo e adicione templates, cursos ou plugins para começar.</p>
        </div>
      `;
      els.cartFooter.classList.add("hidden");
      return;
    }

    els.cartFooter.classList.remove("hidden");

    els.cartItemsContainer.innerHTML = items
      .map(
        (item) => `
        <div class="cart-item" data-cart-id="${escapeHtml(item.id)}">
          <div class="cart-item-thumb">${createCoverSvg(item)}</div>
          <div class="cart-item-info">
            <div class="cart-item-top">
              <h4 class="cart-item-title">${escapeHtml(item.title)}</h4>
              <button
                type="button"
                class="cart-remove-btn"
                data-cart-action="remove"
                data-id="${escapeHtml(item.id)}"
                aria-label="Remover ${escapeHtml(item.title)}"
              >
                Remover
              </button>
            </div>
            <span class="cart-item-format">${escapeHtml(item.format)} • ${escapeHtml(item.fileSize)}</span>
            <div class="cart-item-bottom">
              <div class="qty-control">
                <button type="button" class="qty-btn" data-cart-action="dec" data-id="${escapeHtml(item.id)}" aria-label="Diminuir quantidade">−</button>
                <span class="qty-value">${item.quantity}</span>
                <button type="button" class="qty-btn" data-cart-action="inc" data-id="${escapeHtml(item.id)}" aria-label="Aumentar quantidade">+</button>
              </div>
              <span class="cart-item-price">${formatBRL(item.lineTotal)}</span>
            </div>
          </div>
        </div>
      `
      )
      .join("");

    els.cartSubtotal.textContent = formatCurrencyStrict(subtotal);

    if (discountAmount > 0 && state.coupon) {
      els.cartDiscountRow.classList.remove("hidden");
      els.appliedCouponCode.textContent = state.coupon;
      els.cartDiscountValue.textContent = `- ${formatCurrencyStrict(discountAmount)}`;
    } else {
      els.cartDiscountRow.classList.add("hidden");
    }

    els.cartTotal.textContent = formatCurrencyStrict(total);
  }

  function persistCart() {
    saveToStorage(STORAGE_CART_KEY, state.cart);
    saveToStorage(STORAGE_COUPON_KEY, state.coupon);
  }

  function bumpBadge() {
    els.cartCountBadge.classList.remove("bump");
    void els.cartCountBadge.offsetWidth;
    els.cartCountBadge.classList.add("bump");
  }

  function addToCart(productId) {
    const product = PRODUCTS.find((p) => p.id === productId);
    if (!product) return;

    const existing = state.cart.find((item) => item.id === productId);
    if (existing) {
      existing.quantity += 1;
    } else {
      state.cart.push({ id: productId, quantity: 1 });
    }

    persistCart();
    renderCart();
    renderProducts();
    bumpBadge();
    showToast(`"${product.title}" adicionado ao carrinho.`);
  }

  function updateCartQuantity(productId, delta) {
    const index = state.cart.findIndex((item) => item.id === productId);
    if (index === -1) return;

    state.cart[index].quantity += delta;
    if (state.cart[index].quantity <= 0) {
      state.cart.splice(index, 1);
    }

    persistCart();
    renderCart();
    renderProducts();
  }

  function removeFromCart(productId) {
    state.cart = state.cart.filter((item) => item.id !== productId);
    persistCart();
    renderCart();
    renderProducts();
  }

  function clearCart() {
    state.cart = [];
    state.coupon = null;
    els.couponInput.value = "";
    els.couponFeedback.classList.add("hidden");
    persistCart();
    renderCart();
    renderProducts();
    showToast("Carrinho esvaziado.");
  }

  // Drawer & Modais
  function syncBackdrop() {
    const anyOpen =
      els.cartDrawer.classList.contains("open") ||
      !els.productModal.classList.contains("hidden") ||
      !els.checkoutModal.classList.contains("hidden");

    els.backdrop.classList.toggle("hidden", !anyOpen);
    document.body.classList.toggle("no-scroll", anyOpen);
  }

  function openCartDrawer() {
    closeProductModal();
    closeCheckoutModal();
    els.cartDrawer.classList.add("open");
    els.cartDrawer.setAttribute("aria-hidden", "false");
    els.openCartBtn.setAttribute("aria-expanded", "true");
    syncBackdrop();
  }

  function closeCartDrawer() {
    els.cartDrawer.classList.remove("open");
    els.cartDrawer.setAttribute("aria-hidden", "true");
    els.openCartBtn.setAttribute("aria-expanded", "false");
    syncBackdrop();
  }

  function openProductModal(productId) {
    const product = PRODUCTS.find((p) => p.id === productId);
    if (!product) return;

    const discount = getDiscountPercent(product);
    const inCart = isInCart(product.id);
    const includesList = product.includes
      .map((line) => `<li>${escapeHtml(line)}</li>`)
      .join("");

    els.productModalContent.innerHTML = `
      <div class="modal-product-grid">
        <div>
          <div class="modal-cover">${createCoverSvg(product)}</div>
          <div class="product-tags" style="margin-top: 0.85rem;">
            ${product.tags.map((t) => `<span class="product-tag">${escapeHtml(t)}</span>`).join("")}
          </div>
        </div>

        <div>
          <span class="modal-eyebrow">${escapeHtml(product.categoryLabel)} • ${escapeHtml(product.fileSize)}</span>
          <h2 id="modalProductTitle" class="modal-title">${escapeHtml(product.title)}</h2>
          <p class="modal-desc">${escapeHtml(product.description)}</p>

          <div class="modal-includes">
            <h4>O que está incluído</h4>
            <ul>${includesList}</ul>
          </div>

          <div class="modal-buy-row">
            <div class="price-block">
              ${
                product.oldPrice
                  ? `<span class="price-old">${formatCurrencyStrict(product.oldPrice)} (${discount}% OFF)</span>`
                  : ""
              }
              <span class="price-current ${product.price === 0 ? "price-current--free" : ""}">
                ${formatBRL(product.price)}
              </span>
            </div>

            <div style="display:flex; gap:0.5rem;">
              <button type="button" class="btn btn-primary" id="modalAddBtn" data-id="${escapeHtml(product.id)}">
                ${inCart ? "Adicionar mais 1" : "Adicionar ao carrinho"}
              </button>
              ${
                inCart
                  ? `<button type="button" class="btn btn-secondary" id="modalGoCartBtn">Ver carrinho</button>`
                  : ""
              }
            </div>
          </div>
        </div>
      </div>
    `;

    els.productModal.classList.remove("hidden");
    els.productModal.setAttribute("aria-hidden", "false");
    syncBackdrop();
  }

  function closeProductModal() {
    els.productModal.classList.add("hidden");
    els.productModal.setAttribute("aria-hidden", "true");
    syncBackdrop();
  }

  function openCheckoutModal() {
    const { totalQuantity, total } = getCartDetails();
    if (totalQuantity === 0) {
      showToast("Adicione ao menos 1 produto antes de finalizar.");
      return;
    }

    closeCartDrawer();
    els.checkoutFormView.classList.remove("hidden");
    els.checkoutPixView.classList.add("hidden");
    els.checkoutSuccessView.classList.add("hidden");
    els.checkoutItemsCount.textContent = String(totalQuantity);
    els.checkoutFinalTotal.textContent = formatCurrencyStrict(total);
    els.checkoutModal.classList.remove("hidden");
    els.checkoutModal.setAttribute("aria-hidden", "false");
    syncBackdrop();
  }

  function closeCheckoutModal() {
    els.checkoutModal.classList.add("hidden");
    els.checkoutModal.setAttribute("aria-hidden", "true");
    syncBackdrop();
  }

  // Toast
  function showToast(message) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    els.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(8px)";
      toast.style.transition = "all 180ms ease";
      setTimeout(() => toast.remove(), 200);
    }, 2600);
  }

  // Sincronização de busca e filtros
  function setSearchTerm(value) {
    state.search = value;
    if (els.headerSearchInput.value !== value) els.headerSearchInput.value = value;
    if (els.catalogSearchInput.value !== value) els.catalogSearchInput.value = value;
    els.clearSearchBtn.classList.toggle("hidden", !value.trim());
    renderProducts();
  }

  function resetAllFilters() {
    state.search = "";
    state.category = "all";
    state.priceRange = "all";
    state.discountOnly = false;
    state.sortBy = "featured";

    els.headerSearchInput.value = "";
    els.catalogSearchInput.value = "";
    els.clearSearchBtn.classList.add("hidden");
    els.priceFilter.value = "all";
    els.sortSelect.value = "featured";
    els.discountOnlyToggle.checked = false;

    renderProducts();
  }

  // Event Listeners
  function bindEvents() {
    els.headerSearchInput.addEventListener("input", (e) => {
      setSearchTerm(e.target.value);
    });

    els.catalogSearchInput.addEventListener("input", (e) => {
      setSearchTerm(e.target.value);
    });

    els.clearSearchBtn.addEventListener("click", () => {
      setSearchTerm("");
      els.catalogSearchInput.focus();
    });

    els.priceFilter.addEventListener("change", (e) => {
      state.priceRange = e.target.value;
      renderProducts();
    });

    els.sortSelect.addEventListener("change", (e) => {
      state.sortBy = e.target.value;
      renderProducts();
    });

    els.discountOnlyToggle.addEventListener("change", (e) => {
      state.discountOnly = e.target.checked;
      renderProducts();
    });

    els.categoryPills.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-category]");
      if (!btn) return;
      state.category = btn.dataset.category;
      renderProducts();
    });

    els.activeFiltersList.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-clear-filter]");
      if (!btn) return;
      const key = btn.dataset.clearFilter;

      if (key === "search") setSearchTerm("");
      if (key === "category") state.category = "all";
      if (key === "priceRange") {
        state.priceRange = "all";
        els.priceFilter.value = "all";
      }
      if (key === "discountOnly") {
        state.discountOnly = false;
        els.discountOnlyToggle.checked = false;
      }
      renderProducts();
    });

    els.resetAllFiltersBtn.addEventListener("click", resetAllFilters);
    els.emptyResetBtn.addEventListener("click", resetAllFilters);

    els.productsGrid.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const { action, id } = btn.dataset;

      if (action === "add-cart") addToCart(id);
      if (action === "details") openProductModal(id);
    });

    els.copyCouponHeroBtn.addEventListener("click", async () => {
      const code = els.copyCouponHeroBtn.dataset.coupon;
      try {
        await navigator.clipboard.writeText(code);
        showToast(`Cupom ${code} copiado! Use no carrinho.`);
      } catch {
        showToast(`Use o cupom ${code} no carrinho para 10% OFF.`);
      }
    });

    // Carrinho
    els.openCartBtn.addEventListener("click", openCartDrawer);
    els.closeCartBtn.addEventListener("click", closeCartDrawer);
    els.clearCartBtn.addEventListener("click", clearCart);
    els.checkoutBtn.addEventListener("click", openCheckoutModal);

    els.cartItemsContainer.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cart-action]");
      if (!btn) return;
      const { cartAction, id } = btn.dataset;

      if (cartAction === "inc") updateCartQuantity(id, 1);
      if (cartAction === "dec") updateCartQuantity(id, -1);
      if (cartAction === "remove") removeFromCart(id);
    });

    els.couponForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const code = els.couponInput.value.trim().toUpperCase();

      if (!code) {
        state.coupon = null;
        els.couponFeedback.classList.add("hidden");
        persistCart();
        renderCart();
        return;
      }

      if (COUPONS[code]) {
        state.coupon = code;
        els.couponFeedback.textContent = `${code}: ${COUPONS[code].label}.`;
        els.couponFeedback.className = "coupon-feedback success";
        persistCart();
        renderCart();
        showToast(`Cupom ${code} aplicado!`);
      } else {
        els.couponFeedback.textContent = "Cupom inválido. Tente NATAL15.";
        els.couponFeedback.className = "coupon-feedback error";
      }
    });

    // Modais
    els.closeProductModalBtn.addEventListener("click", closeProductModal);
    els.productModal.addEventListener("click", (e) => {
      if (e.target === els.productModal) {
        closeProductModal();
        return;
      }
      const addBtn = e.target.closest("#modalAddBtn");
      if (addBtn) {
        addToCart(addBtn.dataset.id);
        openProductModal(addBtn.dataset.id);
        return;
      }
      if (e.target.closest("#modalGoCartBtn")) {
        openCartDrawer();
      }
    });

    els.closeCheckoutModalBtn.addEventListener("click", closeCheckoutModal);
    els.checkoutModal.addEventListener("click", (e) => {
      if (e.target === els.checkoutModal) closeCheckoutModal();
    });

    function completeCheckoutOrder({ orderCode, name, email, items, viaPix }) {
      els.checkoutSuccessText.textContent = viaPix
        ? `Pedido ${orderCode} registrado para ${name} (${email}). Envie o comprovante no WhatsApp para liberação definitiva.`
        : `Pedido ${orderCode} confirmado para ${name} (${email}).`;

      els.purchasedDownloadsList.innerHTML = items
        .map(
          (item) => `
          <div class="download-item">
            <div>
              <strong>${escapeHtml(item.title)}</strong>
              <small>${escapeHtml(item.format)} • Licença #${escapeHtml(item.id.toUpperCase())}</small>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-download-title="${escapeHtml(item.title)}">
              Baixar
            </button>
          </div>
        `
        )
        .join("");

      state.cart = [];
      state.coupon = null;
      state.pendingOrder = null;
      els.couponInput.value = "";
      els.couponFeedback.classList.add("hidden");
      persistCart();
      renderCart();
      renderProducts();

      els.checkoutFormView.classList.add("hidden");
      els.checkoutPixView.classList.add("hidden");
      els.checkoutSuccessView.classList.remove("hidden");
    }

    els.checkoutForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("buyerName").value.trim();
      const email = document.getElementById("buyerEmail").value.trim();
      const methodInput = els.checkoutForm.querySelector('input[name="paymentMethod"]:checked');
      const paymentMethod = methodInput ? methodInput.value : "pix";
      const { items, total } = getCartDetails();
      const orderCode = `EC${Math.floor(100000 + Math.random() * 900000)}`;

      if (paymentMethod === "pix" && total > 0 && PIX_HELPER && PIX_CONFIG.key) {
        const pixPayload = PIX_HELPER.generatePixPayload({
          key: PIX_CONFIG.key,
          merchantName: PIX_CONFIG.merchantName,
          merchantCity: PIX_CONFIG.merchantCity,
          amount: total,
          txid: orderCode
        });

        state.pendingOrder = { orderCode, name, email, items, total };

        els.pixOrderCode.textContent = orderCode;
        els.pixOrderAmount.textContent = formatCurrencyStrict(total);
        els.pixReceiverText.textContent = `${PIX_CONFIG.merchantName} • ${PIX_CONFIG.merchantCity}`;
        els.pixKeyText.textContent = PIX_CONFIG.key;
        els.pixCopyPasteInput.value = pixPayload;
        els.pixQrContainer.innerHTML = PIX_HELPER.renderQrSvg(pixPayload);

        const itemsText = items.map((item) => `- ${item.quantity}x ${item.title}`).join("\n");
        const whatsappMsg = [
          `Olá! Acabei de fazer o pedido *${orderCode}* na Empório Cão.`,
          `Nome: ${name}`,
          `E-mail: ${email}`,
          `Valor Pix: ${formatCurrencyStrict(total)}`,
          `Itens:\n${itemsText}`,
          `Segue o comprovante:`
        ].join("\n");

        els.pixWhatsappLink.href = `https://wa.me/${PIX_CONFIG.whatsapp}?text=${encodeURIComponent(whatsappMsg)}`;

        els.checkoutFormView.classList.add("hidden");
        els.checkoutPixView.classList.remove("hidden");
        return;
      }

      completeCheckoutOrder({ orderCode, name, email, items, viaPix: false });
    });

    els.copyPixKeyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(PIX_CONFIG.key || "");
        showToast("Chave Pix copiada!");
      } catch {
        showToast(`Chave Pix: ${PIX_CONFIG.key}`);
      }
    });

    els.copyPixCodeBtn.addEventListener("click", async () => {
      const code = els.pixCopyPasteInput.value;
      try {
        await navigator.clipboard.writeText(code);
        showToast("Código Pix Copia e Cola copiado!");
      } catch {
        els.pixCopyPasteInput.select();
        showToast("Código selecionado — pressione Ctrl+C.");
      }
    });

    els.backToCheckoutFormBtn.addEventListener("click", () => {
      els.checkoutPixView.classList.add("hidden");
      els.checkoutFormView.classList.remove("hidden");
    });

    els.confirmPixSentBtn.addEventListener("click", () => {
      if (!state.pendingOrder) return;
      completeCheckoutOrder({ ...state.pendingOrder, viaPix: true });
    });

    els.purchasedDownloadsList.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-download-title]");
      if (!btn) return;
      showToast(`Download simulado iniciado: ${btn.dataset.downloadTitle}`);
    });

    els.finishOrderBtn.addEventListener("click", closeCheckoutModal);
    els.backdrop.addEventListener("click", () => {
      closeCartDrawer();
      closeProductModal();
      closeCheckoutModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeCartDrawer();
        closeProductModal();
        closeCheckoutModal();
      }

      if (
        e.key === "/" &&
        document.activeElement &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)
      ) {
        e.preventDefault();
        els.catalogSearchInput.focus();
      }
    });
  }

  function init() {
    if (state.coupon && COUPONS[state.coupon]) {
      els.couponInput.value = state.coupon;
      els.couponFeedback.textContent = `${state.coupon}: ${COUPONS[state.coupon].label}.`;
      els.couponFeedback.className = "coupon-feedback success";
    } else if (state.coupon) {
      state.coupon = null;
      persistCart();
    }
    bindEvents();
    renderProducts();
    renderCart();
  }

  init();
})();
