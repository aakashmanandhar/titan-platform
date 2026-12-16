-- depends_on: {{ source('bronze', 'off_prices') }}
-- Latest EUR shelf price per product (Open Prices). Unit prices only; per-kg prices are converted
-- downstream using package size.
with src as (
    select * from {{ bronze('off_prices') }}
),

clean as (
    select
        cast(product_code as varchar)          as product_code,
        try_cast(price as double)              as price,
        upper(currency)                        as currency,
        upper(coalesce(price_per, 'UNIT'))     as price_per,
        try_cast(price_date as date)           as price_date,
        country,
        row_number() over (
            partition by cast(product_code as varchar)
            order by try_cast(price_date as date) desc nulls last, price_id desc
        ) as rn
    from src
    where try_cast(price as double) > 0
      and upper(currency) = 'EUR'
)

select product_code, price, currency, price_per, price_date, country
from clean
where rn = 1
