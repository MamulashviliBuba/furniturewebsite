const form = document.querySelector("#product-form");
const status = document.querySelector("#admin-status");
const list = document.querySelector("#admin-products");
const apiBaseUrl = "http://127.0.0.1:8000";
const imageInput = form.elements.images;
const submitButton = form.querySelector(".admin-submit");
const cancelButton = form.querySelector(".admin-cancel");
const imageEditNote = document.querySelector("#image-edit-note");
const genericImagePreview = document.querySelector("#generic-image-preview");
const colorVariantsList = document.querySelector("#color-variants-list");
const addColorVariantButton = document.querySelector("#add-color-variant");
const maxImageCount = 6;
const maxImageSize = 5 * 1024 * 1024;
let editingProductId = null;
let existingProductImages = [];

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function readImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({
      name: file.name,
      type: file.type,
      data: reader.result
    });
    reader.onerror = () => reject(new Error(`სურათის წაკითხვა ვერ მოხერხდა: ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function getImageUrl(image) {
  return image.startsWith("/uploads/") ? `${apiBaseUrl}${image}` : image;
}

function renderImagePreview(container, images, onRemove) {
  container.innerHTML = images.map((image, index) => `
    <div class="admin-image-preview-item">
      <img src="${escapeHtml(getImageUrl(image))}" alt="">
      <button type="button" data-remove-image="${index}" aria-label="ფოტოს წაშლა ${index + 1}">×</button>
    </div>
  `).join("");
  container.querySelectorAll("[data-remove-image]").forEach((button) => {
    button.addEventListener("click", () => onRemove(Number(button.dataset.removeImage)));
  });
}

function renderProductImagePreview() {
  renderImagePreview(genericImagePreview, existingProductImages, (index) => {
    existingProductImages = existingProductImages.filter((_, imageIndex) => imageIndex !== index);
    renderProductImagePreview();
  });
}

function updateColorVariantControls() {
  const canRemoveVariant = colorVariantsList.children.length > 1;
  colorVariantsList.querySelectorAll(".admin-color-variant-remove").forEach((button) => {
    button.hidden = !canRemoveVariant;
  });
}

function addColorVariant(variant = {}) {
  let existingImages = Array.isArray(variant.images) ? [...variant.images] : [];
  const row = document.createElement("fieldset");
  row.className = "admin-color-variant";
  row.innerHTML = `
    <legend>ფერის ვარიანტი</legend>
    <div class="admin-color-variant-fields">
      <label>ფერის დასახელება
        <input data-variant-name value="${escapeHtml(variant.name || "")}" required />
      </label>
      <label>ფერის ნიმუში (HEX)
        <input data-variant-swatch value="${escapeHtml(variant.swatchColor || "")}" pattern="#[0-9a-fA-F]{6}" maxlength="7" placeholder="#348c7d" title="მიუთითეთ HEX ფერი, მაგალითად #348c7d" required />
      </label>
      <label class="admin-full">ამ ფერის ფოტოები (აირჩიეთ რამდენიმე)
        <input data-variant-images type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple />
      </label>
      <div class="admin-color-variant-preview admin-full" data-variant-preview></div>
      <p class="admin-full" data-variant-replace-note hidden>ახალი ფოტოები დაემატება არსებულებს. ცალკეული ფოტოს წასაშლელად დააჭირეთ ×-ს.</p>
    </div>
    <button class="admin-color-variant-remove" type="button">ფერის წაშლა</button>
  `;
  row.dataset.existingImages = JSON.stringify(existingImages);
  const preview = row.querySelector("[data-variant-preview]");
  const renderVariantPreview = () => {
    row.dataset.existingImages = JSON.stringify(existingImages);
    renderImagePreview(preview, existingImages, (index) => {
      existingImages = existingImages.filter((_, imageIndex) => imageIndex !== index);
      renderVariantPreview();
    });
  };
  renderVariantPreview();
  row.querySelector("[data-variant-images]").addEventListener("change", (event) => {
    row.querySelector("[data-variant-replace-note]").hidden = !event.currentTarget.files.length;
  });
  row.querySelector(".admin-color-variant-remove").addEventListener("click", () => {
    row.remove();
    updateColorVariantControls();
  });
  colorVariantsList.append(row);
  updateColorVariantControls();
}

async function readJsonResponse(response) {
  const text = await response.text();
  let result;
  try {
    result = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`სერვერის პასუხი ვერ იკითხება (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    throw new Error(result?.error || `სერვერის შეცდომა (HTTP ${response.status}).`);
  }
  if (result === null) {
    throw new Error(`სერვერმა ცარიელი პასუხი დააბრუნა (HTTP ${response.status}).`);
  }
  return result;
}

async function loadProducts() {
  try {
    const products = await readJsonResponse(await fetch(`${apiBaseUrl}/api/products`));
    list.innerHTML = products.map((product) => `
      <article class="admin-product">
        <div>
          <strong>${escapeHtml(product.names?.ka || product.name)}</strong>
          <span>${escapeHtml(product.categoryName)} · ${Number(product.price).toLocaleString("ka-GE")} ₾</span>
        </div>
        <div class="admin-product-actions">
          <button type="button" data-edit="${escapeHtml(product.id)}">რედაქტირება</button>
          <button type="button" data-delete="${escapeHtml(product.id)}">წაშლა</button>
        </div>
      </article>
    `).join("");

    list.querySelectorAll("[data-edit]").forEach((button) => {
      button.addEventListener("click", () => {
        const product = products.find((item) => item.id === button.dataset.edit);
        if (!product) return;
        editingProductId = product.id;
        form.elements.name.value = product.name || "";
        form.elements.category.value = product.category || "";
        form.elements.price.value = product.price ?? "";
        form.elements.salePrice.value = product.salePrice ?? "";
        const detailInfo = product.detailInfo || {};
        const specifications = product.specifications || {};
        form.elements.brand.value = specifications.brand ?? detailInfo.brand ?? "";
        form.elements.countryOfManufacture.value = specifications.countryOfManufacture || "";
        form.elements.physicalWeight.value = specifications.physicalWeight || "";
        form.elements.physicalSize.value = specifications.physicalSize ?? detailInfo.size ?? "";
        form.elements.height.value = specifications.height || "";
        form.elements.width.value = specifications.width || "";
        form.elements.depth.value = specifications.depth || "";
        form.elements.numberOfLegs.value = specifications.numberOfLegs || "";
        form.elements.legMaterial.value = specifications.legMaterial || "";
        form.elements.additionalCharacteristics.value = specifications.additionalCharacteristics || "";
        form.elements.detailType.value = detailInfo.type || "";
        form.elements.material.value = specifications.material ?? detailInfo.material ?? product.material ?? "";
        form.elements.colorDescription.value = detailInfo.colorDescription || "";
        colorVariantsList.replaceChildren();
        const colorVariants = Array.isArray(product.colorVariants) ? product.colorVariants : [];
        if (colorVariants.length) {
          colorVariants.forEach(addColorVariant);
        } else {
          addColorVariant({ images: Array.isArray(product.images) ? product.images : [] });
        }
        form.elements.description.value = product.descriptions?.ka || product.description || "";
        form.elements.featured.checked = Boolean(product.featured);
        form.elements.new.checked = Boolean(product.new);
        const assignedRooms = new Set(Array.isArray(product.rooms) ? product.rooms : []);
        form.querySelectorAll('input[name="rooms"]').forEach((checkbox) => {
          checkbox.checked = assignedRooms.has(checkbox.value);
        });
        existingProductImages = Array.isArray(product.images) ? [...product.images] : [];
        renderProductImagePreview();
        imageInput.value = "";
        imageInput.required = false;
        imageEditNote.hidden = false;
        cancelButton.hidden = false;
        submitButton.textContent = "ცვლილებების შენახვა";
        status.textContent = `რედაქტირება: ${product.names?.ka || product.name}`;
        status.className = "";
        form.elements.name.focus();
        form.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });

    list.querySelectorAll("[data-delete]").forEach((button) => {
      button.addEventListener("click", async () => {
        if (!window.confirm("ნამდვილად გსურთ ამ პროდუქტის წაშლა?")) return;
        try {
          await readJsonResponse(await fetch(`${apiBaseUrl}/api/products/${encodeURIComponent(button.dataset.delete)}`, { method: "DELETE" }));
          if (editingProductId === button.dataset.delete) resetForm();
          await loadProducts();
        } catch (error) {
          status.textContent = error.message || "პროდუქტის წაშლა ვერ მოხერხდა.";
          status.className = "error";
        }
      });
    });
  } catch (error) {
    status.textContent = error.message || "პროდუქტების ჩატვირთვა ვერ მოხერხდა.";
    status.className = "error";
  }
}

function resetForm() {
  form.reset();
  editingProductId = null;
  existingProductImages = [];
  renderProductImagePreview();
  colorVariantsList.replaceChildren();
  addColorVariant();
  imageEditNote.hidden = true;
  cancelButton.hidden = true;
  submitButton.textContent = "პროდუქტის დამატება";
}

addColorVariantButton.addEventListener("click", () => addColorVariant());
cancelButton.addEventListener("click", () => {
  resetForm();
  status.textContent = "";
  status.className = "";
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const files = Array.from(imageInput.files);
  const variantRows = [...colorVariantsList.querySelectorAll(".admin-color-variant")];
  const colorVariants = [];
  if (!variantRows.length) {
    status.textContent = "პროდუქტს მინიმუმ ერთი ფერის ვარიანტი უნდა ჰქონდეს.";
    status.className = "error";
    return;
  }
  for (const row of variantRows) {
    const name = row.querySelector("[data-variant-name]").value.trim();
    const swatchColor = row.querySelector("[data-variant-swatch]").value.trim();
    const variantFiles = Array.from(row.querySelector("[data-variant-images]").files);
    const existingImages = JSON.parse(row.dataset.existingImages || "[]");
    if (!name || !/^#[0-9a-f]{6}$/i.test(swatchColor)) {
      status.textContent = "თითოეულ ფერს მიუთითეთ დასახელება და სწორი HEX კოდი.";
      status.className = "error";
      return;
    }
    if (!variantFiles.length && !existingImages.length) {
      status.textContent = `ატვირთეთ მინიმუმ ერთი ფოტო ფერისთვის: ${name}`;
      status.className = "error";
      return;
    }
    colorVariants.push({ name, swatchColor, files: variantFiles, existingImages });
  }

  const variantFiles = colorVariants.flatMap((variant) => variant.files);
  const uploadFiles = [...files, ...variantFiles];
  if (uploadFiles.length > maxImageCount) {
    status.textContent = `ერთ შენახვაზე მაქსიმუმ ${maxImageCount} ახალი ფოტოს ატვირთვა შეიძლება.`;
    status.className = "error";
    return;
  }
  const imageCounts = [
    existingProductImages.length + files.length,
    ...colorVariants.map((variant) => variant.existingImages.length + variant.files.length)
  ];
  if (imageCounts.some((count) => count > maxImageCount)) {
    status.textContent = `თითოეულ გალერეაში მაქსიმუმ ${maxImageCount} ფოტო შეიძლება იყოს.`;
    status.className = "error";
    return;
  }
  if (!imageCounts.some((count) => count > 0)) {
    status.textContent = "ატვირთეთ პროდუქტის ფოტოები ან მიუთითეთ ფერის ვარიანტები ფოტოებით.";
    status.className = "error";
    return;
  }

  const oversizedFile = uploadFiles.find((file) => file.size > maxImageSize);
  if (oversizedFile) {
    status.textContent = `თითოეული სურათი მაქსიმუმ 5 მბ უნდა იყოს: ${oversizedFile.name}`;
    status.className = "error";
    return;
  }

  submitButton.disabled = true;
  cancelButton.disabled = true;
  status.textContent = "პროდუქტი იტვირთება...";
  status.className = "";

  try {
    const data = new FormData(form);
    const description = data.get("description").trim();
    const name = data.get("name").trim();
    const material = data.get("material").trim();
    const colorVariantPayload = await Promise.all(colorVariants.map(async (variant) => ({
      name: variant.name,
      swatchColor: variant.swatchColor,
      images: [
        ...variant.existingImages,
        ...await Promise.all(variant.files.map(readImage))
      ]
    })));
    const payload = {
      name,
      names: { ka: name, en: name, ru: name },
      category: data.get("category"),
      parentCategory: form.elements.category.selectedOptions[0].dataset.parentCategory || null,
      categoryName: form.elements.category.selectedOptions[0].textContent.trim(),
      price: Number(data.get("price")),
      salePrice: data.get("salePrice") ? Number(data.get("salePrice")) : null,
      material,
      specifications: {
        brand: data.get("brand").trim(),
        physicalWeight: data.get("physicalWeight").trim(),
        material,
        physicalSize: data.get("physicalSize").trim(),
        additionalCharacteristics: data.get("additionalCharacteristics").trim(),
        height: data.get("height").trim(),
        width: data.get("width").trim(),
        countryOfManufacture: data.get("countryOfManufacture").trim(),
        numberOfLegs: data.get("numberOfLegs").trim(),
        depth: data.get("depth").trim(),
        legMaterial: data.get("legMaterial").trim()
      },
      detailInfo: {
        brand: data.get("brand").trim(),
        type: data.get("detailType").trim(),
        material,
        size: data.get("physicalSize").trim(),
        colorDescription: data.get("colorDescription").trim()
      },
      colorVariants: colorVariantPayload,
      description,
      descriptions: { ka: description, en: description, ru: description },
      rooms: data.getAll("rooms"),
      featured: data.get("featured") === "on",
      new: data.get("new") === "on"
    };
    payload.images = [
      ...existingProductImages,
      ...await Promise.all(files.map(readImage))
    ];

    const response = await fetch(editingProductId
      ? `${apiBaseUrl}/api/products/${encodeURIComponent(editingProductId)}`
      : `${apiBaseUrl}/api/products`, {
      method: editingProductId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    await readJsonResponse(response);

    status.textContent = editingProductId ? "ცვლილებები შენახულია." : "პროდუქტი დაემატა.";
    status.className = "success";
    resetForm();
    await loadProducts();
  } catch (error) {
    status.textContent = error.message || "პროდუქტის შენახვა ვერ მოხერხდა.";
    status.className = "error";
  } finally {
    submitButton.disabled = false;
    cancelButton.disabled = false;
  }
});

addColorVariant();
loadProducts();
