-- One-row data-quality summary for the Open Food Facts powder feed (shown on the About page).
select
    count(*) filter (where not dq_duplicate)                                             as records,
    count(*) filter (where not dq_duplicate and not (dq_missing_name or dq_protein_out_of_range
                                                     or dq_macros_implausible))          as accepted,
    count(*) filter (where not dq_duplicate and dq_protein_out_of_range)                 as rejected_protein_range,
    count(*) filter (where not dq_duplicate and dq_macros_implausible
                     and not dq_protein_out_of_range)                                    as rejected_macros,
    count(*) filter (where not dq_duplicate and dq_missing_name)                         as rejected_missing_name,
    count(*) filter (where dq_duplicate)                                                 as duplicate_versions,
    count(*) filter (where not dq_duplicate and dq_energy_nulled)                        as energy_values_nulled,
    count(*) filter (where not dq_duplicate and dq_package_nulled)                       as package_sizes_nulled,
    count(*) filter (where not dq_duplicate and dq_serving_nulled)                       as serving_sizes_nulled
from {{ ref('int_off_protein_powders_checked') }}
