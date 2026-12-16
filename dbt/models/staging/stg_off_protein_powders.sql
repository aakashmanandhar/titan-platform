-- Clean protein-powder products: one row per barcode, only records that pass every
-- record-level data-quality rule (see int_off_protein_powders_checked and dq_off_rejected_records).
{{ config(contract={"enforced": true}) }}

select
    product_code, product_name, brand, ingredients, image_front_url, quantity, package_g, serving_g,
    energy_kcal_100g, protein_g_100g, carbs_g_100g, sugars_g_100g, fat_g_100g, salt_g_100g,
    protein_type, protein_type_source, is_vegan, label_claims_informed_sport, label_claims_informed_choice,
    label_claims_nsf_sport, ingested_at
from {{ ref('int_off_protein_powders_checked') }}
where not (dq_missing_name or dq_protein_out_of_range or dq_macros_implausible or dq_duplicate)
