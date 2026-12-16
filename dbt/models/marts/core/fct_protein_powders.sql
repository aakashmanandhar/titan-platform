{{ config(contract={"enforced": true}) }}

-- Grain: one row per protein-powder product (latest snapshot).
-- Titan Score (0-100) is fully transparent; the weights are documented in _gold.yml.
with p as (
    select * from {{ ref('stg_off_protein_powders') }}
),

price as (
    select * from {{ ref('stg_off_prices') }}
),

flags as (
    select
        p.product_code,
        max(case when f.flag_code = 'amino_spiking' then 1 else 0 end) = 1        as flag_amino_spiking,
        max(case when f.flag_code = 'added_sugar' then 1 else 0 end) = 1          as flag_added_sugar,
        max(case when f.flag_code = 'artificial_sweetener' then 1 else 0 end) = 1 as flag_artificial_sweetener,
        max(case when f.flag_code = 'thickeners' then 1 else 0 end) = 1           as flag_thickeners
    from p
    left join {{ ref('ingredient_flags') }} f
      on {% if target.type == 'duckdb' %}regexp_matches(p.ingredients, f.pattern){% else %}p.ingredients rlike f.pattern{% endif %}
    group by p.product_code
),

registry as (
    -- curated, manually verified certifications (see seeds/certification_registry.csv)
    select
        p.product_code,
        min(r.program_code) as verified_program
    from p
    join {{ ref('certification_registry') }} r
      on lower(p.brand) = lower(r.brand)
     and lower(p.product_name) like '%' || lower(r.product_match) || '%'
    group by p.product_code
),

joined as (
    select
        p.*,
        t.quality_index,
        t.is_complete_protein,
        price.price                                                      as price_eur,
        price.price_date,
        f.flag_amino_spiking,
        f.flag_added_sugar,
        f.flag_artificial_sweetener,
        f.flag_thickeners,
        r.verified_program,
        case
            when r.verified_program is not null then 'verified'
            when p.label_claims_informed_sport or p.label_claims_nsf_sport
              or p.label_claims_informed_choice then 'label_claimed'
            else 'none'
        end                                                              as certification_status,
        case
            when r.verified_program is not null then r.verified_program
            when p.label_claims_nsf_sport then 'nsf_certified_for_sport'
            when p.label_claims_informed_sport then 'informed_sport'
            when p.label_claims_informed_choice then 'informed_choice'
        end                                                              as certification_program
    from p
    left join {{ ref('dim_protein_type') }} t on p.protein_type = t.protein_type
    left join price on p.product_code = price.product_code
    left join flags f on p.product_code = f.product_code
    left join registry r on p.product_code = r.product_code
),

scored as (
    select
        *,
        -- component scores (each 0..1)
        least(greatest((protein_g_100g - 50) / 40.0, 0), 1)                       as s_protein_density,
        coalesce(quality_index, 0.6)                                               as s_protein_quality,
        1 - least(coalesce(sugars_g_100g, 5) / 10.0, 1)                            as s_low_sugar,
        case certification_status when 'verified' then 1.0 when 'label_claimed' then 0.5 else 0 end
                                                                                   as s_certification,
        case when coalesce(flag_amino_spiking, false) and coalesce(quality_index, 0.6) < 0.9
             then 1 else 0 end                                                     as penalty_spiking
    from joined
)

select
    product_code,
    {{ brand_key("brand") }}                                           as brand_key,
    product_name,
    brand,
    protein_type,
    protein_type_source,
    image_front_url,
    package_g,
    serving_g,
    energy_kcal_100g,
    protein_g_100g,
    carbs_g_100g,
    sugars_g_100g,
    fat_g_100g,
    salt_g_100g,
    round(serving_g * protein_g_100g / 100.0, 1)                       as protein_g_per_serving,
    round(energy_kcal_100g / nullif(protein_g_100g, 0) * 25, 0)        as kcal_per_25g_protein,
    price_eur,
    price_date,
    round(price_eur / nullif(package_g * protein_g_100g / 100.0, 0) * 25, 2) as cost_per_25g_protein_eur,
    is_vegan,
    is_complete_protein,
    quality_index,
    certification_status,
    certification_program,
    coalesce(flag_amino_spiking, false)                                 as flag_amino_spiking,
    coalesce(flag_added_sugar, false)                                   as flag_added_sugar,
    coalesce(flag_artificial_sweetener, false)                          as flag_artificial_sweetener,
    coalesce(flag_thickeners, false)                                    as flag_thickeners,
    cast(round(s_protein_density, 3) as double)  as score_protein_density,
    cast(round(s_protein_quality, 3) as double)  as score_protein_quality,
    cast(round(s_low_sugar, 3) as double)  as score_low_sugar,
    cast(round(s_certification, 3) as double)  as score_certification,
    cast(round(greatest(
        100 * (0.35 * s_protein_density + 0.25 * s_protein_quality
               + 0.15 * s_low_sugar + 0.25 * s_certification)
        - 15 * penalty_spiking, 0)) as int)                             as titan_score,
    ingested_at
from scored
