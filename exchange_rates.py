"""Cached reference FX rates; display only, never changes ledger prices."""
import http.client
import json
import math
import os
import re
import threading
import time
from datetime import date, timedelta
from pathlib import Path

HOST = 'api.frankfurter.dev'
PATH = '/v1/latest?base=USD'
SOURCE = 'Frankfurter · ECB 参考汇率'


def validate(data):
    if not isinstance(data, dict) or data.get('base') != 'USD':
        raise ValueError('invalid base')
    day = date.fromisoformat(data['date'])
    if day > date.today() + timedelta(days=1) or day < date(2000, 1, 1):
        raise ValueError('invalid date')
    rates = data['rates']
    if not isinstance(rates, dict) or not 1 <= len(rates) <= 200:
        raise ValueError('invalid rates')
    clean = {'USD': 1.0}
    for code, value in rates.items():
        if not isinstance(code, str) or not re.fullmatch('[A-Z]{3}', code):
            raise ValueError('invalid currency')
        if isinstance(value, bool) or not isinstance(value, (float, int)) or not math.isfinite(value) or not 0 < value < 1e9:
            raise ValueError('invalid value')
        clean[code] = float(value)
    if clean['USD'] != 1:
        raise ValueError('invalid USD rate')
    return {'base': 'USD', 'date': day.isoformat(), 'rates': clean}


def fetch_rates():
    conn = http.client.HTTPSConnection(HOST, timeout=6)
    try:
        conn.request('GET', PATH, headers={'Accept': 'application/json', 'User-Agent': 'RenewalDesk/1.0'})
        response = conn.getresponse()
        body = response.read(65537)
        if response.status != 200 or len(body) > 65536:
            raise ValueError('rate service response')
        return validate(json.loads(body))
    finally:
        conn.close()


class ExchangeRates:
    def __init__(self, data_dir):
        self.path = Path(data_dir) / 'exchange-rates.json'
        self.lock = threading.Lock()
        self.data = None
        self.last_attempt = 0
        self.fetched_at = 0
        try:
            saved = json.loads(self.path.read_text())
            self.data = validate(saved)
            self.fetched_at = min(time.time(), float(saved.get('fetched_at', 0)))
        except (OSError, ValueError, TypeError, KeyError, OverflowError):
            self.data = None

    def get(self):
        with self.lock:
            now = time.time()
            if now - self.fetched_at > 6 * 3600 and now - self.last_attempt > 300:
                self.last_attempt = now
                try:
                    data = fetch_rates()
                    tmp = self.path.with_suffix('.tmp')
                    fd = os.open(tmp, os.O_CREAT | os.O_TRUNC | os.O_WRONLY, 0o600)
                    with os.fdopen(fd, 'w') as output:
                        json.dump({**data, 'fetched_at': now}, output)
                        output.flush()
                        os.fsync(output.fileno())
                    os.replace(tmp, self.path)
                    self.data, self.fetched_at = data, now
                except (OSError, ValueError, TypeError, KeyError, http.client.HTTPException):
                    pass
            if self.data is None:
                return {'available': False, 'rates': {}, 'source': SOURCE, 'message': '汇率暂未取得，继续显示原币金额。'}
            stale = now - self.fetched_at > 48 * 3600 or (date.today() - date.fromisoformat(self.data['date'])).days > 4
            return {**self.data, 'available': True, 'source': SOURCE, 'stale': stale,
                    'fetched_at': int(self.fetched_at), 'message': '使用缓存参考汇率' if stale else '仅作显示参考，不含手续费'}
