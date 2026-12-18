"""Tests for fetch-cell.sh: one height cell of the country relief, or a build that stops."""
import os
import subprocess
from pathlib import Path

import pytest

HERE = Path(__file__).parent
CELL = "Copernicus_DSM_COG_30_S34_00_E018_00_DEM"

# A stand-in for curl: writes the -o file, prints $STUB_CODE as curl's -w would, exits $STUB_EXIT.
STUB = """#!/usr/bin/env bash
echo "$@" >> "$STUB_LOG"
out=""
while [ $# -gt 0 ]; do [ "$1" = "-o" ] && out="$2"; shift; done
[ -n "$out" ] && printf 'bytes' > "$out"
printf '%s' "$STUB_CODE"
exit "${STUB_EXIT:-0}"
"""


@pytest.fixture
def fetch(tmp_path):
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    (bin_dir / "curl").write_text(STUB)
    (bin_dir / "curl").chmod(0o755)
    cells = tmp_path / "cells"
    cells.mkdir()
    log = tmp_path / "calls.log"

    def run(code, exit_code=0):
        env = dict(os.environ, PATH=f"{bin_dir}:{os.environ['PATH']}", STUB_CODE=code, STUB_EXIT=str(exit_code), STUB_LOG=str(log))
        done = subprocess.run(["bash", str(HERE / "fetch-cell.sh"), "https://heights.example", CELL, str(cells)], env=env, capture_output=True, text=True)
        return done, sorted(p.name for p in cells.iterdir()), log.read_text() if log.exists() else ""

    return run


def test_a_cell_that_is_there_is_kept(fetch):
    done, files, calls = fetch("200")
    assert done.returncode == 0
    assert files == [f"{CELL}.tif"]
    assert f"https://heights.example/{CELL}/{CELL}.tif" in calls


def test_a_cell_that_does_not_exist_is_sea_and_the_build_goes_on(fetch):
    done, files, _ = fetch("404")
    assert done.returncode == 0
    assert files == []


@pytest.mark.parametrize("code,exit_code", [("500", 0), ("403", 0), ("000", 7), ("200", 18)])
def test_any_other_failure_stops_the_build_instead_of_drawing_land_as_sea(fetch, code, exit_code):
    # Found in review: every failed download was taken for a cell of open sea, so a dropped
    # connection left a flat grey square of country in the relief, and the build said nothing.
    done, files, _ = fetch(code, exit_code)
    assert done.returncode != 0
    assert CELL in done.stderr
    assert files == []


def test_a_cell_already_fetched_is_not_fetched_again(fetch):
    fetch("200")
    _, files, calls = fetch("500")
    assert files == [f"{CELL}.tif"]
    assert calls.count("heights.example") == 1
