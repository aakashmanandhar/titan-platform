export const eur = (v: number | null | undefined) => (v == null ? "n/a" : `€${v.toFixed(2)}`);
export const num = (v: number | null | undefined, d = 0) => (v == null ? "n/a" : v.toFixed(d));
export const titleCase = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
export const PROTEIN_LABEL: Record<string, string> = {
  whey_isolate: "Whey isolate", whey_concentrate: "Whey concentrate", casein: "Casein", milk_protein: "Milk protein",
  egg: "Egg white", beef: "Beef", soy: "Soy", pea: "Pea", rice: "Rice", hemp: "Hemp", plant_blend: "Plant blend",
  dairy_blend: "Dairy blend", mixed_blend: "Mixed blend", collagen: "Collagen", unknown: "Unknown",
};
export const CERT_LABEL = { verified: "Verified", label_claimed: "Label claim", none: "Not certified" } as const;
