-- Exercise <-> muscle many-to-many bridge (primary and secondary roles).
{% set split_fn = "string_split" if target.type == 'duckdb' else "split" %}
{% set sep = "'|'" if target.type == 'duckdb' else "'\\\\|'" %}

with exploded as (
    select exercise_id, 'primary' as muscle_role, trim(m.muscle) as muscle_name
    from {{ ref('stg_wger_exercises') }},
         {% if target.type == 'duckdb' %}unnest({{ split_fn }}(primary_muscles, {{ sep }})) as m(muscle)
         {% else %}lateral view explode({{ split_fn }}(primary_muscles, {{ sep }})) m as muscle{% endif %}
    union all
    select exercise_id, 'secondary' as muscle_role, trim(m.muscle) as muscle_name
    from {{ ref('stg_wger_exercises') }},
         {% if target.type == 'duckdb' %}unnest({{ split_fn }}(secondary_muscles, {{ sep }})) as m(muscle)
         {% else %}lateral view explode({{ split_fn }}(secondary_muscles, {{ sep }})) m as muscle{% endif %}
)

select distinct exercise_id, muscle_role, muscle_name
from exploded
where muscle_name <> ''
