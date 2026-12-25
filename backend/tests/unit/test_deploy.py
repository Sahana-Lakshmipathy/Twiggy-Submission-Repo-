"""The Lambda package: what goes in, and that its settings are ones the app knows."""

import re
from zipfile import ZipFile

from app.config import Settings
from deploy import build
from tests.unit.test_env_example import variable_name

TEMPLATE = (build.DEPLOY / "template.yaml").read_text(encoding="utf-8")


def test_the_package_has_the_app_but_no_secrets(tmp_path, monkeypatch):
    monkeypatch.setattr(build, "PACKAGE", tmp_path / "package")
    build.copy_app()
    build.compile_all()
    build.pack(build.PACKAGE, tmp_path / "lambda.zip")
    with ZipFile(tmp_path / "lambda.zip") as archive:
        files = {entry.filename: entry for entry in archive.infolist()}
        script = archive.read("run.sh")
    assert {"app/main.py", "app/__pycache__/main.cpython-314.pyc", "app/genie/prompts/v3.md"} <= set(files)
    assert not any(".env" in name or name.startswith("tests") for name in files)
    assert script.startswith(b"#!/bin/bash\n") and b"\r" not in script
    assert files["run.sh"].external_attr >> 16 == 0o100755
    assert files["app/main.py"].external_attr >> 16 == 0o100644


def test_the_template_only_sets_variables_the_app_reads():
    known = {variable_name(name, field.validation_alias) for name, field in Settings.model_fields.items()}
    given = set(re.findall(r"^ {10}(\w+):", TEMPLATE, re.MULTILINE))
    assert {name for name in given if not name.startswith("AWS_")} <= known
    assert "DATABASE_URL" in given


def test_the_template_runs_the_python_the_package_is_built_for():
    assert f"Runtime: python{build.PYTHON[0]}.{build.PYTHON[1]}" in TEMPLATE
