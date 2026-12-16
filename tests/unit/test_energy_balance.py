import pytest
from titan_ml import energy_balance as eb


@pytest.fixture
def person():
    return eb.Person(sex="female", age=34, height_cm=165, weight_kg=78, body_fat_pct=36, activity="light")


def test_mifflin_st_jeor_reference_value():
    # 10*70 + 6.25*175 - 5*30 + 5 = 1648.75
    assert eb.rmr("male", 30, 175, 70) == pytest.approx(1648.75)


def test_deficit_loses_mostly_fat_and_slows_down(person):
    plan = eb.plan_calories(person, "fat_loss")
    weeks = eb.project(person, plan["daily_kcal"], weeks=20)
    first4 = weeks[0]["weight_kg"] - weeks[4]["weight_kg"]
    last4 = weeks[16]["weight_kg"] - weeks[20]["weight_kg"]
    assert weeks[-1]["weight_kg"] < person.weight_kg
    assert last4 < first4                                         # adaptation: loss slows
    fat_lost = weeks[0]["fat_kg"] - weeks[-1]["fat_kg"]
    lean_lost = weeks[0]["lean_kg"] - weeks[-1]["lean_kg"]
    assert fat_lost > 4 * lean_lost                               # training + protein protect lean mass


def test_weekly_loss_respects_safety_cap(person):
    plan = eb.plan_calories(person, "fat_loss")
    weeks = eb.project(person, plan["daily_kcal"], weeks=8)
    for a, b in zip(weeks, weeks[1:], strict=False):
        assert (a["weight_kg"] - b["weight_kg"]) / a["weight_kg"] <= 0.011


def test_intake_below_floor_is_refused(person):
    with pytest.raises(ValueError):
        eb.project(person, 900)


def test_surplus_with_training_gains_lean(person):
    weeks = eb.project(person, eb.tdee(person) + 300, weeks=12)
    assert weeks[-1]["lean_kg"] > weeks[0]["lean_kg"]
