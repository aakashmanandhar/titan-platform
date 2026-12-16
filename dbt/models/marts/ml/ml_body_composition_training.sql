-- Feature table for the body-fat estimator. Label: DXA total body fat %.
-- Features are things a user can measure at home with a tape and a scale.
select
    participant_id,
    survey_cycle,
    case when sex = 'male' then 1 else 0 end                 as is_male,
    age_years,
    height_cm,
    weight_kg,
    bmi,
    waist_cm,
    round(waist_cm / height_cm, 4)                           as waist_to_height,
    body_fat_pct                                             as label_body_fat_pct,
    lean_mass_kg,
    fat_mass_kg,
    -- deterministic split so train/test never leak across runs
    case when mod(participant_id, 5) = 0 then 'test' else 'train' end as split
from {{ ref('stg_nhanes_participants') }}
