from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, model_validator
from sqlalchemy import select, update

from app.db import settings
from app.integrations.gemini import GeminiConfig


class SettingsPatch(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    default_locale: Literal["vi", "en"] | None = None
    gemini_enabled: bool | None = None

    @model_validator(mode="after")
    def at_least_one_preference(self) -> Self:
        if not self.model_fields_set or any(getattr(self, name) is None for name in self.model_fields_set):
            raise ValueError("Provide at least one preference, with non-null values.")
        return self


class SettingsView(BaseModel):
    default_locale: Literal["vi", "en"]
    gemini_enabled: bool
    gemini_status: Literal["disabled", "unconfigured", "configured"]


FIELDS = (settings.c.default_locale, settings.c.gemini_enabled)


def preferences(connection):
    return connection.execute(select(*FIELDS).where(settings.c.id == 1)).mappings().one()


def update_preferences(connection, patch: SettingsPatch):
    return connection.execute(
        update(settings).where(settings.c.id == 1)
        .values(**patch.model_dump(exclude_unset=True))
        .returning(*FIELDS)
    ).mappings().one()


def status_view(row) -> SettingsView:
    config = GeminiConfig.from_environment(enabled=row["gemini_enabled"])
    if not config.enabled:
        status = "disabled"
    elif not config.api_key or not config.model:
        status = "unconfigured"
    else:
        status = "configured"
    return SettingsView(**row, gemini_status=status)
