{#-
  Protein-base detection, multilingual (EN, FR, DE, ES, IT, NL, PL), applied to a text column.
  Open Food Facts ingredient lists are stored in the product's own language and are often missing,
  so the same patterns are run on the ingredients first and on the product name as a fallback.
  Unspecified whey is scored as concentrate, the conservative choice. Collagen is only chosen when no
  complete protein is present, because it lacks tryptophan (PDCAAS 0).
-#}
{% macro protein_patterns() %}
{% do return({
    'whey_isolate': '(whey|lactos[eé]rum|molken|siero|suero|wei-?eiwit|serwatk)[^,;]*(isolat|isolado|aislado)',
    'whey':         'whey|lactos[eé]rum|molken|siero di latte|suero de leche|wei-?eiwit|serwatk|heraprotei|vassleprotein|valleprotein',
    'casein':       'case[ií]n|caesin|kasein|caséin',
    'milk_protein': 'milk protein|prot[eé]ines? de lait|milchprotein|proteine del latte|prote[ií]na de leche|melkeiwit',
    'egg':          '(^|[^a-z])egg|[oœ]euf|eiklar|h[uü]hnerei|huevo|uovo|albumin',
    'beef':         'beef|rinderprotein|prot[eé]ines? de b[oœ]euf',
    'soy':          '(soy|soja|soia)[^,;]{0,20}(prot|eiwit|isolat)|prot[eé]ines? de soja|proteine di soia|prote[ií]na de soja',
    'pea':          '(^|[^a-z])pea([^a-z]|$)|pea protein|prot[eé]ines? de pois|erbse|guisante|pisello|erwt|herneprotei|ärtprotein',
    'rice':         'rice protein|brown rice|prot[eé]ines? de riz|reisprotein|prote[ií]na de arroz|proteine del riso|rijsteiwit|riisiprotei|risprotein',
    'hemp':         'hemp|chanvre|hanf|c[aá][ñn]amo|canapa',
    'plant_other':  'almond protein|faba|fava bean|pumpkin seed|sunflower protein|chia protein|quinoa|oat protein|algae protein|spirulina|chlorella|mandelprotein|k[uü]rbiskern',
    'collagen':     'collag[eè]n|kollagen|col[aá]geno|gelatin|peptan',
}) %}
{% endmacro %}

{% macro protein_signals(col, prefix) -%}
  {%- for name, pattern in protein_patterns().items() %}
    {{ rx(col, pattern) }} as {{ prefix }}{{ name }}{{ "," if not loop.last }}
  {%- endfor %}
{%- endmacro %}

{% macro protein_type_case(p) -%}
  case
    when (cast({{p}}whey as int) + cast({{p}}casein as int) + cast({{p}}milk_protein as int)
          + cast({{p}}egg as int) + cast({{p}}beef as int)) > 0
     and (cast({{p}}soy as int) + cast({{p}}pea as int) + cast({{p}}rice as int) + cast({{p}}hemp as int)) > 0
        then 'mixed_blend'
    when (cast({{p}}soy as int) + cast({{p}}pea as int) + cast({{p}}rice as int) + cast({{p}}hemp as int)
          + cast({{p}}plant_other as int)) > 1
        then 'plant_blend'
    when (cast({{p}}whey as int) + cast({{p}}casein as int) + cast({{p}}milk_protein as int)) > 1
         and not {{p}}whey_isolate
        then 'dairy_blend'
    when {{p}}whey_isolate then 'whey_isolate'
    when {{p}}whey then 'whey_concentrate'
    when {{p}}casein then 'casein'
    when {{p}}milk_protein then 'milk_protein'
    when {{p}}egg then 'egg'
    when {{p}}beef then 'beef'
    when {{p}}soy then 'soy'
    when {{p}}pea then 'pea'
    when {{p}}rice then 'rice'
    when {{p}}hemp then 'hemp'
    when {{p}}plant_other then 'plant_blend'
    when {{p}}collagen then 'collagen'
    else 'unknown'
  end
{%- endmacro %}
