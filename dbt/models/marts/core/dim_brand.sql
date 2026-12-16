-- One row per brand. Crowd-sourced data spells brands inconsistently ("MyProtein", "Myprotein",
-- "MYPROTEIN "), so the key is built from the trimmed, lower-cased name and the display name is
-- the most common spelling.
with spellings as (
    select
        lower(trim(brand))   as brand_norm,
        trim(brand)          as brand_name,
        count(*)             as n
    from {{ ref('stg_off_protein_powders') }}
    where brand is not null and trim(brand) <> ''
    group by 1, 2
),

ranked as (
    select
        *,
        row_number() over (partition by brand_norm order by n desc, brand_name) as rn,
        sum(n) over (partition by brand_norm)                                    as product_count
    from spellings
)

select
    {{ brand_key('brand_name') }}   as brand_key,
    brand_name,
    cast(product_count as bigint)   as product_count
from ranked
where rn = 1
