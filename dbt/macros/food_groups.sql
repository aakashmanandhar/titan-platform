{#-
  USDA FoodData Central names follow "Group, detail, detail" (e.g. "Beef, ground, 85% lean, cooked").
  The foods/list endpoint carries no food category, so the group is read from the name's first part.
  The lists are explicit so a new or ambiguous head word falls to 'other' instead of being guessed.
-#}
{% macro food_group_heads() %}
{% do return({
    'meat':         ['beef', 'pork', 'lamb', 'veal', 'game meat', 'sausage', 'pork sausage', 'ham', 'bacon', 'salami',
                     'bologna', 'frankfurter', 'bratwurst', 'kielbasa', 'luncheon meat', 'pate', 'caribou', 'elk',
                     'seal', 'whale', 'walrus', 'sea lion', 'bison', 'goat', 'rabbit', 'venison'],
    'poultry':      ['chicken', 'chicken breast', 'turkey', 'turkey breast', 'turkey from whole', 'duck', 'goose',
                     'quail', 'pheasant', 'squab', 'poultry', 'emu', 'ostrich', 'cornish game hens'],
    'fish_seafood': ['fish', 'mollusks', 'crustaceans', 'salmon', 'tuna', 'sardines', 'mackerel', 'cod', 'shrimp'],
    'dairy':        ['cheese', 'cheese food', 'cheese spread', 'milk', 'yogurt', 'whey', 'cream', 'cottage cheese'],
    'egg':          ['egg', 'eggs', 'egg substitute'],
    'legume_soy':   ['beans', 'lentils', 'peas', 'chickpeas', 'soybeans', 'tofu', 'soy flour', 'soy protein isolate',
                     'soy protein concentrate', 'soy meal', 'soymilk', 'tempeh', 'natto', 'miso', 'edamame', 'cowpeas',
                     'cowpeas (blackeyes)', 'lima beans', 'lupins', 'winged beans', 'yardlong beans', 'hyacinth beans',
                     'mung beans', 'adzuki beans', 'broadbeans (fava beans)', 'pigeon peas (red gram)', 'vitasoy usa',
                     'vitasoy usa organic nasoya', 'meat extender', 'seitan'],
    'nut_seed':     ['nuts', 'seeds', 'peanuts', 'peanut butter', 'peanut flour', 'almond butter', 'tahini'],
    'grain':        ['bread', 'cereals', 'cereals ready-to-eat', 'wheat', 'wheat flour', 'flour', 'cornmeal', 'corn flour',
                     'rolls', 'bagels', 'crackers', 'pasta', 'noodles', 'rice', 'oats', 'quinoa', 'tortillas', 'muffins',
                     'pancakes', 'buckwheat', 'barley', 'millet', 'spelt', 'amaranth grain', 'couscous', 'bulgur'],
    'vegetable':    ['potatoes', 'peppers', 'spinach', 'broccoli', 'kale', 'mushrooms', 'seaweed', 'spirulina',
                     'asparagus', 'brussels sprouts', 'cauliflower'],
    'fruit':        ['banana', 'bananas', 'apples', 'oranges', 'berries', 'avocados', 'figs', 'dates'],
}) %}
{% endmacro %}

{#- USDA category names, used when the source provides them (the foods/list endpoint does not). -#}
{% macro food_category_groups() %}
{% do return([
    ('%poultry%', 'poultry'), ('%finfish%', 'fish_seafood'), ('%shellfish%', 'fish_seafood'),
    ('%beef%', 'meat'), ('%pork%', 'meat'), ('%lamb%', 'meat'), ('%sausages%', 'meat'),
    ('%legume%', 'legume_soy'), ('%nut and seed%', 'nut_seed'), ('%cereal%', 'grain'), ('%baked%', 'grain'),
    ('%vegetable%', 'vegetable'), ('%fruit%', 'fruit'), ('%dairy and egg%', 'dairy'),
]) %}
{% endmacro %}

{% macro food_group(col, category_col=none) -%}
  case
  {%- for group, heads in food_group_heads().items() %}
    when lower(trim(split_part({{ col }}, ',', 1))) in ({% for h in heads %}'{{ h }}'{{ "," if not loop.last }}{% endfor %}) then '{{ group }}'
  {%- endfor %}
    when lower({{ col }}) like '%soy protein%' or lower({{ col }}) like '%tofu%' then 'legume_soy'
    when lower({{ col }}) like 'egg%' then 'egg'
  {%- if category_col %}
  {%- for pattern, group in food_category_groups() %}
    when lower({{ category_col }}) like '{{ pattern }}' then '{{ group }}'
  {%- endfor %}
  {%- endif %}
    else 'prepared_or_other'
  end
{%- endmacro %}
