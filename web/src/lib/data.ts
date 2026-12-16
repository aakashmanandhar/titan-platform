import { useEffect, useState } from "react";

const BASE = `${import.meta.env.BASE_URL}data/`;
const cache = new Map<string, Promise<unknown>>();

export function loadSnapshot<T>(name: string): Promise<T> {
  if (!cache.has(name)) {
    cache.set(
      name,
      fetch(BASE + name, { cache: "no-cache" }).then((r) => {
        if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
        return r.json();
      }),
    );
  }
  return cache.get(name) as Promise<T>;
}

export function useSnapshot<T>(name: string) {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  useEffect(() => {
    let alive = true;
    loadSnapshot<T>(name)
      .then((data) => alive && setState({ data, loading: false }))
      .catch(() => alive && setState({ error: "unavailable", loading: false }));
    return () => {
      alive = false;
    };
  }, [name]);
  return state;
}

export interface Powder {
  product_code: string;
  product_name: string;
  brand: string | null;
  protein_type: string;
  image_front_url: string | null;
  package_g: number | null;
  serving_g: number | null;
  energy_kcal_100g: number | null;
  protein_g_100g: number;
  carbs_g_100g: number | null;
  sugars_g_100g: number | null;
  fat_g_100g: number | null;
  protein_g_per_serving: number | null;
  kcal_per_25g_protein: number | null;
  price_eur: number | null;
  cost_per_25g_protein_eur: number | null;
  is_vegan: boolean | null;
  quality_index: number | null;
  certification_status: "verified" | "label_claimed" | "none";
  certification_program: string | null;
  flag_amino_spiking: boolean;
  flag_added_sugar: boolean;
  flag_artificial_sweetener: boolean;
  flag_thickeners: boolean;
  score_protein_density: number;
  score_protein_quality: number;
  score_low_sugar: number;
  score_certification: number;
  titan_score: number;
  alternatives: { product_code: string; titan_score: number; cost_per_25g_protein_eur: number | null; better_score: boolean }[];
}

export interface ProteinType { protein_type: string; display_name: string; origin: string; pdcaas: number | null; diaas: number | null; quality_source: string }
export interface Certification { program_code: string; program_name: string; operator: string; scope: string; lot_lookup_url: string }
export interface Food { fdc_id: number; food_name: string; food_category: string; energy_kcal_100g: number; protein_g_100g: number; fat_g_100g: number | null; carbs_g_100g: number | null; protein_g_per_100kcal: number; origin: "plant" | "animal" }
export interface Exercise { exercise_id: number; exercise_name: string; category: string; equipment: string; primary_muscles: string; secondary_muscles: string; is_bodyweight: boolean; is_cardio: boolean; image_url: string | null }
export interface MarketRow { protein_type: string; display_name: string; products: number; avg_titan_score: number; avg_cost_per_25g_protein_eur: number | null; pct_certified: number }
export interface Flag { flag_code: string; severity: string; explanation: string }
export interface Meta { generated_at: string; files: Record<string, number>; sources: string[] }
