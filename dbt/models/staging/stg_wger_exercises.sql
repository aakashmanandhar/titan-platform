-- depends_on: {{ source('bronze', 'wger_exercises') }}
with src as (select * from {{ bronze('wger_exercises') }})

select
    cast(exercise_id as bigint)                         as exercise_id,
    trim(name)                                          as exercise_name,
    nullif(trim(description), '')                       as description,
    coalesce(category, 'Other')                         as category,
    coalesce(primary_muscles, '')                       as primary_muscles,
    coalesce(secondary_muscles, '')                     as secondary_muscles,
    case when coalesce(equipment, '') = '' then 'none (bodyweight exercise)' else equipment end as equipment,
    image_url,
    license,
    license_author
from src
qualify row_number() over (partition by lower(trim(name)) order by exercise_id) = 1
