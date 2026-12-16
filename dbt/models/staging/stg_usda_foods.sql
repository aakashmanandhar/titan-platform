-- depends_on: {{ source('bronze', 'usda_foods') }}
with src as (select * from {{ bronze('usda_foods') }})

select
    cast(fdc_id as bigint)                       as fdc_id,
    trim(description)                            as food_name,
    data_type,
    coalesce(food_category, 'Uncategorised')     as food_category,
    try_cast(energy_kcal_100g as double)         as energy_kcal_100g,
    try_cast(protein_g_100g as double)           as protein_g_100g,
    try_cast(fat_g_100g as double)               as fat_g_100g,
    try_cast(carbs_g_100g as double)             as carbs_g_100g,
    try_cast(fiber_g_100g as double)             as fiber_g_100g,
    try_cast(leucine_g_100g as double)           as leucine_g_100g
from src
where try_cast(protein_g_100g as double) between 0 and {{ var('max_protein_g_100g') }}
  and try_cast(energy_kcal_100g as double) > 0
