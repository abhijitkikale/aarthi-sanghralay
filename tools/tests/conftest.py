import shutil
import sys
from pathlib import Path

import pytest

TOOLS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOLS))


@pytest.fixture
def sample_root(tmp_path):
    """A temporary copy of the fixtures, laid out as a repository root."""
    shutil.copytree(TOOLS / "tests" / "fixtures" / "content", tmp_path / "content")
    return tmp_path
