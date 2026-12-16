-- depends_on: {{ source('bronze', 'nhanes_demo') }}
-- depends_on: {{ source('bronze', 'nhanes_bmx') }}
-- depends_on: {{ source('bronze', 'nhanes_dxa') }}
{{ config(contract={"enforced": true}) }}

-- One row per NHANES participant with a valid whole-body DXA scan (adults only).
-- NHANES is public, de-identified survey data; we still keep only the columns the model needs.
with demo as (select * from {{ bronze('nhanes_demo') }}),
     bmx  as (select * from {{ bronze('nhanes_bmx') }}),
     dxa  as (select * from {{ bronze('nhanes_dxa') }})

select
    cast(d.SEQN as bigint)                                   as participant_id,
    cast(d.cycle as varchar)                                 as survey_cycle,
    case cast(d.RIAGENDR as int) when 1 then 'male' when 2 then 'female' end as sex,
    cast(d.RIDAGEYR as int)                                  as age_years,
    cast(b.BMXHT as double)                                  as height_cm,
    cast(b.BMXWT as double)                                  as weight_kg,
    cast(b.BMXBMI as double)                                 as bmi,
    cast(b.BMXWAIST as double)                               as waist_cm,
    cast(b.BMXHIP as double)                                 as hip_cm,
    cast(x.DXDTOPF as double)                                as body_fat_pct,
    cast(x.DXDTOFAT as double) / 1000.0                      as fat_mass_kg,
    cast(x.DXDTOLE as double) / 1000.0                       as lean_mass_kg,
    cast(d.WTMEC2YR as double)                               as exam_weight
from demo d
join bmx b on d.SEQN = b.SEQN and d.cycle = b.cycle
join dxa x on d.SEQN = x.SEQN and d.cycle = x.cycle
where cast(x.DXAEXSTS as int) = 1                -- whole-body scan completed and valid
  and x.DXDTOPF is not null
  and b.BMXWT is not null and b.BMXHT is not null and b.BMXWAIST is not null
  and cast(d.RIDAGEYR as int) between {{ var('nhanes_min_age') }} and {{ var('nhanes_max_age') }}
