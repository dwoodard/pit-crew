"""Turn the settings in .env into config.js, the only settings file the page can read.

The dev server serves config.js from .env on the fly. GitHub Pages has no build step,
so `just tag` writes the real file, which is then committed. Everything in it is public.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PLACEHOLDER = 'placeholder-20'


def tag(env=ROOT / '.env'):
    """The Amazon tag from .env, or an empty string."""
    if not env.exists():
        return ''
    found = re.search(r'^\s*AMAZON_TAG\s*=\s*["\']?([^"\'\s#]*)', env.read_text(), re.M)
    value = found[1] if found else ''
    if value and not re.fullmatch(r'[A-Za-z0-9-]+-\d{2}', value):
        raise ValueError(f'AMAZON_TAG in .env does not look like a tag: {value}')
    return value


def script(value):
    return f"// Written by `just tag` from .env. Public: the tag is part of every link.\nexport const AMAZON_TAG = '{value}';\n"


if __name__ == '__main__':
    try:
        value = tag()
    except ValueError as e:
        sys.exit(str(e))
    if value in ('', PLACEHOLDER):
        sys.exit('Put your real AMAZON_TAG in .env first.')
    (ROOT / 'config.js').write_text(script(value))
    print(f'config.js now uses {value}. Commit it to publish.')
