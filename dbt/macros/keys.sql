{#- One definition of the brand surrogate key, shared by dim_brand and fct_protein_powders. -#}
{% macro brand_key(col) -%}
  {{ dbt.hash("lower(trim(" ~ col ~ "))") }}
{%- endmacro %}
