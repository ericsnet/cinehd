import fs from "node:fs";

const PRODUCTS_FILE =
  process.env.PROXYHD_SHOP_PRODUCTS_FILE || "/srv/webproxy-data/data/shop-products.json";

interface ShopProduct {
  id?: string;
  token?: string;
  title?: string;
  category?: string;
  movieIndividual?: boolean;
  active?: boolean;
}

export function movieIndividualToken(): string | null {
  try {
    if (!fs.existsSync(PRODUCTS_FILE)) return null;
    const parsed = JSON.parse(fs.readFileSync(PRODUCTS_FILE, "utf8")) as {
      products?: ShopProduct[];
    };
    const product = (parsed.products || []).find(
      (item) =>
        item.movieIndividual === true &&
        item.category === "peliculas" &&
        item.active !== false,
    );
    return product ? product.token || product.id || null : null;
  } catch {
    return null;
  }
}

export function buyMovieUrl(slug: string, title: string): string {
  const token = movieIndividualToken();
  const query = new URLSearchParams({ movie: slug, title }).toString();
  if (!token) return `/shop/peliculas?${query}`;
  return `/shop/peliculas/${encodeURIComponent(token)}?${query}`;
}
