"""Run regression suites against disposable services, preserving real user accounts."""
import os,subprocess,sys
from local_test_service import local_service,ROOT
with local_service(seed=True) as (url,data):
    for script in sys.argv[1:] or ['browser_smoke.py','reader_experience_browser.py','hoopla_features_browser.py','catalog_readlisten_browser.py','documents_browser.py']:
        print('RUN',script,flush=True)
        args=[str(ROOT/'.venv-voice/Scripts/python.exe'),'-u',str(ROOT/'tests'/script)]
        if script=='browser_smoke.py':args+=['--url',url]
        subprocess.run(args,cwd=ROOT,env={**os.environ,'MIDAD_TEST_URL':url},check=True)
