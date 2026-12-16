-- depends_on: {{ source('bronze', 'off_protein_powders') }}
-- Every Open Food Facts powder record with parsed fields, protein-base classification and
-- data-quality flags. Downstream models decide what to keep (stg_) and what to quarantine (dq_).
with src as (
    select * from {{ bronze('off_protein_powders') }}
),

typed as (
    select
        cast(code as varchar)                                         as product_code,
        trim(product_name)                                            as product_name,
        nullif(trim(split_part(coalesce(brands, ''), ',', 1)), '')    as brand,
        lower(coalesce(ingredients_text, ''))                         as ingredients,
        coalesce(labels_tags, '')                                     as labels_tags,
        coalesce(ingredients_analysis_tags, '')                       as analysis_tags,
        coalesce(allergens_tags, '')                                  as allergens_tags,
        cast(image_front_url as varchar)                              as image_front_url,
        quantity,
        -- package size in grams: "1 kg", "2.27kg", "900 g", "5 lb"
        coalesce(
            {{ rx_num('quantity', '([0-9]+(?:[.,][0-9]+)?) *kg') }} * 1000,
            {{ rx_num('quantity', '([0-9]+(?:[.,][0-9]+)?) *(?:lbs?|pounds?)') }} * 453.592,
            {{ rx_num('quantity', '([0-9]+(?:[.,][0-9]+)?) *g') }}
        )                                                             as package_g,
        coalesce(
            try_cast(serving_quantity as double),
            {{ rx_num('serving_size', '([0-9]+(?:[.,][0-9]+)?) *g') }}
        )                                                             as serving_g,
        try_cast(energy_kcal_100g as double)                          as energy_kcal_100g,
        try_cast(protein_g_100g as double)                            as protein_g_100g,
        try_cast(carbs_g_100g as double)                              as carbs_g_100g,
        try_cast(sugars_g_100g as double)                             as sugars_g_100g,
        try_cast(fat_g_100g as double)                                as fat_g_100g,
        try_cast(salt_g_100g as double)                               as salt_g_100g,
        cast(_ingested_at as varchar)                                 as ingested_at
    from src
    where code is not null
),

classified as (
    select
        *,
        {{ rx('ingredients', 'whey[^,]*isolat') }}                    as has_whey_isolate,
        {{ rx('ingredients', 'whey') }}                               as has_whey,
        {{ rx('ingredients', 'casein|caseinat') }}                    as has_casein,
        {{ rx('ingredients', 'milk protein') }}                       as has_milk_protein,
        {{ rx('ingredients', 'egg') }}                                as has_egg,
        {{ rx('ingredients', 'beef protein') }}                       as has_beef,
        {{ rx('ingredients', '(^|[^a-z])soy|soja') }}                        as has_soy,
        {{ rx('ingredients', '(^|[^a-z])pea([^a-z]|$)|erbsen') }}       as has_pea,
        {{ rx('ingredients', 'rice protein|reisprotein') }}           as has_rice,
        {{ rx('ingredients', 'hemp|hanf') }}                          as has_hemp
    from typed
),

final as (
    select
        *,
        case
            when (cast(has_whey as int) + cast(has_casein as int) + cast(has_milk_protein as int)
                  + cast(has_egg as int) + cast(has_beef as int)) > 0
             and (cast(has_soy as int) + cast(has_pea as int) + cast(has_rice as int) + cast(has_hemp as int)) > 0
                then 'mixed_blend'
            when (cast(has_soy as int) + cast(has_pea as int) + cast(has_rice as int) + cast(has_hemp as int)) > 1
                then 'plant_blend'
            when (cast(has_whey as int) + cast(has_casein as int) + cast(has_milk_protein as int)) > 1
                 and not has_whey_isolate
                then 'dairy_blend'
            when has_whey_isolate then 'whey_isolate'
            when has_whey then 'whey_concentrate'
            when has_casein then 'casein'
            when has_milk_protein then 'milk_protein'
            when has_egg then 'egg'
            when has_beef then 'beef'
            when has_soy then 'soy'
            when has_pea then 'pea'
            when has_rice then 'rice'
            when has_hemp then 'hemp'
            else 'unknown'
        end                                                           as protein_type,
        ({{ has_tag('labels_tags', 'en:vegan') }}
            or {{ has_tag('analysis_tags', 'en:vegan') }})            as is_vegan,
        (labels_tags like '%informed-sport%')                         as label_claims_informed_sport,
        (labels_tags like '%informed-choice%')                        as label_claims_informed_choice,
        (labels_tags like '%nsf%')                                    as label_claims_nsf_sport,
        row_number() over (partition by product_code order by ingested_at desc) as _rn
    from classified
)

select
    product_code,
    product_name,
    brand,
    ingredients,
    image_front_url,
    quantity,
    -- field-level rules: an implausible value is nulled, the product is kept
    case when package_g between 10 and 10000 then package_g end                 as package_g,
    case when serving_g between 1 and 200 then serving_g end                     as serving_g,
    case when energy_kcal_100g between 0 and 900 then energy_kcal_100g end       as energy_kcal_100g,
    protein_g_100g,
    case when carbs_g_100g between 0 and 100 then carbs_g_100g end               as carbs_g_100g,
    case when sugars_g_100g between 0 and 100 then sugars_g_100g end             as sugars_g_100g,
    case when fat_g_100g between 0 and 100 then fat_g_100g end                   as fat_g_100g,
    case when salt_g_100g between 0 and 100 then salt_g_100g end                 as salt_g_100g,
    protein_type,
    is_vegan,
    label_claims_informed_sport,
    label_claims_informed_choice,
    label_claims_nsf_sport,
    ingested_at,
    -- data-quality flags
    (package_g is not null and package_g not between 10 and 10000)              as dq_package_nulled,
    (serving_g is not null and serving_g not between 1 and 200)                  as dq_serving_nulled,
    (energy_kcal_100g is not null and energy_kcal_100g not between 0 and 900)    as dq_energy_nulled,
    -- record-level rules: the product is quarantined
    (product_name is null or length(product_name) <= 1)                          as dq_missing_name,
    (protein_g_100g is null
        or protein_g_100g not between {{ var('min_powder_protein_g_100g') }} and {{ var('max_protein_g_100g') }})
                                                                                 as dq_protein_out_of_range,
    (coalesce(protein_g_100g, 0) + coalesce(case when carbs_g_100g between 0 and 100 then carbs_g_100g end, 0)
        + coalesce(case when fat_g_100g between 0 and 100 then fat_g_100g end, 0) > 105)
                                                                                 as dq_macros_implausible,
    (_rn > 1)                                                                    as dq_duplicate
from final
