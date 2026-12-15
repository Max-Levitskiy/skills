import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from PIL import Image

SCRIPT = Path(__file__).resolve().parents[1] / "skills/generate/scripts/render.py"
FAKE = """#!/usr/bin/env python3
import os, sys, json
from pathlib import Path
from PIL import Image
agy = Path(sys.argv[0]).name == 'agy'
if agy:
    assert 'stream-json' in sys.argv and 'literal $HOME' in sys.argv[-1]
    assert Path('reference-0.png').exists()
    root = '.gemini/antigravity-cli/brain'
    print(json.dumps(dict(event='init', conversation_id='abc')))
else:
    assert '-i' in sys.argv and 'literal $HOME' in sys.stdin.read()
    root = '.codex/generated_images'
    print(json.dumps({'type':'thread.started','thread_id':'abc'}))
folder = Path.home() / root / 'abc'
folder.mkdir(parents=True)
for i in range(int(os.environ['COUNT'])):
    Image.new('RGB', (12, 8)).save(folder / f'{i}.jpg')
"""


class RenderTest(unittest.TestCase):
    def invoke(self, provider, count=1, existing=False):
        with tempfile.TemporaryDirectory() as tmp:
            home = Path(tmp)
            cli = home / provider
            cli.write_text(FAKE)
            cli.chmod(0o700)
            target = home / "my image.png"
            if existing:
                target.write_bytes(b"keep")
            Image.new("RGB", (4, 4)).save(home / "ref.png")
            env = dict(os.environ, HOME=tmp, CODEX_HOME=str(home / ".codex"),
                       PATH=tmp + os.pathsep + os.environ["PATH"], COUNT=str(count))
            result = subprocess.run([sys.executable, SCRIPT, provider, target, "--ref", "ref.png"],
                                    env=env, cwd=home, input="literal $HOME", text=True,
                                    capture_output=True)
            if existing or count != 1:
                self.assertNotEqual(result.returncode, 0)
                if existing:
                    self.assertEqual(target.read_bytes(), b"keep")
                else:
                    self.assertIn("Expected one image", result.stderr)
                    self.assertFalse(target.exists())
            else:
                self.assertEqual(result.returncode, 0, result.stderr)
                with Image.open(target) as image:
                    self.assertEqual((image.format, image.size), ("PNG", (12, 8)))

    def test_codex(self):
        self.invoke("codex")

    def test_antigravity(self):
        self.invoke("agy")

    def test_missing(self):
        self.invoke("agy", 0)

    def test_multiple(self):
        self.invoke("codex", 2)

    def test_collision(self):
        self.invoke("agy", existing=True)


if __name__ == "__main__":
    unittest.main()
