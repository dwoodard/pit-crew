# Pit Crew

See what your car is telling you. Live readings, trouble codes and self-test results for the Vgate vLinker MC+ OBD adapter, over Web Bluetooth.

On iPhone, open https://dwoodard.github.io/pit-crew/ in the Bluefy browser. On a computer, use Chrome.
No car nearby? Try https://dwoodard.github.io/pit-crew/?demo=idle

- The app only reads. It never clears codes or changes anything in the car.
- Trips are saved on your device and are not sent anywhere.
- To pick the right drawing, it sends the model part of the VIN to the NHTSA vehicle database, never the serial number.
- Links to parts open an Amazon search. Tapping one sends the car's year, make, model and engine to Amazon. Nothing is sent until you tap.
- As an Amazon Associate I earn from qualifying purchases.

## Working on it

Run `just` to list the commands. `just dev` serves the app, `just demo` opens it with a simulated car, and `just test` runs the tests.

| File | What it does |
|---|---|
| `index.html` | Page and Bluetooth connection |
| `app.js` | Chooses the screen, polls the car |
| `views.js` | The words and numbers on each screen |
| `drawing.js` | The car and the camera |
| `range.js` | Distance left, from fuel level, tank size and miles per gallon |
| `gauge.js` | The tachometer and the last 30 seconds on the driving screen |
| `readings.js`, `vehicle.js` | Decoding, codes, vehicle type |
| `mode.js`, `history.js`, `trips.js` | What counts as a new problem, graphs, saved trips |
| `demo.js` | The simulated car |
| `shop.js`, `config.js` | Links to parts on Amazon, and the tag they use |
| `codes.json` | Title and part of every shared P-code, made by `tools/codes.py` from [OBDex](https://github.com/foerbsnavi/OBDex) (CC0) |
| `details/` | What each code means, its causes and signs, loaded when a code is opened. Same source |

### Publishing a change

Run `just version 14` (the next number) with every change that is published. It puts the number in every file address, so browsers do not run new files with old ones.

### Users and trips

`just dev` keeps users and trips in `pitcrew.db` (SQLite, not in git). Without a user, trips belong to the guest. "Save as a user" on the Trips tab creates one and moves the guest's trips to it. There are no passwords, because this is for local development. `just trips` lists what is saved. The published site has no server, so it keeps trips in the browser and has no users.

### Amazon tag

Copy `.env.example` to `.env` and set `AMAZON_TAG`. `just dev` uses it right away. To publish it, run `just tag` and commit `config.js`. Without a tag there are no links.

The design is in `design/pit-crew.figcraft`.
