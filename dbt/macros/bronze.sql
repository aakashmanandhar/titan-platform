{#-
  Engine-agnostic access to the latest bronze snapshot of a source.
  - DuckDB (local/CI): reads <TITAN_LAKE_DIR>/bronze/<source>/latest.parquet
  - Databricks:       reads the UC landing volume and keeps the most recent ingestion only
-#}
{% macro bronze(source_name) -%}
  {%- if target.type == 'duckdb' -%}
    read_parquet('{{ env_var("TITAN_LAKE_DIR", "../data/lake") }}/bronze/{{ source_name }}/latest.parquet')
  {%- else -%}
    (
      select * from read_files(
        '/Volumes/{{ target.catalog }}/bronze/landing/{{ source_name }}/',
        format => 'parquet'
      )
      qualify _ingested_at = max(_ingested_at) over ()
    )
  {%- endif -%}
{%- endmacro %}

{#- Use the configured schema as-is (silver / gold) instead of prefixing it with the target schema. -#}
{% macro generate_schema_name(custom_schema_name, node) -%}
  {%- if custom_schema_name is none -%}{{ target.schema }}{%- else -%}{{ custom_schema_name | trim }}{%- endif -%}
{%- endmacro %}

{#- Portable regex match on a lower-cased column -#}
{% macro rx(col, pattern) -%}
  {%- if target.type == 'duckdb' -%}regexp_matches(lower(coalesce({{ col }}, '')), '{{ pattern }}')
  {%- else -%}lower(coalesce({{ col }}, '')) rlike '{{ pattern }}'{%- endif -%}
{%- endmacro %}

{#- First capture group as a double, null if absent -#}
{% macro rx_num(col, pattern) -%}
  try_cast(replace(nullif(regexp_extract(lower(coalesce({{ col }}, '')), '{{ pattern }}', 1), ''), ',', '.') as double)
{%- endmacro %}

{#- Pipe-delimited tag list contains a tag -#}
{% macro has_tag(col, tag) -%}
  (('|' || coalesce({{ col }}, '') || '|') like '%|{{ tag }}|%')
{%- endmacro %}

{#- Portable "replace every match": DuckDB needs the 'g' flag, Spark/Databricks replaces all by default. -#}
{% macro rx_replace_all(col, pattern, replacement) -%}
  {%- if target.type == 'duckdb' -%}regexp_replace({{ col }}, '{{ pattern }}', '{{ replacement }}', 'g')
  {%- else -%}regexp_replace({{ col }}, '{{ pattern }}', '{{ replacement }}'){%- endif -%}
{%- endmacro %}
