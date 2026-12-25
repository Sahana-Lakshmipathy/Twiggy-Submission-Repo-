"""The example file must name every setting, and show the real defaults."""

from dotenv import dotenv_values

from app.config import BACKEND_DIR, Settings

EXAMPLE = (BACKEND_DIR / ".env.example").read_text(encoding="utf-8")


def test_example_lists_every_setting_with_its_default(tmp_path, monkeypatch):
    env_file = tmp_path / ".env"
    env_file.write_text(EXAMPLE.replace("# TWIGGY_", "TWIGGY_"), encoding="utf-8")
    names = {field.validation_alias or f"TWIGGY_{name.upper()}" for name, field in Settings.model_fields.items()}
    assert set(dotenv_values(env_file)) == names

    for name in names:
        monkeypatch.delenv(name, raising=False)
    shown = Settings(_env_file=env_file)
    defaults = Settings(_env_file=None, DATABASE_URL="unused")
    for name in names - {"DATABASE_URL"}:
        field = name.removeprefix("TWIGGY_").lower()
        value = getattr(shown, field)
        assert (value or None) == getattr(defaults, field), name
