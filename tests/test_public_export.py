"""Run before pushing. Report paths only, never matching values."""
import pathlib
import re
import subprocess
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class PublicExportTests(unittest.TestCase):
    @unittest.skipUnless((ROOT / ".git").exists(), "Requires a Git checkout")
    def test_staged_files_have_no_recognizable_secrets(self):
        rules = [
            re.compile(rb'AIza[\w-]{35}|github_pat_[\w]{30,}|gh[pousr]_[\w]{30,}'),
            re.compile(rb'-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----'),
            re.compile(rb"""(?i)["']?(?:(?:x[-_]|gemini_|you(?:_com)?_)?api[-_]?key|fieldwork_access|x-fieldwork-access)["']?\s*[:=][ \t]*["']?(?!env\.)[a-z0-9_.+/=-]{16,}"""),
        ]
        def git(*args):
            return subprocess.check_output(['git', *args], cwd=ROOT)

        for path in git('ls-files', '-z').decode().split('\0'):
            if not path:
                continue
            content = git('show', ':' + path)
            if any(rule.search(content) for rule in rules):
                self.fail(f'Possible credential in {path}. Remove it before publishing.')
            if path == '.env.example':
                if not re.search(rb'(?m)^FIELDWORK_ACCESS=$', content):
                    self.fail('Keep the example server secret empty.')
