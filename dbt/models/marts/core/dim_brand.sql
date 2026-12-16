select
    {{ dbt.hash("lower(brand)") }}            as brand_key,
    brand                                     as brand_name,
    count(*)                                  as product_count
from {{ ref('stg_off_protein_powders') }}
where brand is not null
group by 1, 2
