port := "5173"

# List commands
default:
    @just --list

# Serve the app at http://localhost:5173 (Ctrl+C to stop)
serve:
    python3 -m http.server {{port}} --bind 127.0.0.1

# Open the app in Chrome, which supports Web Bluetooth
open:
    open -a "Google Chrome" http://localhost:{{port}}/
