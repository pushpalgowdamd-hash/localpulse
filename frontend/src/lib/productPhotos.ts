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
  { keywords: ["milk", "haalu", "halu", "doodh", "dood"], src: "/products/milk.jpg" },
  { keywords: ["curd", "mosaru", "musuru", "dahi", "yogurt"], src: "/products/curd.jpg" },
  { keywords: ["atta", "flour", "wheat", "hittu"], src: "/products/atta.jpg" },
  { keywords: ["egg", "motte", "anda"], src: "/products/eggs.jpg" },
  { keywords: ["puff", "pastry"], src: "/products/veg-puff.jpg" },
  { keywords: ["honey cake", "cake"], src: "/products/honey-cake.jpg" },
  { keywords: ["sugar", "sakkare", "cheeni"], src: "/products/sugar.jpg" },
  { keywords: ["rice", "akki", "chawal"], src: "/products/rice.jpg" },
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

export function resolveProductImage(product: {
  name: string;
  image_url?: string | null;
}): string | null {
  const uploaded = (product.image_url || "").trim();
  if (uploaded) return uploaded;
  return getProductPhoto(product.name);
}

export function getCategoryBackdrop(category: string): string {
  const lower = (category || "").toLowerCase();
  if (lower.includes("sweet")) return "/products/hot-jalebi.jpg";
  if (lower.includes("veg")) return "/products/fresh-tomato.jpg";
  if (lower.includes("baker")) return "/products/milk-bread.jpg";
  if (lower.includes("chat") || lower.includes("snack")) return "/products/pani-puri.jpg";
  if (lower.includes("fancy") || lower.includes("general")) return "/products/bangles-pack.jpg";
  if (lower.includes("dairy")) return "/products/milk.jpg";
  if (lower.includes("kirana") || lower.includes("grocery")) return "/products/rice.jpg";
  return "/products/atta.jpg";
}

export function getCategoryTint(category: string): {
  bg: string;
  text: string;
  gradient: string;
} {
  const lower = (category || "").toLowerCase();
  if (lower.includes("sweet"))
    return {
      bg: "bg-[#10B981]",
      text: "text-[#0F172A]",
      gradient: "bg-gradient-to-br from-[#EFF6FF] via-[#FDE68A] to-[#F8FAFC]",
    };
  if (lower.includes("veg"))
    return {
      bg: "bg-[#10B981]",
      text: "text-[#0F172A]",
      gradient: "bg-gradient-to-br from-[#10B981] via-[#6EE7B7] to-[#ECFDF5]",
    };
  if (lower.includes("baker"))
    return {
      bg: "bg-[#FB923C]",
      text: "text-[#0F172A]",
      gradient: "bg-gradient-to-br from-[#FB923C] via-[#FDBA74] to-[#FFF7ED]",
    };
  if (lower.includes("chat") || lower.includes("snack"))
    return {
      bg: "bg-[#E11D48]",
      text: "text-white",
      gradient: "bg-gradient-to-br from-[#E11D48] via-[#FCA5A5] to-[#FFF1F2]",
    };
  if (lower.includes("fancy") || lower.includes("general"))
    return {
      bg: "bg-[#EC4899]",
      text: "text-white",
      gradient: "bg-gradient-to-br from-[#EC4899] via-[#F9A8D4] to-[#FDF2F8]",
    };
  if (lower.includes("dairy"))
    return {
      bg: "bg-[#059669]",
      text: "text-white",
      gradient: "bg-gradient-to-br from-[#059669] via-[#93C5FD] to-[#EFF6FF]",
    };
  return {
    bg: "bg-[#10B981]",
    text: "text-[#0F172A]",
    gradient: "bg-gradient-to-br from-[#EFF6FF] via-[#FDE68A] to-[#F8FAFC]",
  };
}
