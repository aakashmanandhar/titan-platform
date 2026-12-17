-- Regression: soy, tofu, tempeh, lentils and beans must never be labelled animal (they once all were,
-- because the USDA extract carries no food category). Vegan meal plans depend on this.
select food_name, food_group, origin
from {{ ref('fct_food_protein_sources') }}
where origin = 'animal'
  and (
      lower(food_name) like 'soy%' or lower(food_name) like '%tofu%' or lower(food_name) like '%tempeh%'
      or lower(food_name) like 'lentils%' or lower(food_name) like 'beans%' or lower(food_name) like 'chickpeas%'
  )
