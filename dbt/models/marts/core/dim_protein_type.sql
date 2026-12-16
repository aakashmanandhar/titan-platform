select
    protein_type,
    display_name,
    origin,
    is_complete_protein,
    pdcaas,
    diaas,
    -- one quality index on a 0-1 scale: prefer DIAAS (capped at 1), fall back to PDCAAS
    least(coalesce(diaas, pdcaas), 1.0) as quality_index,
    quality_source
from {{ ref('protein_types') }}
