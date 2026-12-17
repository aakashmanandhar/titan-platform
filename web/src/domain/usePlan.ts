import { useMemo } from "react";
import { useSnapshot, type Exercise } from "../lib/data";
import { today, useStore } from "../store/store";
import { dayTotals, mealPlanForDay, weekday, type FoodItem, type Meal } from "./meals";
import { targetsFor } from "./targets";
import { buildTraining, trainingDayFor } from "./training";

/** Everything derived from the profile: targets, the week's meals and the training plan. */
export function usePlan() {
  const profile = useStore("profile");
  const foods = useSnapshot<FoodItem[]>("foods.json");
  const exercises = useSnapshot<Exercise[]>("exercises.json");
  const targets = useMemo(() => targetsFor(profile), [profile]);

  const week = useMemo<Meal[][]>(
    () => (foods.data ? Array.from({ length: 7 }, (_, d) => mealPlanForDay(d, targets.kcal, targets.proteinG, foods.data!, profile.diet)) : []),
    [foods.data, targets.kcal, targets.proteinG, profile.diet],
  );
  const training = useMemo(
    () => (exercises.data ? buildTraining(profile.goal, profile.trainingDays, profile.equipment, exercises.data) : []),
    [exercises.data, profile.goal, profile.trainingDays, profile.equipment],
  );
  return {
    profile,
    targets,
    week,
    training,
    foods: foods.data ?? [],
    exercises: exercises.data ?? [],
    loading: foods.loading || exercises.loading,
    error: foods.error || exercises.error,
  };
}

/** Today's meals, which of them are eaten, and what that adds up to. */
export function useToday() {
  const plan = usePlan();
  const meals = useStore("meals");
  const sessions = useStore("sessions");
  const wd = weekday();
  const todayMeals = plan.week[wd] ?? [];
  const eatenIds = new Set(meals[today()] ?? []);
  const eaten = dayTotals(todayMeals.filter((m) => eatenIds.has(m.id)));
  const workout = trainingDayFor(plan.training, wd);
  const trainedToday = sessions.some((s) => s.date === today());
  return { ...plan, wd, todayMeals, eatenIds, eaten, workout, trainedToday, sessions };
}
