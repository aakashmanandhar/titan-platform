-- Whole-food protein sources ranked by protein density per calorie, for the diet planner and the
-- "food vs powder" comparison.
select
    fdc_id,
    food_name,
    food_category,
    energy_kcal_100g,
    protein_g_100g,
    fat_g_100g,
    carbs_g_100g,
    leucine_g_100g,
    round(protein_g_100g / nullif(energy_kcal_100g, 0) * 100, 2)   as protein_g_per_100kcal,
    round(100.0 * protein_g_100g * 4 / nullif(energy_kcal_100g, 0), 1) as pct_kcal_from_protein,
    case
        when {{ rx('food_category', 'legume|nut|seed|vegetable|fruit|cereal|grain|spice') }} then 'plant'
        else 'animal'
    end                                                             as origin,
    (protein_g_100g >= 10)                                          as is_protein_rich
from {{ ref('stg_usda_foods') }}
