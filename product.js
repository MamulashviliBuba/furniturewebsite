(() => {
const apiBaseUrl = ["localhost", "127.0.0.1"].includes(window.location.hostname)
  ? "http://127.0.0.1:8000"
  : "";
const storeWhatsAppPhone = "995592922392";
const detailContent = document.querySelector("#product-detail-content");
const breadcrumb = document.querySelector("#product-breadcrumb");
const roomLabels = {
  bathroom: "აბაზანა",
  "living-room": "მისაღები",
  kitchen: "სამზარეულო",
  entryway: "შემოსასვლელი",
  bedroom: "საძინებელი",
  office: "კაბინეტი",
  yard: "ეზო",
  balcony: "აივანი",
  decor: "დეკორი"
};
const productSpecificationGroups = [
  {
    title: "ძირითადი ინფორმაცია",
    fields: [
      { key: "brand", label: "ბრენდი" },
      { key: "countryOfManufacture", label: "მწარმოებელი ქვეყანა" }
    ]
  },
  {
    title: "ზომები და წონა",
    fields: [
      { key: "physicalSize", label: "ფიზიკური ზომა" },
      { key: "height", label: "სიმაღლე" },
      { key: "width", label: "სიგანე" },
      { key: "depth", label: "სიღრმე" },
      { key: "physicalWeight", label: "ფიზიკური წონა" }
    ]
  },
  {
    title: "მასალა და კონსტრუქცია",
    fields: [
      { key: "material", label: "მასალა" },
      { key: "legMaterial", label: "ფეხების მასალა" },
      { key: "numberOfLegs", label: "ფეხების რაოდენობა" }
    ]
  },
  {
    title: "დამატებითი მახასიათებლები",
    fields: [
      { key: "additionalCharacteristics", label: "დამატებითი მახასიათებლები" }
    ]
  }
];

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function formatPrice(value) {
  const locale = activeLanguage === "ka" ? "ka-GE" : activeLanguage === "ru" ? "ru-RU" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "GEL",
    maximumFractionDigits: 0
  }).format(value);
}

function renderPriceMarkup(product) {
  return product.salePrice
    ? `<span class="product-detail-sale-price">${formatPrice(product.salePrice)}</span><del>${formatPrice(product.price)}</del>`
    : `<span class="product-detail-price">${formatPrice(product.price)}</span>`;
}

function getProductName(product, language = activeLanguage) {
  const name = product.names?.[language] || product.names?.ka || product.name;
  return translate(name, language);
}

function getAssignedRoomLabels(product, language = activeLanguage) {
  return Array.isArray(product.rooms)
    ? product.rooms.map((room) => translate(roomLabels[room] || "", language)).filter(Boolean)
    : [];
}

function getImageUrl(image) {
  return image.startsWith("/uploads/")
    ? apiBaseUrl
      ? `${apiBaseUrl}${image}`
      : new URL(image.slice(1), document.baseURI).href
    : image;
}

function renderGalleryPreviews(images, activeIndex) {
  return images.map((image, index) => `
    <button class="product-gallery-preview${index === activeIndex ? " active" : ""}" type="button" data-image-index="${index}" aria-label="ფოტო ${index + 1}" aria-pressed="${index === activeIndex}">
      <img src="${escapeHtml(getImageUrl(image))}" alt="">
    </button>
  `).join("");
}

function renderProduct(product) {
  const defaultImages = Array.isArray(product.images) && product.images.length
    ? product.images
    : ["assets/hero/living-room.webp"];
  const colorVariants = Array.isArray(product.colorVariants)
    ? product.colorVariants.filter((variant) =>
      variant
      && typeof variant.name === "string"
      && /^#[0-9a-f]{6}$/i.test(variant.swatchColor || "")
      && Array.isArray(variant.images)
      && variant.images.length > 0
      && variant.images.every((image) => typeof image === "string")
    )
    : [];
  let activeImages = colorVariants.length ? colorVariants[0].images : defaultImages;
  const descriptionParts = String(product.description || "")
    .split(/;\s*/)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(1);
  const specificationGroups = productSpecificationGroups.map((group) => ({
    title: group.title,
    items: group.fields
      .map((field) => ({
        ...field,
        value: typeof product.specifications?.[field.key] === "string"
          ? product.specifications[field.key].trim()
          : ""
      }))
      .filter((field) => field.value)
  })).filter((group) => group.items.length);
  if (!specificationGroups.length && descriptionParts.length) {
    specificationGroups.push({
      title: "დამატებითი დეტალები",
      items: descriptionParts.map((part) => {
        const separator = part.indexOf(":");
        return {
          label: separator > 0 ? part.slice(0, separator).trim() : "დეტალი",
          value: separator > 0 ? part.slice(separator + 1).trim() : part
        };
      })
    });
  }
  const assignedRooms = getAssignedRoomLabels(product);
  const detailInfoValue = (key) => escapeHtml(
    product.detailInfo?.[key] ?? (key === "material" ? product.material : null) ?? "—"
  );
  const hasSpecification = (key) => typeof product.specifications?.[key] === "string"
    && Boolean(product.specifications[key].trim());

  const productName = getProductName(product);
  breadcrumb.textContent = productName;
  detailContent.innerHTML = `
    <section class="product-detail-layout">
      <div class="product-detail-overview">
        <div class="product-gallery">
          <div class="product-gallery-main">
            <button class="product-gallery-image-trigger" type="button" aria-label="ფოტოს გადიდება">
              <img id="product-main-image" src="${escapeHtml(getImageUrl(activeImages[0]))}" alt="${escapeHtml(productName)}">
              <span class="product-gallery-zoom-indicator" aria-hidden="true">
                <svg viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5m-10-9.7h4.6m-2.3-2.3v4.6" /></svg>
              </span>
            </button>
            ${product.new ? '<span class="product-detail-badge">ახალი</span>' : ""}
          </div>
          <dialog class="product-gallery-lightbox" aria-label="პროდუქტის ფოტოების გალერეა">
            <button class="product-gallery-lightbox-close" type="button" aria-label="გალერეის დახურვა">×</button>
            <div class="product-gallery-lightbox-stage">
              <button class="product-gallery-lightbox-arrow previous" type="button" aria-label="წინა ფოტო">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
              </button>
              <img class="product-gallery-lightbox-image" src="${escapeHtml(getImageUrl(activeImages[0]))}" alt="${escapeHtml(productName)}">
              <button class="product-gallery-lightbox-arrow next" type="button" aria-label="შემდეგი ფოტო">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
              </button>
            </div>
            <div class="product-gallery-previews" role="group" aria-label="ფოტოს არჩევა">${renderGalleryPreviews(activeImages, 0)}</div>
          </dialog>
        </div>
        <article class="product-detail-info">
          <p class="product-detail-category">${escapeHtml(product.categoryName)}</p>
          <h1>${escapeHtml(productName)}</h1>
          <div class="product-detail-prices">${renderPriceMarkup(product)}</div>
          <section class="product-detail-extra" aria-label="დამატებითი ინფორმაცია">
            ${hasSpecification("brand") ? "" : `
              <dl class="product-detail-extra-meta">
                <div><dt>ბრენდი:</dt><dd>${detailInfoValue("brand")}</dd></div>
              </dl>
            `}
            ${colorVariants.length ? `
              <div class="product-detail-extra-color">
                <h2>ფერი</h2>
                <div class="product-detail-color-options" role="group" aria-label="ფერის არჩევა">
                  ${colorVariants.map((variant, index) => `
                    <button class="product-detail-color-swatch${index === 0 ? " active" : ""}" type="button" data-color-variant-index="${index}" aria-label="${escapeHtml(variant.name)}" title="${escapeHtml(variant.name)}" aria-pressed="${index === 0}" style="background-color:${variant.swatchColor}"></button>
                  `).join("")}
                </div>
              </div>
            ` : ""}
            <div class="product-detail-short-description">
              <h2>მოკლე აღწერა</h2>
              <dl>
                <div><dt>ტიპი:</dt><dd>${detailInfoValue("type")}</dd></div>
                ${hasSpecification("material") ? "" : `<div><dt>მასალა:</dt><dd>${detailInfoValue("material")}</dd></div>`}
                ${hasSpecification("physicalSize") ? "" : `<div><dt>ზომა:</dt><dd>${detailInfoValue("size")}</dd></div>`}
              </dl>
            </div>
          </section>
          ${assignedRooms.length ? `
            <dl class="product-detail-rooms">
              <dt>შესაფერისი სივრცეები</dt>
              <dd>
                <ul>${assignedRooms.map((room) => `<li>${escapeHtml(room)}</li>`).join("")}</ul>
              </dd>
            </dl>
          ` : ""}
          <div class="product-detail-actions">
            <button class="product-detail-action add-to-cart" type="button" data-add-to-cart>კალათაში დამატება</button>
            <a class="product-detail-action buy-now" data-whatsapp-action="buy" target="_blank" rel="noopener noreferrer">ახლავე ყიდვა</a>
          </div>
        </article>
      </div>
      ${specificationGroups.length ? `
        <section class="product-specifications" aria-labelledby="product-specifications-title">
          <h2 id="product-specifications-title">პროდუქტის მახასიათებლები</h2>
          <ul class="product-specification-groups">${specificationGroups.map((group) => `
            <li class="product-specification-group">
              <h3>${escapeHtml(group.title)}</h3>
              <ul>
                ${group.items.map((item) => `
                  <li class="product-specification">
                    <div>
                      <h4>${escapeHtml(item.label)}</h4>
                      <p>${escapeHtml(item.value)}</p>
                    </div>
                  </li>
                `).join("")}
              </ul>
            </li>
          `).join("")}</ul>
        </section>
      ` : ""}
    </section>
  `;

  const mainImage = detailContent.querySelector("#product-main-image");
  const imageTrigger = detailContent.querySelector(".product-gallery-image-trigger");
  const lightbox = detailContent.querySelector(".product-gallery-lightbox");
  const lightboxImage = detailContent.querySelector(".product-gallery-lightbox-image");
  const previewContainer = detailContent.querySelector(".product-gallery-previews");
  const previousArrow = lightbox.querySelector(".product-gallery-lightbox-arrow.previous");
  const nextArrow = lightbox.querySelector(".product-gallery-lightbox-arrow.next");
  let previewButtons = [...detailContent.querySelectorAll(".product-gallery-preview")];
  let activeImageIndex = 0;

  function getSelectedColorName() {
    const activeColor = detailContent.querySelector("[data-color-variant-index].active");
    const variant = colorVariants[Number(activeColor?.dataset.colorVariantIndex)];
    return variant ? translate(variant.name, activeLanguage) : "";
  }

  function updateWhatsAppLinks() {
    const localizedProductName = getProductName(product);
    const selectedColor = getSelectedColorName();
    const price = formatPrice(product.salePrice || product.price);
    const requests = {
      ka: {
        buy: "გამარჯობა, მსურს ამ პროდუქტის შეძენა:"
      },
      en: {
        buy: "Hello, I would like to buy this product:"
      },
      ru: {
        buy: "Здравствуйте, я хотел(а) бы купить этот товар:"
      }
    };

    detailContent.querySelectorAll("[data-whatsapp-action]").forEach((link) => {
      const request = requests[activeLanguage][link.dataset.whatsappAction];
      const message = [
        request,
        activeLanguage === "ka" ? `პროდუქტი: ${localizedProductName}` : activeLanguage === "ru" ? `Товар: ${localizedProductName}` : `Product: ${localizedProductName}`,
        selectedColor ? `${activeLanguage === "ka" ? "ფერი" : activeLanguage === "ru" ? "Цвет" : "Color"}: ${selectedColor}` : "",
        `${activeLanguage === "ka" ? "ფასი" : activeLanguage === "ru" ? "Цена" : "Price"}: ${price}`
      ].filter(Boolean).join("\n");
      link.href = `https://wa.me/${storeWhatsAppPhone}?text=${encodeURIComponent(message)}`;
    });
  }

  function updateLocalizedProductContent() {
    const localizedName = getProductName(product);
    breadcrumb.textContent = localizedName;
    detailContent.querySelector(".product-detail-info h1").textContent = localizedName;
    mainImage.alt = localizedName;
    lightboxImage.alt = localizedName;

    const category = detailContent.querySelector(".product-detail-category");
    if (category && product.categoryName) {
      category.textContent = translate(product.categoryName, activeLanguage);
    }
    detailContent.querySelector(".product-detail-prices").innerHTML = renderPriceMarkup(product);

    const roomList = detailContent.querySelector(".product-detail-rooms dd ul");
    if (roomList) {
      roomList.innerHTML = getAssignedRoomLabels(product)
        .map((room) => `<li>${escapeHtml(room)}</li>`)
        .join("");
    }
    updateWhatsAppLinks();
  }

  function showImage(index) {
    activeImageIndex = (index + activeImages.length) % activeImages.length;
    const imageUrl = getImageUrl(activeImages[activeImageIndex]);
    mainImage.src = imageUrl;
    lightboxImage.src = imageUrl;
    const arrowsVisibility = activeImages.length < 2 ? "hidden" : "visible";
    previousArrow.style.visibility = arrowsVisibility;
    nextArrow.style.visibility = arrowsVisibility;
    previewButtons.forEach((button, buttonIndex) => {
      const active = buttonIndex === activeImageIndex;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  function renderPreviews() {
    previewContainer.innerHTML = renderGalleryPreviews(activeImages, activeImageIndex);
    previewButtons = [...previewContainer.querySelectorAll(".product-gallery-preview")];
    previewButtons.forEach((button) => {
      button.addEventListener("click", () => showImage(Number(button.dataset.imageIndex)));
    });
    showImage(activeImageIndex);
    updateWhatsAppLinks();
  }

  detailContent.querySelectorAll("[data-color-variant-index]").forEach((button) => {
    button.addEventListener("click", () => {
      const variantIndex = Number(button.dataset.colorVariantIndex);
      activeImages = colorVariants[variantIndex].images;
      activeImageIndex = 0;
      detailContent.querySelectorAll("[data-color-variant-index]").forEach((colorButton, index) => {
        const active = index === variantIndex;
        colorButton.classList.toggle("active", active);
        colorButton.setAttribute("aria-pressed", String(active));
      });
      renderPreviews();
    });
  });

  detailContent.querySelector("[data-add-to-cart]").addEventListener("click", () => {
    const activeColor = detailContent.querySelector("[data-color-variant-index].active");
    const selectedVariant = colorVariants[Number(activeColor?.dataset.colorVariantIndex)];
    if (typeof window.addToCart !== "function") {
      throw new Error("The cart is unavailable.");
    }
    window.addToCart({
      id: String(product.id),
      name: product.names?.ka || product.name,
      names: product.names,
      price: Number(product.salePrice || product.price),
      image: getImageUrl(activeImages[0]),
      variant: selectedVariant?.name || ""
    });
  });

  renderPreviews();

  imageTrigger.addEventListener("click", () => {
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.documentElement.style.setProperty("--product-gallery-scrollbar-width", `${scrollbarWidth}px`);
    lightbox.showModal();
    detailContent.querySelector(".product-gallery-lightbox-close").focus();
  });
  detailContent.querySelector(".product-gallery-lightbox-close").addEventListener("click", () => lightbox.close());
  lightbox.addEventListener("click", (event) => {
    if (event.target === lightbox) lightbox.close();
  });
  lightbox.addEventListener("close", () => {
    document.documentElement.style.removeProperty("--product-gallery-scrollbar-width");
    imageTrigger.focus({ preventScroll: true });
  });
  previousArrow.addEventListener("click", () => {
    showImage(activeImageIndex - 1);
  });
  nextArrow.addEventListener("click", () => {
    showImage(activeImageIndex + 1);
  });
  lightbox.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      lightbox.close();
      return;
    }
    if (activeImages.length < 2) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      showImage(activeImageIndex - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      showImage(activeImageIndex + 1);
    }
  });
  document.addEventListener("site-language-change", updateLocalizedProductContent);
}

async function loadProduct() {
  const id = new URLSearchParams(window.location.search).get("id");
  if (!id) {
    detailContent.innerHTML = '<p class="product-detail-status">პროდუქტი ვერ მოიძებნა. <a href="shop.html">მაღაზიაში დაბრუნება</a></p>';
    return;
  }

  try {
    const url = apiBaseUrl
      ? `${apiBaseUrl}/api/products/${encodeURIComponent(id)}`
      : new URL("data/products.json", document.baseURI);
    const response = await fetch(url);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "პროდუქტი ვერ მოიძებნა.");
    const product = apiBaseUrl ? result : result.find((item) => item.id === id);
    if (!product) throw new Error("პროდუქტი ვერ მოიძებნა.");
    const titleByLanguage = Object.fromEntries(
      ["ka", "en", "ru"].map((language) => [
        language,
        `${getProductName(product, language)} - Collector Tbilisi`
      ])
    );
    window.setLocalizedPageTitle(titleByLanguage);
    renderProduct(product);
  } catch (error) {
    detailContent.innerHTML = `<p class="product-detail-status">${escapeHtml(error.message)} <a href="shop.html">მაღაზიაში დაბრუნება</a></p>`;
  }
}

loadProduct();
})();
