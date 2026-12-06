"""Behavioral checks for the optional synthetic document generator."""

import contextlib
import hashlib
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest import mock

import generate_demo_documents as generator

BASELINE = Path(__file__).parent / 'fixtures' / 'demo-document-baseline.json'
SCRIPT = Path(__file__).parent / 'generate_demo_documents.py'


def generated_snapshot(output):
    files = {}
    counts = {}
    for path in sorted(output.rglob('*')):
        if not path.is_file():
            continue
        relative = path.relative_to(output).as_posix()
        files[relative] = hashlib.sha256(path.read_bytes()).hexdigest()
        category = path.relative_to(output).parts[0]
        counts[category] = counts.get(category, 0) + 1
    return files, counts


def generate_snapshot(output):
    printed = io.StringIO()
    with contextlib.redirect_stdout(printed):
        generator.generate_all(output)
    files, counts = generated_snapshot(output)
    return files, counts, printed.getvalue().replace(str(output), '<OUTPUT>')


class DocumentGeneratorTests(unittest.TestCase):
    def setUp(self):
        self.addCleanup(setattr, generator, 'DOCUMENTS', generator.DOCUMENTS)
        self.addCleanup(generator.COUNTS.update, generator.COUNTS.copy())
        self.addCleanup(generator.COUNTS.clear)
        self.addCleanup(generator.random.setstate, generator.random.getstate())

    def test_complete_corpus_and_repeat_generation_preserve_baseline(self):
        expected = json.loads(BASELINE.read_text(encoding='utf-8'))
        with tempfile.TemporaryDirectory(prefix='ink-document-generator-test-') as temporary:
            output = Path(temporary) / 'corpus'
            first = generate_snapshot(output)
            self.assertEqual(first, (expected['files'], expected['counts'], expected['stdout']))
            self.assertEqual(generate_snapshot(output), first)

    def test_help_describes_documents_without_changing_output_default(self):
        output = io.StringIO()
        with mock.patch.object(sys, 'argv', [str(SCRIPT), '--help']):
            with contextlib.redirect_stdout(output), self.assertRaises(SystemExit) as exit_result:
                generator.parse_args()
        self.assertEqual(exit_result.exception.code, 0)
        help_text = output.getvalue()
        self.assertIn('synthetic document fixture', generator.__doc__)
        self.assertIn('generated document fixture', help_text)
        self.assertNotIn('vault', help_text.lower())
        default = str(SCRIPT.resolve().parent.parent / 'generated-fixtures' / 'demo-documents-large')
        self.assertEqual(generator.DEFAULT_DOCUMENTS, Path(default))
        self.assertIn(''.join(default.split()), ''.join(help_text.split()))


if __name__ == '__main__':
    unittest.main()
