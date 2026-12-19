from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class Targets(BaseModel):
    kcal: int = Field(ge=0, le=10000)
    protein: int = Field(ge=0, le=1000)
    carbs: int = Field(ge=0, le=2000)
    fat: int = Field(ge=0, le=1000)


class Profile(BaseModel):
    age: int = Field(ge=13, le=100)
    sex: Literal["m", "f"]
    heightIn: int = Field(ge=48, le=90)
    weightLb: float = Field(ge=70, le=600)
    goal: Literal["lose", "lose_slow", "maintain", "gain"]
    healthNotes: str = Field(default="", max_length=2000)
    targets: Targets


class LoggedMeal(BaseModel):
    at: datetime
    label: str = Field(max_length=200)
    kcal: float = Field(ge=0, le=10000)
    protein: float = Field(default=0, ge=0, le=1000)
    alcoholStd: float = Field(default=0, ge=0, le=50)
    items: list[str] = Field(default_factory=list, max_length=30)


class SkinEntry(BaseModel):
    at: datetime
    severity: int | None = Field(default=None, ge=0, le=3)
    score: int | None = Field(default=None, ge=0, le=5)
    text: str = Field(default="", max_length=2000)
    tags: list[str] = Field(default_factory=list, max_length=20)


class FixOf(BaseModel):

    label: str = Field(max_length=200)
    items: list["EstimateItem"] = Field(default_factory=list, max_length=30)


class EstimateRequest(BaseModel):
    text: str = Field(default="", max_length=2000)
    profile: Profile
    todaySoFar: list[LoggedMeal] = Field(default_factory=list, max_length=50)
    fix: FixOf | None = None


class EstimateItem(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str = Field(min_length=1, max_length=200)
    kcal: float = Field(ge=0, le=10000)
    p: float = Field(ge=0, le=1000)
    c: float = Field(ge=0, le=2000)
    f: float = Field(ge=0, le=1000)
    s: float | None = Field(default=None, ge=0, le=1000)


class ModelEstimate(BaseModel):

    model_config = ConfigDict(extra="ignore")

    label: str = Field(default="", max_length=80)
    items: list[EstimateItem] = Field(default_factory=list, max_length=30)
    assumptions: str = Field(default="", max_length=400)
    alcohol: float = Field(default=0, ge=0, le=50)
    note: str = Field(default="", max_length=400)

    @field_validator("label", "assumptions", "note")
    @classmethod
    def _strip(cls, v: str) -> str:
        return v.strip()


class MealEstimate(BaseModel):

    isFood: bool
    label: str
    items: list[EstimateItem]
    kcal: float
    protein: float
    carbs: float
    fat: float
    sugar: float | None
    alcoholStd: float
    assumptions: str
    note: str
    provider: str


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class DayTotal(BaseModel):
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    kcal: float = Field(ge=0)
    protein: float = Field(ge=0)
    alcoholStd: float = Field(default=0, ge=0)


class CoachRequest(BaseModel):
    question: str = Field(min_length=1, max_length=1000)
    history: list[ChatTurn] = Field(default_factory=list, max_length=8)
    profile: Profile
    now: datetime
    today: list[LoggedMeal] = Field(default_factory=list, max_length=50)
    week: list[DayTotal] = Field(default_factory=list, max_length=7)
    meals30: list[LoggedMeal] = Field(default_factory=list, max_length=500)
    skin30: list[SkinEntry] = Field(default_factory=list, max_length=300)


class FlareRequest(BaseModel):
    meals: list[LoggedMeal] = Field(default_factory=list, max_length=2000)
    skin: list[SkinEntry] = Field(default_factory=list, max_length=1000)
    explain: bool = True


class Suspect(BaseModel):
    factor: str
    kind: Literal["food", "drink", "tag"]
    flaresWith: int
    flareRate: float
    calmRate: float
    lift: float
    confidence: Literal["low", "medium", "high"]


class FlareAnalysis(BaseModel):
    enoughData: bool
    flareCount: int
    calmCount: int
    suspects: list[Suspect]
    summary: str
