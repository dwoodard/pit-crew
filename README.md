# Pit Crew

See what your car is telling you. Live readings, trouble codes and self-test results for the Vgate vLinker MC+ OBD adapter, over Web Bluetooth.

On iPhone, open https://dwoodard.github.io/pit-crew/ in the Bluefy browser. On a computer, use Chrome.
No car nearby? Try https://dwoodard.github.io/pit-crew/?demo=drive

- The app only reads. It never clears codes or changes anything in the car.
- Trips are saved on your device and are not sent anywhere.
- To pick the right drawing, it sends the model part of the VIN to the NHTSA vehicle database, never the serial number.

## Working on it

Run `just` to list the commands. `just dev` serves the app, `just demo` opens it with a simulated car, and `just test` runs the tests.

| File | What it does |
|---|---|
| `index.html` | Page and Bluetooth connection |
| `app.js` | Chooses the screen, polls the car |
| `views.js` | The words and numbers on each screen |
| `drawing.js` | The car and the camera |
| `readings.js`, `vehicle.js` | Decoding, codes, vehicle type |
| `mode.js`, `history.js`, `trips.js` | Driving and alerts, graphs, saved trips |
| `demo.js` | The simulated car |
| `codes.json` | Title and part of every shared P-code, made by `tools/codes.py` from [OBDex](https://github.com/foerbsnavi/OBDex) (CC0) |
| `details/` | What each code means, its causes and signs, loaded when a code is opened. Same source |

The design is in `design/pit-crew.figcraft`.
