"""Builds the Lambda package, deploy/build/lambda.zip: python -m deploy.build

It downloads Linux packages, so it needs neither Docker nor Linux, only the Python version that Lambda will run.
"""

import compileall
import shutil
import subprocess
import sys
from pathlib import Path
from py_compile import PycInvalidationMode
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

DEPLOY = Path(__file__).resolve().parent
BACKEND = DEPLOY.parent
BUILD = DEPLOY / "build"
PACKAGE = BUILD / "package"
ARCHIVE = BUILD / "lambda.zip"
PYTHON = (3, 14)
PLATFORMS = ("manylinux2014_x86_64", "manylinux_2_28_x86_64", "manylinux_2_34_x86_64")
MAX_UNPACKED_MB = 250  # Lambda's own limit


def main() -> None:
    if sys.version_info[:2] != PYTHON:
        sys.exit(f"Use Python {'.'.join(map(str, PYTHON))}, the version Lambda runs")
    shutil.rmtree(BUILD, ignore_errors=True)
    install_requirements()
    copy_app()
    compile_all()
    unpacked = sum(path.stat().st_size for path in PACKAGE.rglob("*")) / 1e6
    if unpacked > MAX_UNPACKED_MB:
        sys.exit(f"The package is {unpacked:.0f} MB, over Lambda's {MAX_UNPACKED_MB} MB")
    pack(PACKAGE, ARCHIVE)
    print(f"{ARCHIVE}: {ARCHIVE.stat().st_size / 1e6:.0f} MB, {unpacked:.0f} MB unpacked")


def install_requirements() -> None:
    platforms = [f"--platform={name}" for name in PLATFORMS]
    options = ["--quiet", "--no-compile", "--only-binary=:all:", f"--python-version={PYTHON[0]}.{PYTHON[1]}"]
    command = [sys.executable, "-m", "pip", "install", *options, *platforms, f"--target={PACKAGE}"]
    subprocess.run([*command, "-r", BACKEND / "requirements.txt"], check=True)  # noqa: S603  fixed arguments
    shutil.rmtree(PACKAGE / "bin", ignore_errors=True)  # command line launchers for this machine


def copy_app() -> None:
    """Only the app and its start script: never .env, tests or evals."""
    shutil.copytree(BACKEND / "app", PACKAGE / "app", ignore=shutil.ignore_patterns("__pycache__", "README.md"))
    script = (DEPLOY / "run.sh").read_bytes()
    (PACKAGE / "run.sh").write_bytes(script.replace(b"\r\n", b"\n"))  # Git may check it out with Windows line ends


def compile_all() -> None:
    """Lambda can't save compiled files, so without these every cold start would compile everything again."""
    unchecked = PycInvalidationMode.UNCHECKED_HASH  # unzipping changes the file times
    compileall.compile_dir(PACKAGE, quiet=1, stripdir=PACKAGE, prependdir="/var/task", invalidation_mode=unchecked)


def pack(folder: Path, archive: Path) -> None:
    """Zip with Linux permissions, which Windows doesn't have: everything readable and run.sh executable."""
    with ZipFile(archive, "w", ZIP_DEFLATED) as target:
        for path in sorted(folder.rglob("*")):
            if path.is_dir():
                continue
            entry = ZipInfo(path.relative_to(folder).as_posix())
            entry.create_system = 3  # Unix
            entry.external_attr = (0o100755 if path.suffix == ".sh" else 0o100644) << 16
            entry.compress_type = ZIP_DEFLATED
            target.writestr(entry, path.read_bytes())


if __name__ == "__main__":
    main()
