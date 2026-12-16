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

matchable as (
    -- Emulsifiers (lecithin) and allergen-trace statements name soy/egg/milk without them being a
    -- protein source, so they are removed before classification. The stored ingredients are untouched.
    select
        *,
        {{ rx_replace_all(
              rx_replace_all('ingredients',
                  '(may contain|can contain|kann spuren|peut contenir|puede contener|pu[oò] contenere|kan sporen|traces? of|spuren von).*$',
                  ''),
              '[a-zäöüéè]*[ -]?l[eé]cith?in[a-z]*', ' ') }} as ingredients_for_matching
    from typed
),

classified as (
    select
        *,
        {{ protein_signals('ingredients_for_matching', 'ing_') }},
        {{ protein_signals('product_name', 'nm_') }},
        {{ rx('product_name', 'vegan|plant|v[eé]g[eé]tal|pflanzlich') }} as nm_plant
    from matchable
),

typed_protein as (
    select
        *,
        {{ protein_type_case('ing_') }} as ing_type,
        {{ protein_type_case('nm_') }}  as nm_type
    from classified
),

final as (
    select
        *,
        case
            when ing_type <> 'unknown' then ing_type
            when nm_type <> 'unknown' then nm_type
            when nm_plant then 'plant_blend'
            else 'unknown'
        end                                                           as protein_type,
        case
            when ing_type <> 'unknown' then 'ingredients'
            when nm_type <> 'unknown' or nm_plant then 'product_name'
            else 'none'
        end                                                           as protein_type_source,
        ({{ has_tag('labels_tags', 'en:vegan') }}
            or {{ has_tag('analysis_tags', 'en:vegan') }})            as is_vegan,
        (labels_tags like '%informed-sport%')                         as label_claims_informed_sport,
        (labels_tags like '%informed-choice%')                        as label_claims_informed_choice,
        (labels_tags like '%nsf%')                                    as label_claims_nsf_sport,
        row_number() over (partition by product_code order by ingested_at desc) as _rn
    from typed_protein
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
    protein_type_source,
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
