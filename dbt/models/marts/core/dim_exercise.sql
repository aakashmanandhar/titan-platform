select
    exercise_id,
    exercise_name,
    description,
    category,
    equipment,
    primary_muscles,
    secondary_muscles,
    (equipment like '%bodyweight%')       as is_bodyweight,
    (category = 'Cardio')                 as is_cardio,
    image_url,
    license,
    license_author
from {{ ref('stg_wger_exercises') }}
