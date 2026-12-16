-- Market overview for the dashboard: one row per protein type.
select
    f.protein_type,
    t.display_name,
    count(*)                                                           as products,
    round(avg(f.titan_score), 1)                                       as avg_titan_score,
    round(avg(f.protein_g_100g), 1)                                    as avg_protein_g_100g,
    round(avg(f.sugars_g_100g), 1)                                     as avg_sugars_g_100g,
    round(avg(f.cost_per_25g_protein_eur), 2)                          as avg_cost_per_25g_protein_eur,
    round(100.0 * avg(case when f.certification_status <> 'none' then 1 else 0 end), 1) as pct_certified,
    round(100.0 * avg(case when f.flag_amino_spiking then 1 else 0 end), 1)              as pct_spiking_flag
from {{ ref('fct_protein_powders') }} f
left join {{ ref('dim_protein_type') }} t on f.protein_type = t.protein_type
group by 1, 2
