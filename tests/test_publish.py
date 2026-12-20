"""Tests for tools/publish_puzzles.py. Run with: python3 -m unittest tests/test_publish.py"""
import json
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.join(HERE, '..', 'tools', 'publish_puzzles.py')
HEADER = 'date,number,day,big_link,word_1,word_2,word_3,start_1,start_2,start_3,note\n'
ROWS = ('2026-12-21,043,Mon,SNOW,SLEDGE,FLAKES,WINTER,1,2,3,Shortest day\n'
        '2026-12-22,044,Tue,TREE,TINSEL,BAUBLE,LIGHTS,2,1,4,\n'
        '2026-12-23,045,Wed,WRAP,RIBBON,PRESENT,TISSUE,,,,\n')


def run(csv_text, today, out):
    with tempfile.NamedTemporaryFile('w', suffix='.csv', delete=False) as f:
        f.write(csv_text)
    r = subprocess.run([sys.executable, SCRIPT, '--csv', f.name, '--today', today, '--out', out], capture_output=True, text=True)
    os.unlink(f.name)
    return r


class PublishTests(unittest.TestCase):
    def setUp(self):
        self.out = tempfile.mkdtemp()

    def read(self, d):
        return json.load(open(os.path.join(self.out, f'{d}.json')))

    def test_copies_today_and_tomorrow_only(self):
        r = run(HEADER + ROWS, '2026-12-21', self.out)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(sorted(os.listdir(self.out)), ['2026-12-21.json', '2026-12-22.json'])
        snow = self.read('2026-12-21')
        self.assertEqual(snow['link'], 'SNOW')
        self.assertEqual(snow['starters'], [[0], [1], [2]])  # positions in the sheet count from 1
        self.assertEqual(snow['number'], 43)

    def test_works_out_starters_when_blank(self):
        run(HEADER + ROWS, '2026-12-22', self.out)
        wrap = self.read('2026-12-23')
        self.assertEqual(len(wrap['starters']), 3)
        self.assertTrue(all(0 <= s < len(w) for st, w in zip(wrap['starters'], wrap['words']) for s in st))

    def test_never_changes_a_live_day_but_updates_tomorrow(self):
        run(HEADER + ROWS, '2026-12-21', self.out)
        edited = ROWS.replace('SNOW,SLEDGE', 'SNOW,SLEIGH').replace('TREE,TINSEL', 'TREE,TINSELS')
        r = run(HEADER + edited, '2026-12-21', self.out)
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertEqual(self.read('2026-12-21')['words'][0], 'SLEDGE')   # today stays as players saw it
        self.assertEqual(self.read('2026-12-22')['words'][0], 'TINSELS')  # tomorrow picks up the edit

    def test_missing_tomorrow_is_an_error_but_missing_today_is_not(self):
        r = run(HEADER + ROWS, '2026-12-20', self.out)                   # 20th isn't in the bank; 21st is
        self.assertEqual(r.returncode, 0, r.stdout)
        r = run(HEADER + ROWS, '2026-12-23', self.out)                   # 24th isn't in the bank
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('No puzzle in the bank for 2026-12-24', r.stdout)

    def test_rejects_a_bad_row(self):
        bad = HEADER + '2026-12-21,043,Mon,SNOWFALL,SLEDGE,FLAKES,WINTER,1,2,3,\n2026-12-22,044,Tue,TREE,TINSEL,BAUBLE,LIGHTS,2,1,9,\n'
        r = run(bad, '2026-12-21', self.out)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('must be 3-5 letters', r.stdout)
        self.assertEqual(os.listdir(self.out), [])


if __name__ == '__main__':
    unittest.main()
