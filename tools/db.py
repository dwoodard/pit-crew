"""Users and trips in pitcrew.db, kept by the local server. The published site has no server and does not use this.

A trip without a user belongs to the guest. There are no passwords: anyone who can open the page on this
computer can pick any user. The VIN is never stored, only the model part of it.
"""
import json
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path

PATH = Path(__file__).resolve().parent.parent / 'pitcrew.db'
# Columns of a sample, in the order of FIELDS in trips.js
FIELDS = ['rpm', 'mph', 'load', 'throttle', 'air', 'coolant', 'volts', 'fuel', 'manifold']
CORE = {'id', 'start', 'end', 'miles', 'samples', 'events', 'codes', 'code', 'name', 'kind', 'user'}

SCHEMA = f"""
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,
  user_id INTEGER REFERENCES users(id),
  start INTEGER NOT NULL,
  end INTEGER NOT NULL,
  miles REAL NOT NULL,
  car_code TEXT,
  car_name TEXT,
  car_kind TEXT,
  more TEXT NOT NULL DEFAULT '{{}}'
);
CREATE TABLE IF NOT EXISTS samples (
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  second INTEGER NOT NULL,
  {', '.join(f + ' REAL' for f in FIELDS)},
  PRIMARY KEY (trip_id, second)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS trip_codes (
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  second INTEGER,
  PRIMARY KEY (trip_id, code)
);
"""


class Refused(ValueError):
    """The request makes no sense, with a reason that can be shown."""


@contextmanager
def opened(path=None):
    db = sqlite3.connect(path or PATH, timeout=5)
    try:
        db.execute('PRAGMA foreign_keys = ON')
        db.executescript(SCHEMA)
        with db:
            yield db
    finally:
        db.close()


def everything(path=None):
    """All users and trips, in the shape the page uses."""
    with opened(path) as db:
        users = [{'id': i, 'name': n} for i, n in db.execute('SELECT id, name FROM users ORDER BY name')]
        trips = {}
        for id, user, start, end, miles, code, name, kind, more in db.execute(
                'SELECT id, user_id, start, end, miles, car_code, car_name, car_kind, more FROM trips ORDER BY start DESC'):
            trip = json.loads(more) | {'id': id, 'user': user, 'start': start, 'end': end, 'miles': miles, 'samples': [], 'events': [], 'codes': []}
            trips[id] = trip | {k: v for k, v in (('code', code), ('name', name), ('kind', kind)) if v is not None}
        for id, *sample in db.execute(f"SELECT trip_id, second, {', '.join(FIELDS)} FROM samples ORDER BY trip_id, second"):
            trips[id]['samples'].append(sample)
        for id, code, second in db.execute('SELECT trip_id, code, second FROM trip_codes ORDER BY trip_id, second, rowid'):
            trips[id]['codes'].append(code)
            if second is not None:
                trips[id]['events'].append([second, code])
        return {'users': users, 'trips': list(trips.values())}


def save_trip(trip, path=None):
    """Adds or updates a trip. samples may hold only the ones that are new."""
    try:
        id, user = str(trip['id']), trip.get('user')
        row = (id, user, int(trip['start']), int(trip['end']), float(trip['miles']), trip.get('code'), trip.get('name'), trip.get('kind'),
               json.dumps({k: v for k, v in trip.items() if k not in CORE}))
        samples = [(id, *s) for s in trip['samples']]
        if any(len(s) != len(FIELDS) + 2 for s in samples):
            raise Refused('A sample has the wrong number of values')
        seen = {code: second for second, code in trip.get('events', [])}
        codes = [(id, str(code), seen.get(code)) for code in trip.get('codes', [])]
    except (KeyError, TypeError) as e:
        raise Refused(f'Not a trip: {e}') from e
    with opened(path) as db:
        if user is not None and not db.execute('SELECT 1 FROM users WHERE id = ?', (user,)).fetchone():
            raise Refused('No such user')
        db.execute("""INSERT INTO trips VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET end = excluded.end, miles = excluded.miles,
            car_code = excluded.car_code, car_name = excluded.car_name, car_kind = excluded.car_kind, more = excluded.more""", row)
        db.executemany(f"INSERT OR REPLACE INTO samples VALUES ({', '.join('?' * (len(FIELDS) + 2))})", samples)
        db.executemany('INSERT OR IGNORE INTO trip_codes VALUES (?, ?, ?)', codes)


def delete_trip(id, path=None):
    with opened(path) as db:
        db.execute('DELETE FROM trips WHERE id = ?', (str(id),))


def save_user(name, path=None):
    """Creates a user, who takes over the guest's trips."""
    name = ' '.join(str(name or '').split())
    if not 1 <= len(name) <= 40:
        raise Refused('Give a name of 1 to 40 characters')
    with opened(path) as db:
        try:
            id = db.execute('INSERT INTO users (name, created) VALUES (?, ?)', (name, int(time.time() * 1000))).lastrowid
        except sqlite3.IntegrityError as e:
            raise Refused('That name is taken') from e
        moved = db.execute('UPDATE trips SET user_id = ? WHERE user_id IS NULL', (id,)).rowcount
        return {'id': id, 'name': name, 'trips': moved}
