{#- Generic test: column values fall within [min_value, max_value] (nulls allowed). -#}
{% test in_range(model, column_name, min_value=none, max_value=none) %}
select {{ column_name }}
from {{ model }}
where {{ column_name }} is not null
  and (
    {% if min_value is not none %}{{ column_name }} < {{ min_value }}{% else %}false{% endif %}
    or {% if max_value is not none %}{{ column_name }} > {{ max_value }}{% else %}false{% endif %}
  )
{% endtest %}

{#- Generic test: table has at least n rows (volume guard). -#}
{% test min_row_count(model, min_rows) %}
select count(*) as n from {{ model }} having count(*) < {{ min_rows }}
{% endtest %}

{#- Generic test: macro-nutrients per 100 g must not exceed 100 g in total (+ tolerance). -#}
{% test macros_sum_plausible(model, tolerance=5) %}
select *
from {{ model }}
where coalesce(protein_g_100g, 0) + coalesce(carbs_g_100g, 0) + coalesce(fat_g_100g, 0) > 100 + {{ tolerance }}
{% endtest %}

{#- Generic test (model-level): at least min_share of records must be accepted, otherwise the feed itself is suspect. -#}
{% test accepted_share(model, min_share=0.5) %}
select * from {{ model }} where records > 0 and accepted * 1.0 / records < {{ min_share }}
{% endtest %}
