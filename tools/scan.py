"""List every live reading the car supports, with its current value.

Needs the app open and connected through tools/serve.py. Usage: python3 tools/scan.py <port>
"""
import re
import sys
import urllib.error
import urllib.request

PORT = None


def ask(command):
    req = urllib.request.Request(f'http://localhost:{PORT}/__run', command.encode(), {'X-Pit-Crew': '1'})
    try:
        return urllib.request.urlopen(req, timeout=30).read().decode()
    except urllib.error.HTTPError as e:
        sys.exit(f'{command}: {e.read().decode().strip()}')


def replies(text, head):
    """Data bytes of each reply line that starts with head, such as 410C."""
    out = []
    for line in re.split(r'[\r\n]+', text):
        line = re.sub(r'\s', '', line).replace('SEARCHING...', '')
        if line.startswith(head) and re.fullmatch(r'[0-9A-F]+', line):
            out.append(bytes.fromhex(line[len(head):len(line) // 2 * 2]))
    return out


def message(text):
    """One long reply as hex, joined from the adapter's numbered lines."""
    parts = [re.sub(r'\s', '', p) for p in re.split(r'[\r\n]+', text)]
    body = ''.join(p[2:] for p in parts if re.match(r'[0-9A-F]:', p))
    size = next((int(p, 16) for p in parts if re.fullmatch(r'[0-9A-F]{3}', p)), None)
    return body[:size * 2] if body and size else next((p for p in parts if p.startswith('46')), '')


def self_tests():
    """Rows of (monitor, test, unit code, value, low limit, high limit) from mode 06."""
    rows = []
    for monitor in supported(6):
        text = message(ask(f'06{monitor:02X}'))
        if not re.fullmatch(r'46([0-9A-F]{2})+', text):
            continue
        d = bytes.fromhex(text[2:])
        for i in range(0, len(d) - 8, 9):
            x = d[i:i + 9]
            rows.append((x[0], x[1], x[2], word(x[3:]), word(x[5:]), word(x[7:])))
    return rows


def supported(mode):
    found = set()
    for base in range(0, 0x100, 0x20):
        got = replies(ask(f'{mode:02X}{base:02X}'), f'{mode + 0x40:02X}{base:02X}')
        if mode == 9:
            got = [d[-4:] for d in got]  # some cars put an item count first
        here = {base + i + 1 for d in got for i in range(min(32, len(d) * 8)) if d[i // 8] >> (7 - i % 8) & 1}
        found |= here
        if base + 0x20 not in here:
            break
    return sorted(p for p in found if p % 0x20)


def word(d): return d[0] * 256 + d[1]
def pct(d): return f'{d[0] * 100 / 255:.1f} %'
def trim(d): return f'{d[0] / 1.28 - 100:+.1f} %'
def temp(d): return f'{(d[0] - 40) * 9 / 5 + 32:.0f} F'
def miles(d): return f'{word(d) * 0.621371:.0f} mi'
def minutes(d): return f'{word(d)} min'
def o2(d): return f'{d[0] / 200:.3f} V'
def ratio(d): return f'{word(d) / 32768:.3f} lambda'
def cat(d): return f'{(word(d) / 10 - 40) * 9 / 5 + 32:.0f} F'
def kpa(d): return f'{d[0]} kPa'
def torque(d): return f'{d[0] - 125} %'


FUEL = {1: 'open loop, warming up', 2: 'closed loop', 4: 'open loop, load', 8: 'open loop, fault', 16: 'closed loop, fault'}
STANDARD = {1: 'OBD-II (CARB)', 3: 'OBD and OBD-II', 6: 'EOBD', 7: 'EOBD and OBD-II'}
FUEL_TYPE = {1: 'gasoline', 2: 'methanol', 3: 'ethanol', 4: 'diesel'}

PIDS = {
    0x01: ('Check-engine light and stored code count', lambda d: f"light {'ON' if d[0] & 128 else 'off'}, {d[0] & 127} codes"),
    0x03: ('Fuel system status', lambda d: FUEL.get(d[0], f'code {d[0]}')),
    0x04: ('Engine load', pct),
    0x05: ('Coolant temperature', temp),
    0x06: ('Short-term fuel trim, bank 1', trim),
    0x07: ('Long-term fuel trim, bank 1', trim),
    0x08: ('Short-term fuel trim, bank 2', trim),
    0x09: ('Long-term fuel trim, bank 2', trim),
    0x0A: ('Fuel pressure', lambda d: f'{d[0] * 3} kPa'),
    0x0B: ('Intake manifold pressure', kpa),
    0x0C: ('Engine RPM', lambda d: f'{word(d) / 4:.0f} rpm'),
    0x0D: ('Vehicle speed', lambda d: f'{d[0] * 0.621371:.0f} mph'),
    0x0E: ('Ignition timing advance', lambda d: f'{d[0] / 2 - 64:.1f} deg'),
    0x0F: ('Intake air temperature', temp),
    0x10: ('Mass air flow', lambda d: f'{word(d) / 100:.2f} g/s'),
    0x11: ('Throttle position', pct),
    0x13: ('Oxygen sensors present', lambda d: f'{d[0].bit_count()} sensors'),
    **{0x14 + i: (f'Oxygen sensor, bank {i // 4 + 1} sensor {i % 4 + 1}', o2) for i in range(8)},
    0x1C: ('OBD standard', lambda d: STANDARD.get(d[0], f'code {d[0]}')),
    0x1F: ('Run time since engine start', lambda d: f'{word(d) // 60} min {word(d) % 60} s'),
    0x21: ('Distance driven with check-engine light on', miles),
    0x22: ('Fuel rail pressure (relative)', lambda d: f'{word(d) * 0.079:.0f} kPa'),
    0x23: ('Fuel rail pressure', lambda d: f'{word(d) * 10} kPa'),
    **{0x24 + i: (f'Air-fuel sensor {i + 1}, voltage type', ratio) for i in range(8)},
    0x2C: ('Commanded EGR', pct),
    0x2D: ('EGR error', trim),
    0x2E: ('Commanded evaporative purge', pct),
    0x2F: ('Fuel tank level', pct),
    0x30: ('Warm-ups since codes cleared', lambda d: str(d[0])),
    0x31: ('Distance since codes cleared', miles),
    0x32: ('Evaporative system vapor pressure', lambda d: f"{int.from_bytes(d[:2], 'big', signed=True) / 4:.1f} Pa"),
    0x33: ('Barometric pressure', kpa),
    **{0x34 + i: (f'Air-fuel sensor {i + 1}, current type', ratio) for i in range(8)},
    0x3C: ('Catalyst temperature, bank 1 sensor 1', cat),
    0x3D: ('Catalyst temperature, bank 2 sensor 1', cat),
    0x3E: ('Catalyst temperature, bank 1 sensor 2', cat),
    0x3F: ('Catalyst temperature, bank 2 sensor 2', cat),
    0x42: ('Control module voltage', lambda d: f'{word(d) / 1000:.2f} V'),
    0x43: ('Absolute engine load', lambda d: f'{word(d) * 100 / 255:.1f} %'),
    0x44: ('Commanded air-fuel ratio', ratio),
    0x45: ('Relative throttle position', pct),
    0x46: ('Outside air temperature', temp),
    0x47: ('Throttle position B', pct),
    0x48: ('Throttle position C', pct),
    0x49: ('Accelerator pedal position D', pct),
    0x4A: ('Accelerator pedal position E', pct),
    0x4B: ('Accelerator pedal position F', pct),
    0x4C: ('Commanded throttle', pct),
    0x4D: ('Run time with check-engine light on', minutes),
    0x4E: ('Time since codes cleared', minutes),
    0x51: ('Fuel type', lambda d: FUEL_TYPE.get(d[0], f'code {d[0]}')),
    0x52: ('Ethanol in fuel', pct),
    0x5A: ('Relative accelerator pedal position', pct),
    0x5C: ('Engine oil temperature', temp),
    0x5E: ('Fuel rate', lambda d: f'{word(d) / 20 * 0.264172:.2f} gal/h'),
    0x61: ('Requested torque', torque),
    0x62: ('Actual torque', torque),
    0x63: ('Reference torque', lambda d: f'{word(d)} Nm'),
    0xA6: ('Odometer', lambda d: f"{int.from_bytes(d[:4], 'big') / 10 * 0.621371:.0f} mi"),
}
INFO = {0x02: 'VIN', 0x04: 'Calibration ID', 0x06: 'Calibration check number', 0x08: 'Self-test counters',
        0x0A: 'Control module name', 0x0B: 'Self-test counters'}


MONITORS = {0x01: 'Oxygen sensor, bank 1 sensor 1', 0x02: 'Oxygen sensor, bank 1 sensor 2', 0x05: 'Oxygen sensor, bank 2 sensor 1',
            0x06: 'Oxygen sensor, bank 2 sensor 2', 0x21: 'Catalyst, bank 1', 0x22: 'Catalyst, bank 2', 0x31: 'EGR, bank 1', 0x32: 'EGR, bank 2',
            0x35: 'Valve timing, bank 1', 0x36: 'Valve timing, bank 2', 0x39: 'Fuel vapor leak, cap off', 0x3A: 'Fuel vapor leak, large',
            0x3B: 'Fuel vapor leak, small', 0x3C: 'Fuel vapor leak, very small', 0x3D: 'Vapor purge flow',
            0x41: 'Oxygen sensor heater, bank 1 sensor 1', 0x42: 'Oxygen sensor heater, bank 1 sensor 2',
            0x45: 'Oxygen sensor heater, bank 2 sensor 1', 0x46: 'Oxygen sensor heater, bank 2 sensor 2',
            0x81: 'Fuel system, bank 1', 0x82: 'Fuel system, bank 2', 0xA1: 'Misfire, all cylinders',
            **{0xA2 + i: f'Misfire, cylinder {i + 1}' for i in range(8)}}


def main():
    print('Protocol:', ask('ATDP').strip(), '\n\nLive readings')
    pids = supported(1)
    for pid in pids:
        name, decode = PIDS.get(pid, ('Not decoded', None))
        text = ask(f'01{pid:02X}')
        got = replies(text, f'41{pid:02X}')
        try:
            value = decode(got[0]) if got and decode else 'raw ' + repr(text)
        except IndexError:
            value = 'raw ' + repr(text)
        print(f'  {pid:02X}  {name:<46} {value}')
    print(f'  {len(pids)} readings\n\nCar information available (not read)')
    for pid in supported(9):
        print(f'  {pid:02X}  {INFO.get(pid, "Not decoded")}')
    print('\nSelf-test results (raw numbers; unit codes of 80 and up can be negative)')
    for monitor, test, unit, value, low, high in self_tests():
        verdict = 'check by hand' if unit >= 0x80 else 'pass' if low <= value <= high else 'FAIL'
        print(f'  {monitor:02X}  {MONITORS.get(monitor, "Not decoded"):<40} test {test:02X} unit {unit:02X}  value {value}  limits {low} to {high}  {verdict}')
    print('\nTrouble codes, raw replies')
    for command, name in (('03', 'Stored'), ('07', 'Pending'), ('0A', 'Permanent')):
        print(f'  {name}: {ask(command)!r}')


if __name__ == '__main__':
    PORT = sys.argv[1]
    main()
