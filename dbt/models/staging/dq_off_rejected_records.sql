-- Quarantine: Open Food Facts records excluded from the scorecard, with the reason. Duplicates
-- (older versions of the same barcode) are not listed. Audited in the data-quality summary.
select
    product_code,
    product_name,
    brand,
    protein_g_100g,
    carbs_g_100g,
    fat_g_100g,
    case
        when dq_missing_name then 'missing_name'
        when dq_protein_out_of_range then 'protein_out_of_range'
        when dq_macros_implausible then 'macros_over_105g_per_100g'
    end as rejection_reason,
    ingested_at
from {{ ref('int_off_protein_powders_checked') }}
where not dq_duplicate
  and (dq_missing_name or dq_protein_out_of_range or dq_macros_implausible)
