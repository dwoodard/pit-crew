import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'tools'))
import db


def trip(id='1000', **more):
    return {'id': id, 'start': 1000, 'end': 3000, 'miles': 1.5, 'code': '19UUA8F5', 'name': '2013 Acura TL', 'kind': 'car', 'parts': {'banks': 2}, 'tests': {},
            'samples': [[0, 700, 0, 19, 13.7, 3.2, 176, 13.6, 49, 22], [1, 710, 0, 19, None, 3.2, 176, 13.6, 49, 22]],
            'events': [[1, 'P0301']], 'codes': ['P0430', 'P0301']} | more


class Database(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / 'pitcrew.db'

    def test_a_trip_comes_back_as_it_was_saved(self):
        db.save_trip(trip(), self.path)
        self.assertEqual(db.everything(self.path)['trips'], [trip() | {'user': None}])

    def test_new_samples_are_added_to_the_ones_there(self):
        db.save_trip(trip(), self.path)
        db.save_trip(trip(end=4000, samples=[[2, 720, 5, 20, 14, 4, 176, 13.6, 49, 23]]), self.path)
        saved = db.everything(self.path)['trips'][0]
        self.assertEqual([s[0] for s in saved['samples']], [0, 1, 2])
        self.assertEqual(saved['end'], 4000)

    def test_a_user_takes_over_the_guest_trips_and_only_those(self):
        db.save_trip(trip(), self.path)
        one = db.save_user('  Sam ', self.path)
        self.assertEqual((one['name'], one['trips']), ('Sam', 1))
        db.save_trip(trip(end=5000, user=None), self.path)  # a page that does not know yet
        self.assertEqual(db.everything(self.path)['trips'][0]['user'], one['id'])
        self.assertEqual(db.save_user('Alex', self.path)['trips'], 0)

    def test_nonsense_is_refused(self):
        db.save_user('Sam', self.path)
        for name in ('', '   ', 'x' * 41, None, 'SAM'):
            with self.assertRaises(db.Refused):
                db.save_user(name, self.path)
        for bad in ({}, trip(samples=[[0, 1]]), trip(user=99)):
            with self.assertRaises(db.Refused):
                db.save_trip(bad, self.path)
        self.assertEqual(db.everything(self.path)['trips'], [])

    def test_deleting_a_trip_leaves_nothing_behind(self):
        db.save_trip(trip(), self.path)
        db.delete_trip('1000', self.path)
        with db.opened(self.path) as d:
            for table in ('trips', 'samples', 'trip_codes'):
                self.assertEqual(d.execute(f'SELECT count(*) FROM {table}').fetchone()[0], 0)


if __name__ == '__main__':
    unittest.main()
