"""Build codes.json, the title of every shared P-code grouped by the part of the drawing it belongs to,
and details/P00.json to details/P34.json with what each code means, its causes, signs and related codes.

Usage: python3 tools/codes.py [generic.min.json]   (downloads the list when no file is given)
Source: OBDex, https://github.com/foerbsnavi/OBDex, data released under CC0 1.0.
"none" holds codes for things that are not drawn, such as hybrid parts and air conditioning.
"""
import json
import re
import sys
import urllib.request
from collections import defaultdict
from pathlib import Path

SOURCE = 'https://foerbsnavi.github.io/OBDex/generic.min.json'
ROOT = Path(__file__).resolve().parent.parent
OUT, DETAILS = ROOT / 'codes.json', ROOT / 'details'

# First match wins. "1" at the end of a part becomes 2 when the title names bank 2.
RULES = [(part, re.compile(pattern, re.I)) for part, pattern in [
    ('none', r'hybrid|\bEV\b|\bHV\b|high voltage (battery|system|power|contactor|interlock)|drive motor|traction|inverter|battery (charg|pack|module|energy|isolation|monitor|contactor)|\bcharg(er|ing) (coupler|port|system|station|connector|inlet)|on-?board charger|plug-?in|motor electronics|generator (phase|torque|speed|position|rotor)|DC/DC|charging stop|control pilot|proximity detection|fuel cell|hydrogen|auxiliary heater'),
    ('coolant', r'coolant pump|water pump|fan clutch|cooling fan'),
    ('air', r'supercharger|intake air (O2|oxygen)'),
    ('computer', r'immobili'),
    ('gearbox', r'transmission|\b(up|down)?shift|gear\b|gears\b|gear (lever|ratio|select|position|engag)|(?<!A/C )(?<!compressor )clutch|torque converter|\bTCM\b|\bTCC\b|\bTFT\b|\bTFP\b|pressure control solenoid|line pressure|(input|turbine|output|intermediate|counter) ?shaft|(input|output)/?\w* speed sensor|park/neutral|neutral|reverse|kick ?down|\bCVT\b|pulley|tap up|variator|\brange (sensor|switch)'),
    ('fuel', r'fuel (fill|door)|fuel system (leak|pressure)|diesel fuel'),
    ('none', r'\bA/C\b(?! voltage)|air condition|refrigerant|evaporator temp|power steering|steering|brake|cruise|four wheel|4WD|AWD|transfer case|differential|all wheel|axle|seat|starter|start(er)? (relay|switch)|ignition switch|key\b|door|hood|wiper|suspension|washer|cabin|blower|power take|\bPTO\b|trailer|airbag|horn|glow plug.*indicator'),
    ('engine', r'cylinder \d|(intake|exhaust) valve (control|timing)|deactivation'),
    ('exhaust', r'reductant|\bSCR\b|\bNOx\b|particulate|ozone|\bAIR system|secondary air'),
    ('o2a1', r'(O2|HO2S|oxygen|A/F).*sensor [23]\b|sensor [23]\b.*(O2|HO2S|oxygen|A/F)|post catalyst fuel trim'),
    ('cat1', r'catalyst'),
    ('mix1', r'\bO2\b|HO2S|oxygen|A/F|air.fuel ratio|fuel trim|system too (lean|rich)|too (lean|rich)|closed loop'),
    ('exhaust', r'reductant|\bDEF\b|\bSCR\b|\bNOx\b|ammonia|\bNH3\b|particulate|\bDPF\b|\bGPF\b|\bPM\b|soot|aftertreatment|after treatment|exhaust gas temp|\bEGT\b|exhaust (pressure|leak|back|flow|temperature)|exhaust(?!.*(cam|valve timing|valve control|rocker))|secondary air|hydrocarbon|muffler'),
    ('egr', r'\bEGR\b|exhaust gas recirc'),
    ('fuel', r'alternative fuel|fuel system sensor'),
    ('vapor', r'\bEVAP\b|evaporative|vapou?r|purge|\bvent\b|leak detection|fuel tank pressure|refuel'),
    ('fuel', r'fuel (level|pump|tank|cap|filler|composition|transfer|temperature|filter|quality|shutoff|cutoff)|water in fuel|low fuel|ethanol|\bCNG\b|\bLPG\b'),
    ('pedal', r'pedal position sensor/switch [D-I]\b|accelerator|\bAPP\b|pedal position [D-I]\b'),
    ('throttle', r'throttle|idle (control|air|speed)|\bIAC\b'),
    ('coolant', r'coolant|thermostat|cooling fan|\bfan\b|radiator|water pump|overtemp|engine cooling'),
    ('air', r'mass (or volume )?air|\bMAF\b|manifold|intake air|charge air|turbo|supercharger|boost|wastegate|barometric|air filter|air intake|intercooler|air flow|air cleaner|\bPCV\b|ambient air|humidity|swirl|tumble|intake (pressure|resonance)|crankcase'),
    ('light', r'\bMIL\b|malfunction indicator|check engine|warning (lamp|light)|indicator (lamp|light)|lamp|gauge|instrument'),
    ('speed', r'vehicle speed|wheel speed|vehicle overspeed|\bVSS\b'),
    ('battery', r'battery|system voltage|generator|alternator|charging'),
    ('engine', r'cylinder|injector|injection|ignition|\bcoil\b|cam(shaft)?\b|crank|knock|engine oil|oil (pressure|temp|level|pump|life)|glow plug|rocker|misfire|fuel (rail|pressure|metering|volume|delivery|timing|injector)|piston|engine (speed|position|torque|mount|shutdown|off|over|stall|power|start)|valve (timing|lift)|compression|timing|combustion|detonation|\bVVT\b|torque'),
    ('computer', r'control module|\b(ECM|PCM|TCM|FICM)\b|memory|\bRAM\b|\bROM\b|processor|software|programm|calibration|reference voltage|power relay|serial|communication|immobili|\bVIN\b|actuator supply|sensor (power )?supply|internal|voltage|analog|A/D|datalink|ground'),
]]


def part_of(code, title):
    if 'P0700' <= code <= 'P09FF':
        return 'gearbox'
    if 'P0A00' <= code <= 'P0FFF':
        return 'none'
    for part, rule in RULES:
        if rule.search(title):
            second = re.search(r'bank 2|\bB2S\d', title, re.I)
            if part == 'o2a1':
                return 'o2b' if second else 'o2a'
            return part[:-1] + '2' if second and part in ('cat1', 'mix1') else part
    return 'none'


def main():
    raw = Path(sys.argv[1]).read_bytes() if len(sys.argv) > 1 else urllib.request.urlopen(SOURCE, timeout=120).read()
    parts, details = defaultdict(dict), defaultdict(dict)
    for entry in json.loads(raw):
        code, title = entry['code'], re.sub(r' - Duplicate Listing.*', '', ' '.join(entry['title']['en'].split()))
        if re.fullmatch(r'P[0-3][0-9A-F]{3}', code):
            parts[part_of(code, title)][code] = title
            causes = [[c['label']['en'], c.get('likelihood', '')] for c in entry.get('common_causes', [])]
            signs = [s['en'] for s in entry.get('symptoms', [])]
            details[code[:3]][code] = [entry['description']['en'], causes, signs, [c for c in entry.get('related_codes', []) if c[0] == 'P']]
    total = sum(map(len, parts.values()))
    if total < 7000:
        raise SystemExit(f'Only {total} codes found, so codes.json was not changed')
    OUT.write_text(json.dumps({p: dict(sorted(parts[p].items())) for p in sorted(parts)}, ensure_ascii=False, separators=(',', ':')) + '\n')
    DETAILS.mkdir(exist_ok=True)
    for name, codes in details.items():
        (DETAILS / f'{name}.json').write_text(json.dumps(dict(sorted(codes.items())), ensure_ascii=False, separators=(',', ':')) + '\n')
    print(total, 'codes:', ', '.join(f'{p} {len(c)}' for p, c in sorted(parts.items())))


if __name__ == '__main__':
    main()
