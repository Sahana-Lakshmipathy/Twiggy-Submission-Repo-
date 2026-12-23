const photos = import.meta.glob<string>("./assets/food/*.webp", { eager: true, query: "?url", import: "default" });

/** What a restaurant of each cuisine is pictured with. Vegetarian where it can be, since every diet sees these. */
const CUISINE_DISHES: Record<string, string[]> = {
  Biryani: ["Veg Dum Biryani", "Paneer Biryani"],
  Chinese: ["Veg Hakka Noodles", "Chilli Paneer", "Veg Manchurian"],
  Desserts: ["Gulab Jamun", "Rasmalai", "Fruit Custard"],
  Healthy: ["Quinoa Salad", "Sprouts Chaat", "Millet Khichdi"],
  "North Indian": ["Chole Bhature", "Paneer Butter Masala", "Dal Makhani", "Aloo Paratha"],
  Seafood: ["Prawn Curry", "Fish Fry", "Crab Masala"],
  "South Indian": ["Masala Dosa", "Idli Sambar", "Medu Vada", "Lemon Rice"],
  "Street Food": ["Pani Puri", "Pav Bhaji", "Vada Pav", "Bhel Puri"],
};

/** "Masala Dosa (Large)" and "Masala Dosa" share masala-dosa.webp. */
export function dishPhoto(name: string): string | undefined {
  const slug = name
    .replace(/ \((Combo|Large|Regular|Special)\)$/, "")
    .toLowerCase()
    .replace(/[^a-z]+/g, "-")
    .replace(/-$/, "");
  return photos[`./assets/food/${slug}.webp`];
}

/** One of the cuisine's photos, always the same one for the same restaurant. */
export function cuisinePhoto(cuisine: string, restaurantId = "0"): string | undefined {
  const dishes = CUISINE_DISHES[cuisine] ?? [];
  const dish = dishes[Number(restaurantId.replace(/\D/g, "")) % dishes.length];
  return dish && dishPhoto(dish);
}
