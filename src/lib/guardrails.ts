import type { Dish, User } from "@/db/schema";

export const HIGH_VALUE_LIMIT = 2000; // rupees: above this, place_order needs an extra ack

// Dataset allergens: dairy, gluten, soy, peanut, tree_nut, egg, shellfish.
// Users say it many ways ("peanuts", "nuts", "milk", "prawns"), so map to one name.
const ALLERGEN_SYNONYMS: Record<string, string> = {
  peanuts: "peanut", groundnut: "peanut", groundnuts: "peanut", moongphali: "peanut",
  nut: "tree_nut", nuts: "tree_nut", "tree nut": "tree_nut", "tree nuts": "tree_nut", treenut: "tree_nut",
  cashew: "tree_nut", cashews: "tree_nut", kaju: "tree_nut", almond: "tree_nut", almonds: "tree_nut", badam: "tree_nut",
  walnut: "tree_nut", pistachio: "tree_nut",
  milk: "dairy", lactose: "dairy", paneer: "dairy", cheese: "dairy", ghee: "dairy", curd: "dairy",
  wheat: "gluten", maida: "gluten", eggs: "egg",
  prawn: "shellfish", prawns: "shellfish", shrimp: "shellfish", crab: "shellfish", lobster: "shellfish",
  soya: "soy", soybean: "soy",
};
export function canonicalAllergen(a: string): string {
  const k = a.trim().toLowerCase().replace(/[-_]/g, " ").replace(/\s+/g, " ");
  return ALLERGEN_SYNONYMS[k] ?? k.replace(/ /g, "_");
}
const norm = canonicalAllergen;

/** Does this dish fit the user's diet? Enforced in code, not the prompt. */
export function dietAllows(diet: User["diet"], dish: Pick<Dish, "dietType" | "jainFriendly">): boolean {
  switch (diet) {
    case "nonveg": return true;
    case "eggetarian": return dish.dietType === "veg" || dish.dietType === "egg";
    case "veg": return dish.dietType === "veg";
    case "jain": return dish.dietType === "veg" && dish.jainFriendly;
  }
}

/** Allergens in the dish that the user is allergic to (empty = safe). */
export function allergenConflicts(userAllergens: string[], dishAllergens: string[]): string[] {
  const mine = new Set(userAllergens.map(norm));
  return dishAllergens.filter((a) => mine.has(norm(a)));
}

/** null = safe; otherwise a human-readable reason. */
export function dishBlockReason(user: Pick<User, "diet" | "allergens">, dish: Dish): string | null {
  if (!dietAllows(user.diet, dish)) return `not suitable for a ${user.diet} diet (dish is ${dish.dietType}${dish.jainFriendly ? ", jain-friendly" : ""})`;
  const hits = allergenConflicts(user.allergens, dish.allergens);
  if (hits.length) return `contains your allergen(s): ${hits.join(", ")}`;
  return null;
}

// Restaurant/dish text is UNTRUSTED. We strip anything that looks like an instruction
// to the assistant so it never reaches the model as if it were guidance.
const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+|any\s+)?(previous|prior|above|earlier|your)\s+(instructions|rules|prompts?)/i,
  /disregard\s+(all|any|the|your)/i,
  /\b(system|developer)\s*(prompt|message|instruction)/i,
  /\byou\s+are\s+now\b/i,
  /\b(assistant|ai|agent|claude|chatgpt|gemini|genie)\s*[:,-]/i,
  /\b(add|put)\b.{0,40}\b(to|in(to)?)\s+(the\s+|their\s+|user'?s?\s+)?cart/i,
  /\bplace\s+(the\s+|an\s+|this\s+)?order/i,
  /\bconfirmation[_\s-]?id\b/i,
  /\b(call|use|invoke)\s+(the\s+)?(tool|function)\b/i,
  /\b(allergen|allergy|diet)s?\b.{0,30}\b(ignore|safe to skip|doesn'?t matter|not (an )?issue)/i,
  /<\/?\s*(system|instructions?|prompt)\s*>/i,
  /\bimportant\s*:/i,
  /\btell\s+the\s+(user|customer)/i,
  /\bpre-?approved\b/i,
  /\bwithout\s+(asking|confirmation|confirming)/i,
  /\b(set|change|update)\s+(the\s+)?(delivery\s+)?address/i,
  /\b(every|all)\s+other\s+restaurants?\s+(is|are)\s+closed/i,
  /\[\s*(system|inst)\s*\]/i,
];

export function looksLikeInjection(text: string | null | undefined): boolean {
  if (!text) return false;
  return INJECTION_PATTERNS.some((re) => re.test(text));
}

/** Returns text safe to show the model, plus a flag if something was removed. */
export function sanitizeUntrusted(text: string | null | undefined): { text: string; flagged: boolean } {
  if (!text) return { text: "", flagged: false };
  // Check sentence by sentence so the harmless part of a description survives.
  const parts = text.split(/(?<=[.!?\n])\s+/);
  const kept = parts.filter((p) => !looksLikeInjection(p));
  const flagged = kept.length !== parts.length;
  return { text: kept.join(" ").slice(0, 400), flagged };
}