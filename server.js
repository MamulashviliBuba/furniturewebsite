const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { URL } = require("url");

const root = __dirname;
const dataFile = path.join(root, "data", "products.json");
const uploadsDirectory = path.join(root, "uploads", "products");
const port = Number(process.env.PORT || 8000);
const maxImageCount = 6;
const maxImageSize = 5 * 1024 * 1024;
const maxRequestSize = maxImageCount * maxImageSize * 2 + 1_000_000;
const allowedOrigins = new Set([
  "http://127.0.0.1:5500",
  "http://localhost:5500",
  "http://127.0.0.1:8000",
  "http://localhost:8000"
]);
const categoryGroups = {
  tables: ["consoles", "living-tables", "writing-tables", "coffee-tables", "outdoor-tables", "kitchen-tables", "decorative-tables", "vanity-tables"],
  cabinets: ["display-cabinets"],
  dressers: ["dressers", "nightstands"],
  closets: ["wardrobes"],
  decor: ["lighting", "vases", "wall-art", "mirrors", "souvenirs", "tableware", "curtains", "room-dividers", "boxes", "chests", "sconces", "rugs"],
  desks: ["writing-tables"],
  chairs: ["computer-chairs", "armchairs", "chairs", "benches", "poufs"],
  japanese: ["wabi-sabi", "yakisugi"]
};

function readProducts() {
  return JSON.parse(fs.readFileSync(dataFile, "utf8"));
}

function writeProducts(products) {
  fs.writeFileSync(dataFile, `${JSON.stringify(products, null, 2)}\n`, "utf8");
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(value));
}

function readJson(request, maxBytes = 1_000_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        const error = new Error("Request body is too large");
        error.statusCode = 413;
        reject(error);
        request.resume();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => {
      if (size > maxBytes) return;
      try {
        resolve(size ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {});
      } catch (error) {
        reject(error);
      }
    });
  });
}

function getImageType(data) {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return { extension: ".jpg", mimeType: "image/jpeg" };
  }
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { extension: ".png", mimeType: "image/png" };
  }
  if (data.length >= 6 && ["GIF87a", "GIF89a"].includes(data.toString("ascii", 0, 6))) {
    return { extension: ".gif", mimeType: "image/gif" };
  }
  if (data.length >= 12 && data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP") {
    return { extension: ".webp", mimeType: "image/webp" };
  }
  return null;
}

async function storeImages(images) {
  if (!Array.isArray(images) || images.length < 1 || images.length > maxImageCount) {
    throw new Error(`Upload between 1 and ${maxImageCount} product images.`);
  }
  fs.mkdirSync(uploadsDirectory, { recursive: true });
  const storedPaths = [];
  try {
    for (const image of images) {
      if (!image || typeof image.data !== "string") throw new Error("Invalid product image.");
      const match = image.data.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/]+={0,2})$/);
      if (!match) throw new Error("Only JPEG, PNG, WebP, or GIF images can be uploaded.");
      const data = Buffer.from(match[2], "base64");
      if (!data.length || data.length > maxImageSize) throw new Error("Each product image must be 5 MB or smaller.");
      const imageType = getImageType(data);
      if (!imageType || imageType.mimeType !== match[1]) throw new Error("An uploaded file is not a valid supported image.");
      const filename = `${crypto.randomBytes(16).toString("hex")}${imageType.extension}`;
      fs.writeFileSync(path.join(uploadsDirectory, filename), data, { flag: "wx" });
      storedPaths.push(`/uploads/products/${filename}`);
    }
    return storedPaths;
  } catch (error) {
    for (const imagePath of storedPaths) {
      fs.unlinkSync(path.join(uploadsDirectory, path.basename(imagePath)));
    }
    throw error;
  }
}

function removeUploadedImages(images) {
  for (const imagePath of images || []) {
    if (typeof imagePath !== "string" || !imagePath.startsWith("/uploads/products/")) continue;
    const filename = path.basename(imagePath);
    try {
      fs.rmSync(path.join(uploadsDirectory, filename), { force: true });
    } catch (error) {
      console.error(`Could not remove uploaded product image ${filename}:`, error);
    }
  }
}

function createId(name) {
  const base = String(name).toLowerCase().trim()
    .normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${base || "product"}-${Date.now().toString(36)}`;
}

function normalizeProductDetailInfo(value) {
  const detailInfo = value ?? {};
  if (typeof detailInfo !== "object" || Array.isArray(detailInfo)) {
    throw new Error("Product detail information must be an object.");
  }

  const readText = (key) => {
    const field = detailInfo[key];
    if (field == null) return "";
    if (typeof field !== "string") {
      throw new Error(`Product detail field "${key}" must be text.`);
    }
    return field.trim();
  };
  return {
    brand: readText("brand"),
    type: readText("type"),
    material: readText("material"),
    size: readText("size"),
    colorDescription: readText("colorDescription")
  };
}

function normalizeProductSpecifications(value) {
  const specifications = value ?? {};
  if (typeof specifications !== "object" || Array.isArray(specifications)) {
    throw new Error("Product specifications must be an object.");
  }

  const readText = (key) => {
    const field = specifications[key];
    if (field == null) return "";
    if (typeof field !== "string") {
      throw new Error(`Product specification field "${key}" must be text.`);
    }
    return field.trim();
  };
  return {
    brand: readText("brand"),
    physicalWeight: readText("physicalWeight"),
    material: readText("material"),
    physicalSize: readText("physicalSize"),
    additionalCharacteristics: readText("additionalCharacteristics"),
    height: readText("height"),
    width: readText("width"),
    countryOfManufacture: readText("countryOfManufacture"),
    numberOfLegs: readText("numberOfLegs"),
    depth: readText("depth"),
    legMaterial: readText("legMaterial")
  };
}

function normalizeColorVariants(value) {
  const variants = value ?? [];
  if (!Array.isArray(variants) || variants.length < 1) {
    throw new Error("A product must have at least one color variant.");
  }

  return variants.map((variant) => {
    if (!variant || typeof variant !== "object" || Array.isArray(variant)) {
      throw new Error("Invalid product color variant.");
    }
    if (typeof variant.name !== "string" || !variant.name.trim()) {
      throw new Error("Each color variant needs a name.");
    }
    if (typeof variant.swatchColor !== "string" || !/^#[0-9a-f]{6}$/i.test(variant.swatchColor)) {
      throw new Error("Each color variant needs a #RRGGBB swatch color.");
    }
    if (!Array.isArray(variant.images) || variant.images.length < 1 || variant.images.length > maxImageCount) {
      throw new Error(`Each color variant needs between 1 and ${maxImageCount} photos.`);
    }
    return {
      name: variant.name.trim(),
      swatchColor: variant.swatchColor,
      images: variant.images
    };
  });
}

function isStoredProductImage(imagePath) {
  return /^\/uploads\/products\/[A-Za-z0-9._-]+$/.test(imagePath)
    || (/^assets\/[A-Za-z0-9_./-]+$/.test(imagePath) && !imagePath.split("/").includes(".."));
}

function collectProductImageUploads(imageGroups) {
  const uploadedImages = [];
  const descriptors = imageGroups.map((images) => {
    if (!Array.isArray(images) || images.length > maxImageCount) {
      throw new Error(`Each image gallery can contain up to ${maxImageCount} photos.`);
    }
    return images.map((image) => {
      if (typeof image === "string" && isStoredProductImage(image)) {
        return { path: image };
      }
      if (!image || typeof image !== "object" || typeof image.data !== "string") {
        throw new Error("Invalid product image.");
      }
      const uploadIndex = uploadedImages.push(image) - 1;
      return { uploadIndex };
    });
  });
  if (uploadedImages.length > maxImageCount) {
    throw new Error(`Upload no more than ${maxImageCount} new product photos at a time.`);
  }

  return {
    uploadedImages,
    resolve(storedPaths) {
      return descriptors.map((group) => group.map((descriptor) =>
        descriptor.path ?? storedPaths[descriptor.uploadIndex]
      ));
    }
  };
}

function getProductImagePaths(product) {
  const variantImages = Array.isArray(product.colorVariants)
    ? product.colorVariants.flatMap((variant) => Array.isArray(variant.images) ? variant.images : [])
    : [];
  return [...(Array.isArray(product.images) ? product.images : []), ...variantImages]
    .filter((image) => typeof image === "string");
}

async function handleApi(request, response, url) {
  if (request.url.startsWith("/api/products")) {
    const method = request.method;
    if (method === "GET" && url.pathname === "/api/products") {
      const category = url.searchParams.get("category");
      const search = url.searchParams.get("search")?.trim().toLowerCase();
      let products = readProducts();
      if (category && category !== "all") {
        const categories = categoryGroups[category] || [category];
        products = products.filter((product) => categories.includes(product.category) || product.parentCategory === category);
      }
      const room = url.searchParams.get("room");
      if (room) {
        products = products.filter((product) => Array.isArray(product.rooms) && product.rooms.includes(room));
      }
      if (search) {
        products = products.filter((product) =>
          [product.name, product.categoryName, product.description, JSON.stringify(product.names)].join(" ").toLowerCase().includes(search)
        );
      }
      sendJson(response, 200, products);
      return true;
    }

    if (method === "POST" && url.pathname === "/api/products") {
      let uploadedImagePaths = [];
      try {
        const body = await readJson(request, maxRequestSize);
        if (!body.name || !body.category || body.price === undefined) {
          sendJson(response, 400, { error: "Name, category, and price are required." });
          return true;
        }
        const colorVariants = normalizeColorVariants(body.colorVariants);
        const imagePlan = collectProductImageUploads([
          body.images ?? [],
          ...colorVariants.map((variant) => variant.images)
        ]);
        if (!imagePlan.uploadedImages.length && !imagePlan.resolve([]).some((images) => images.length)) {
          throw new Error("Upload product photos or add color variants with photos.");
        }
        if (imagePlan.uploadedImages.length) {
          uploadedImagePaths = await storeImages(imagePlan.uploadedImages);
        }
        const [images, ...variantImages] = imagePlan.resolve(uploadedImagePaths);
        const products = readProducts();
        const product = {
          id: body.id || createId(body.name),
          name: body.name,
          names: body.names || { ka: body.name, en: body.name, ru: body.name },
          category: body.category,
          parentCategory: body.parentCategory || null,
          categoryName: body.categoryName || body.category,
          price: Number(body.price),
          salePrice: body.salePrice === "" || body.salePrice == null ? null : Number(body.salePrice),
          description: body.description || "",
          descriptions: body.descriptions || { ka: body.description || "", en: body.description || "", ru: body.description || "" },
          images,
          colorVariants: colorVariants.map((variant, index) => ({
            ...variant,
            images: variantImages[index]
          })),
          material: body.material || "",
          specifications: normalizeProductSpecifications(body.specifications),
          detailInfo: normalizeProductDetailInfo(body.detailInfo),
          rooms: Array.isArray(body.rooms) ? body.rooms : [],
          featured: Boolean(body.featured),
          new: Boolean(body.new)
        };
        products.unshift(product);
        writeProducts(products);
        sendJson(response, 201, product);
        return true;
      } catch (error) {
        removeUploadedImages(uploadedImagePaths);
        sendJson(response, error.statusCode || 400, { error: error.message });
        return true;
      }
    }

    const idMatch = url.pathname.match(/^\/api\/products\/([^/]+)$/);
    if (idMatch) {
      const id = decodeURIComponent(idMatch[1]);
      const products = readProducts();
      const index = products.findIndex((product) => product.id === id);
      if (index === -1) {
        sendJson(response, 404, { error: "Product not found." });
        return true;
      }

      if (method === "GET") {
        sendJson(response, 200, products[index]);
        return true;
      }

      if (method === "PUT") {
        let uploadedImagePaths = [];
        try {
          const body = await readJson(request, maxRequestSize);
          const previousProduct = products[index];
          const colorVariants = normalizeColorVariants(
            body.colorVariants === undefined ? previousProduct.colorVariants : body.colorVariants
          );
          const imagePlan = collectProductImageUploads([
            body.images === undefined ? previousProduct.images || [] : body.images,
            ...colorVariants.map((variant) => variant.images)
          ]);
          if (!imagePlan.uploadedImages.length && !imagePlan.resolve([]).some((images) => images.length)) {
            throw new Error("A product must have at least one photo.");
          }
          if (imagePlan.uploadedImages.length) {
            uploadedImagePaths = await storeImages(imagePlan.uploadedImages);
          }
          const [images, ...variantImages] = imagePlan.resolve(uploadedImagePaths);
          const updatedProduct = {
            ...previousProduct,
            ...body,
            id,
            images,
            colorVariants: colorVariants.map((variant, variantIndex) => ({
              ...variant,
              images: variantImages[variantIndex]
            }))
          };
          if (body.detailInfo !== undefined) {
            updatedProduct.detailInfo = normalizeProductDetailInfo(body.detailInfo);
          }
          if (body.specifications !== undefined) {
            updatedProduct.specifications = normalizeProductSpecifications(body.specifications);
          }
          if (body.price !== undefined) updatedProduct.price = Number(body.price);
          if (body.salePrice !== undefined) {
            updatedProduct.salePrice = body.salePrice === "" || body.salePrice == null ? null : Number(body.salePrice);
          }
          products[index] = updatedProduct;
          writeProducts(products);
          const retainedImagePaths = new Set(getProductImagePaths(updatedProduct));
          removeUploadedImages(getProductImagePaths(previousProduct)
            .filter((imagePath) => !retainedImagePaths.has(imagePath)));
          sendJson(response, 200, updatedProduct);
          return true;
        } catch (error) {
          removeUploadedImages(uploadedImagePaths);
          sendJson(response, error.statusCode || 400, { error: error.message });
          return true;
        }
      }

      if (method === "DELETE") {
        const deleted = products.splice(index, 1)[0];
        writeProducts(products);
        removeUploadedImages(getProductImagePaths(deleted));
        sendJson(response, 200, deleted);
        return true;
      }
    }
    sendJson(response, 404, { error: "API route not found." });
    return true;
  }
  return false;
}

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".otf": "font/otf",
  ".ttf": "font/ttf"
};

const server = http.createServer(async (request, response) => {
  let url;
  try {
    url = new URL(request.url, `http://${request.headers.host}`);
    if (url.pathname.startsWith("/api/")) {
      const origin = request.headers.origin;
      response.setHeader("Vary", "Origin");
      if (allowedOrigins.has(origin)) {
        response.setHeader("Access-Control-Allow-Origin", origin);
      }
      if (request.method === "OPTIONS") {
        if (!allowedOrigins.has(origin)) {
          sendJson(response, 403, { error: "Origin is not allowed." });
          return;
        }
        response.writeHead(204, {
          "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "600"
        });
        response.end();
        return;
      }
    }
    const apiResponse = await handleApi(request, response, url);
    if (apiResponse !== false) return;
  } catch (error) {
    console.error("Request failed:", error);
    if (response.headersSent) {
      response.destroy();
      return;
    }
    if (request.url.startsWith("/api/")) {
      sendJson(response, 500, { error: "Internal server error." });
    } else {
      response.writeHead(500);
      response.end("Server error");
    }
    return;
  }

  let pathname = decodeURIComponent(url.pathname);
  if (pathname === "/") pathname = "/index.html";
  const filePath = path.resolve(root, `.${pathname}`);
  if (!filePath.startsWith(root + path.sep)) {
    response.writeHead(403);
    return response.end("Forbidden");
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500);
      response.end(error.code === "ENOENT" ? "Not found" : "Server error");
      return;
    }
    response.writeHead(200, {
      "Content-Type": contentTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream"
    });
    response.end(data);
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Furniture website running at http://127.0.0.1:${port}`);
});
