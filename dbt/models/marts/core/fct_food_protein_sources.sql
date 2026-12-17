-- Whole-food protein sources ranked by protein density per calorie, for the diet planner and the
-- "food vs powder" comparison. food_group comes from the USDA name (macros/food_groups.sql).
with classified as (
    select
        *,
        {{ food_group('food_name', 'food_category') }} as food_group
    from {{ ref('stg_usda_foods') }}
)

select
    fdc_id,
    food_name,
    food_category,
    food_group,
    energy_kcal_100g,
    protein_g_100g,
    fat_g_100g,
    carbs_g_100g,
    leucine_g_100g,
    round(protein_g_100g / nullif(energy_kcal_100g, 0) * 100, 2)        as protein_g_per_100kcal,
    round(100.0 * protein_g_100g * 4 / nullif(energy_kcal_100g, 0), 1)  as pct_kcal_from_protein,
    case
        when food_group in ('legume_soy', 'nut_seed', 'grain', 'vegetable', 'fruit') then 'plant'
        when food_group in ('meat', 'poultry', 'fish_seafood', 'dairy', 'egg') then 'animal'
        else 'mixed'
    end                                                                  as origin,
    (food_group in ('dairy', 'egg'))                                     as is_vegetarian_animal,
    (protein_g_100g >= 10)                                               as is_protein_rich,
    -- everyday ingredients the meal planner may suggest: cooked meat and fish, no exotic game, no powders
    (
        food_group in ('meat', 'poultry', 'fish_seafood', 'dairy', 'egg', 'legume_soy', 'nut_seed', 'grain')
        and lower(food_name) not like '%alaska native%'
        and lower(food_name) not like '%powder%'
        and lower(food_name) not like '%isolate%'
        and lower(food_name) not like '%dried%'
        and lower(food_name) not like '%dehydrated%'
        and lower(food_name) not like '%babyfood%'
        and lower(food_name) not like '%flour%'
        and lower(food_name) not like '%defatted%'
        and lower(food_name) not like '%concentrate%'
        and lower(food_name) not like '%meal, %'
        and lower(trim(split_part(food_name, ',', 1))) not in
            ('seal', 'whale', 'walrus', 'sea lion', 'caribou', 'elk', 'emu', 'ostrich', 'squab', 'game meat', 'pate')
        and (
            food_group not in ('meat', 'poultry', 'fish_seafood')
            or {{ rx('lower(food_name)', 'cooked|roasted|grilled|broiled|baked|braised|canned|smoked') }}
        )
    )                                                                    as is_meal_friendly
from classified
