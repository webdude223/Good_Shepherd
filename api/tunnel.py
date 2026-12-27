import json
import time
from pathlib import Path


def status(path=Path('/exchange/out/status.json')):
    try:
        data = json.loads(path.read_text())
        age = time.time() - data['time']
        if not 0 <= age <= 15:
            return {'state': 'stale'}
        return {'state': 'connected' if data['ok'] is True else 'no reply',
                'ms': round(float(data['ms']), 2) if data['ok'] else None,
                'successes': int(data['successes']), 'attempts': int(data['attempts']),
                'age': int(age)}
    except (OSError, KeyError, TypeError, ValueError, OverflowError):
        return {'state': 'unavailable'}
