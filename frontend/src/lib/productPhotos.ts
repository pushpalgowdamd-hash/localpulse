const PHOTO_MAP: { keywords: string[]; src: string }[] = [
  { keywords: ["jalebi"], src: "/products/hot-jalebi.jpg" },
  { keywords: ["kaju", "katli", "barfi"], src: "/products/kaju-katli.jpg" },
  { keywords: ["mysore pak", "mysore"], src: "/products/mysore-pak.jpg" },
  { keywords: ["tomato"], src: "/products/fresh-tomato.jpg" },
  { keywords: ["onion"], src: "/products/onion.jpg" },
  { keywords: ["coriander", "cilantro", "dhania", "kothambari"], src: "/products/coriander.jpg" },
  { keywords: ["hair", "clip", "scrunchie", "accessor"], src: "/products/hair-accessories.jpg" },
  { keywords: ["bangle"], src: "/products/bangles-pack.jpg" },
  { keywords: ["notebook", "pen", "stationery"], src: "/products/notebook-pen.jpg" },
  { keywords: ["masala puri"], src: "/products/masala-puri.jpg" },
  { keywords: ["pani puri", "golgappa"], src: "/products/pani-puri.jpg" },
  { keywords: ["samosa"], src: "/products/samosa.png" },
  { keywords: ["bread"], src: "/products/milk-bread.jpg" },
  { keywords: ["milk", "haalu", "doodh"], src: "/products/milk.jpg" },
  { keywords: ["curd", "mosaru", "dahi", "yogurt"], src: "/products/curd.jpg" },
  { keywords: ["atta", "flour", "wheat"], src: "/products/atta.jpg" },
  { keywords: ["egg", "motte", "anda"], src: "/products/eggs.jpg" },
  { keywords: ["puff", "pastry"], src: "/products/veg-puff.jpg" },
  { keywords: ["honey cake", "cake"], src: "/products/honey-cake.jpg" },
];

export function getProductPhoto(name: string): string | null {
  const lower = (name || "").toLowerCase();
  for (const entry of PHOTO_MAP) {
    if (entry.keywords.some((kw) => lower.includes(kw))) {
      return entry.src;
    }
  }
  return null;
}

export function getCategoryTint(category: string): {
  bg: string;
  text: string;
} {
  const lower = (category || "").toLowerCase();
  if (lower.includes("sweet")) return { bg: "bg-[#FFCC29]", text: "text-[#18132B]" };
  if (lower.includes("veg")) return { bg: "bg-[#10B981]", text: "text-[#18132B]" };
  if (lower.includes("baker")) return { bg: "bg-[#FB923C]", text: "text-[#18132B]" };
  if (lower.includes("chat") || lower.includes("snack"))
    return { bg: "bg-[#FF5A36]", text: "text-white" };
  if (lower.includes("fancy") || lower.includes("general"))
    return { bg: "bg-[#EC4899]", text: "text-white" };
  if (lower.includes("dairy")) return { bg: "bg-[#2B50EC]", text: "text-white" };
  return { bg: "bg-[#18132B]", text: "text-white" };
}
