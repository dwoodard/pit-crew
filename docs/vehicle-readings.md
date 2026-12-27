# What the car reports

2013 Acura TL SH-AWD, read through the vLinker MC+ on 2026-12-27 at idle.
The model comes from the VIN's first characters and the engine computer's part number.
Run `just scan` while connected for current values. IDs are standard OBD-II mode 01 unless noted.

## Live readings (42)

| ID | Reading | Value |
|---|---|---|
| 01 | Check-engine light and stored code count | light off, 1 codes |
| 03 | Fuel system status | closed loop |
| 04 | Engine load | 19.2 % |
| 05 | Coolant temperature | 178 F |
| 06 | Short-term fuel trim, bank 1 | +1.6 % |
| 07 | Long-term fuel trim, bank 1 | -1.6 % |
| 08 | Short-term fuel trim, bank 2 | +3.9 % |
| 09 | Long-term fuel trim, bank 2 | +1.6 % |
| 0B | Intake manifold pressure | 22 kPa |
| 0C | Engine RPM | 705 rpm |
| 0D | Vehicle speed | 0 mph |
| 0E | Ignition timing advance | 10.5 deg |
| 0F | Intake air temperature | 151 F |
| 10 | Mass air flow | 3.27 g/s |
| 11 | Throttle position | 13.7 % |
| 13 | Oxygen sensors present | 4 sensors |
| 15 | Oxygen sensor, bank 1 sensor 2 | 0.685 V |
| 19 | Oxygen sensor, bank 2 sensor 2 | 0.660 V |
| 1C | OBD standard | OBD-II (CARB) |
| 1F | Run time since engine start | 30 min 19 s |
| 21 | Distance driven with check-engine light on | 155 mi |
| 2C | Commanded EGR | 0.0 % |
| 2D | EGR error | +0.0 % |
| 2E | Commanded evaporative purge | 22.7 % |
| 2F | Fuel tank level | 49.0 % |
| 30 | Warm-ups since codes cleared | 158 |
| 31 | Distance since codes cleared | 1879 mi |
| 32 | Evaporative system vapor pressure | -239.2 Pa |
| 33 | Barometric pressure | 87 kPa |
| 34 | Air-fuel sensor 1, current type | 0.999 lambda |
| 38 | Air-fuel sensor 5, current type | 1.008 lambda |
| 3C | Catalyst temperature, bank 1 sensor 1 | 999 F |
| 3D | Catalyst temperature, bank 2 sensor 1 | 999 F |
| 41 | Self-test status this drive | some tests unfinished (`00 07 E1 A5`) |
| 42 | Control module voltage | 13.86 V |
| 43 | Absolute engine load | 12.5 % |
| 44 | Commanded air-fuel ratio | 1.013 lambda |
| 45 | Relative throttle position | 3.1 % |
| 47 | Throttle position B | 31.0 % |
| 49 | Accelerator pedal position D | 19.2 % |
| 4A | Accelerator pedal position E | 9.0 % |
| 4C | Commanded throttle | 3.5 % |

The adapter also reports its own supply voltage (`ATRV`), 13.5 V.

## Trouble codes

- Stored: P0430, catalyst efficiency below threshold, bank 2
- Pending: none
- Permanent: none
- Check-engine light: off

## Snapshot saved when P0430 was set (mode 02)

| Reading | Value |
|---|---|
| Vehicle speed | 46 mph |
| Engine RPM | 1,245 rpm |
| Engine load | 76.9 % |
| Mass air flow | 21.98 g/s |
| Intake manifold pressure | 66 kPa |
| Throttle position | 21.6 % |
| Ignition timing advance | -2.0 deg |
| Coolant temperature | 187 F |
| Intake air temperature | 154 F |
| Fuel trim, bank 1 short / long | -1.6 % / -0.8 % |
| Fuel trim, bank 2 short / long | +2.3 % / +2.3 % |
| Run time since engine start | 9 min 43 s |

The snapshot also holds 2C, 2D, 2E, 2F, 33, 42, 43, 44, 45, 47, 49, 4A and 4C, which have not been read.

## Car information (mode 09)

| ID | Item | Value |
|---|---|---|
| 02 | VIN | available, left out on purpose |
| 04 | Calibration ID | 37805-RK2-A960 |
| 06 | Calibration check number | 3268CD98 |
| 08 | Self-test counters | see below |
| 0A | Control module name | PCM-PowertrainCtrl |

| Self-test | Finished | Chances to run |
|---|---|---|
| Catalyst, bank 1 | 6,300 | 6,771 |
| Catalyst, bank 2 | 5,654 | 6,771 |
| Front oxygen sensor, bank 1 | 5,033 | 6,771 |
| Front oxygen sensor, bank 2 | 4,972 | 6,771 |
| EGR or valve timing | 3,847 | 6,771 |
| Evaporative system | 1,003 | 1,996 |
| Rear oxygen sensor, bank 1 | 6,886 | 6,789 |
| Rear oxygen sensor, bank 2 | 6,880 | 6,789 |

Ignition cycles: 20,032.

## Self-test results (mode 06)

Read 2026-12-27 at 14:05. Every test with limits passed. The ones that matter for P0430:

| Test | Bank 1 | Bank 2 | Limit |
|---|---|---|---|
| Catalyst (21/22, test A1) | 0 | 2280 | 3000 at most |
| Rear oxygen sensor (02/06, test 9E) | 107 | 59 | 50 at least |
| Rear oxygen sensor (02/06, test 9D) | 46 | 43 | 442 / 420 at most |

Bank 2 passes both, but sits much closer to the limit than bank 1. What test 9E measures is
Acura-specific and not confirmed. Misfire counts: 6 on cylinder 1 (test 0B), 0 on the rest.
Run `just scan` for the full list.

## Not read yet

- Acura-specific readings, such as transmission temperature. Support is unknown.
