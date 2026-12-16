#!/usr/bin/env python3
"""Deploy the tatudragon site (assets-only Worker `tatudragon`) with wrangler.

The Cloudflare token is obtained as a surrogate via custom.cloudflare's
dynamic_credentials and passed to wrangler only via environment variables
in this process. It is never printed or written to any file.
Same approach as ~/workspace/deploy-officialsites.py.
"""
import os
import subprocess
import sys

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import dynamic_credential_entry

REPO = os.path.dirname(os.path.abspath(__file__))
ACCOUNT_ID = "18e7fb5afd29dd4d2a31dd1b52d8e487"

entry = dynamic_credential_entry("custom.cloudflare")
surrogate = str(entry["surrogate"]).strip()
if not surrogate.startswith("hsurr:"):
    raise SystemExit("unexpected surrogate format")

env = dict(os.environ)
env["CLOUDFLARE_API_TOKEN"] = surrogate
env["CLOUDFLARE_ACCOUNT_ID"] = ACCOUNT_ID

result = subprocess.run(
    ["npx", "wrangler", "deploy"],
    cwd=REPO,
    env=env,
)
sys.exit(result.returncode)
