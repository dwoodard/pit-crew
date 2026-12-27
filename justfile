port := "5173"

# List commands
default:
    @just --list

# Serve the app at http://localhost:5173 (Ctrl+C to stop)
dev:
    python3 -m http.server {{port}} --bind 127.0.0.1

# Open the app in Chrome, which supports Web Bluetooth
open:
    open -a "Google Chrome" http://localhost:{{port}}/

debug_port := "9222"

# Open the app in a separate Chrome window that `just look` can read
debug:
    open -na "Google Chrome" --args --remote-debugging-port={{debug_port}} --user-data-dir="$HOME/.cache/pit-crew-chrome" --no-first-run --no-default-browser-check http://localhost:{{port}}/

# Print the debug window's page, adapter log and console, and save a screenshot
look:
    @node tools/look.mjs {{debug_port}} {{port}} /tmp/pit-crew.png
