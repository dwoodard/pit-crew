port := "5173"

# List commands
default:
    @just --list

# Serve the app and open it in your regular Chrome (Ctrl+C to stop)
dev:
    @(sleep 1; just port={{port}} open) &
    python3 tools/serve.py {{port}}

# Open the app in Chrome, which supports Web Bluetooth
open:
    open -a "Google Chrome" http://localhost:{{port}}/

# Print the text, adapter log and errors of every open app tab
look:
    @curl -sS http://localhost:{{port}}/__look

# List every reading the connected car supports, with current values
scan:
    @python3 tools/scan.py {{port}}

# Copy the Amazon tag from .env into config.js, which the published site uses
tag:
    @python3 tools/config.py

# Give the app a new version before publishing, so browsers do not mix old and new files
version n:
    @perl -pi -e 's/<small>v\d+</<small>v{{n}}</; s/\?v=\d+/?v={{n}}/g' index.html

# Run the tests
test:
    node --test tests/*.test.mjs
    python3 -m unittest discover -s tests -p '*_test.py'

# List the users and trips in the local database
trips:
    @python3 -c "import sys; sys.path.insert(0, 'tools'); import db; d = db.everything(); names = {u['id']: u['name'] for u in d['users']}; print('Users:', ', '.join(names.values()) or 'none'); [print(names.get(t['user'], 'Guest'), t['id'], t.get('name', ''), round(t['miles'], 1), 'mi', *t['codes']) for t in d['trips']]"

# Sum up the session: connection, latest readings, errors and recent traffic
status:
    @curl -sS http://localhost:{{port}}/__status

# Open the app with a simulated vehicle: idle, rev, wake, drive, off, faults, misfire, battery or pickup
demo scene="idle":
    open -a "Google Chrome" "http://localhost:{{port}}/?demo={{scene}}"
