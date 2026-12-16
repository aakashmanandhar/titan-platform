"""Request/response models. Strict ranges reject implausible or malicious input early."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

Sex = Literal["male", "female"]
Activity = Literal["sedentary", "light", "moderate", "very"]
Goal = Literal["fat_loss", "recomposition", "muscle_gain", "maintenance"]


class BodyInput(BaseModel):
    sex: Sex
    age: int = Field(ge=18, le=80)
    height_cm: float = Field(ge=130, le=220)
    weight_kg: float = Field(ge=35, le=250)
    waist_cm: float = Field(ge=50, le=200)


class BodyFatOut(BaseModel):
    body_fat_pct: float
    low: float
    high: float
    bmi: float
    bmi_category: str
    waist_to_height: float
    method: str
    note: str


class PlanInput(BaseModel):
    sex: Sex
    age: int = Field(ge=18, le=80)
    height_cm: float = Field(ge=130, le=220)
    weight_kg: float = Field(ge=35, le=250)
    body_fat_pct: float = Field(ge=4, le=65)
    activity: Activity = "light"
    goal: Goal = "fat_loss"
    weeks: int = Field(default=16, ge=1, le=52)
    resistance_training: bool = True


class PhenotypeInput(BaseModel):
    sex: Sex
    height_cm: float = Field(ge=130, le=220)
    weight_kg: float = Field(ge=35, le=250)
    waist_cm: float = Field(ge=50, le=200)
    body_fat_pct: float = Field(ge=4, le=65)


class CoachInput(BaseModel):
    question: str = Field(min_length=3, max_length=1500)
    context: dict | None = Field(default=None, description="Optional derived targets the user chose to share")
