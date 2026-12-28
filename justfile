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

# Run the tests
test:
    node --test tests/*.test.mjs

# Sum up the session: connection, latest readings, errors and recent traffic
status:
    @curl -sS http://localhost:{{port}}/__status

# Open the app with a simulated vehicle: idle, drive, off, faults or pickup
demo scene="drive":
    open -a "Google Chrome" "http://localhost:{{port}}/?demo={{scene}}"
