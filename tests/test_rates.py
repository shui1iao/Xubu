import sys, tempfile, unittest, json, time
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import exchange_rates as fx
class Rates(unittest.TestCase):
 def setUp(self):self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup);self.p=Path(self.temp.name)
 def test_invalid(self):
  for rates in ({'CNY':0},{'CNY':float('nan')},{'USD':2},{'XX':3},{'CNY':True}):
   with self.assertRaises(ValueError):fx.validate({'base':'USD','date':'2026-12-04','rates':rates})
 def test_cache_and_outage(self):
  value={'base':'USD','date':fx.date.today().isoformat(),'rates':{'CNY':7}};x=fx.ExchangeRates(self.p)
  with patch.object(fx,'fetch_rates',return_value=value) as net:
   a=x.get();self.assertTrue(a['available']);self.assertEqual(net.call_count,1);x.get();self.assertEqual(net.call_count,1)
  self.assertEqual(self.p.joinpath('exchange-rates.json').stat().st_mode&0o777,0o600)
  y=fx.ExchangeRates(self.p);self.assertEqual(y.get()['rates']['CNY'],7);y.fetched_at=0;y.last_attempt=0
  with patch.object(fx,'fetch_rates',side_effect=OSError()):self.assertTrue(y.get()['stale'])
 def test_no_cache_outage(self):
  x=fx.ExchangeRates(self.p)
  with patch.object(fx,'fetch_rates',side_effect=OSError()):self.assertFalse(x.get()['available'])
if __name__=='__main__':unittest.main()
