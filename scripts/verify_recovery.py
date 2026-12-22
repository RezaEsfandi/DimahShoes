"""Exercise backup/restore only on a deliberately disposable production stack."""
import argparse
import base64
import json
import subprocess
import uuid

from production import ROOT, backup, compose_base, preflight, read_env, require_verification_project, restore, run, run_smoke
from verify_production import PNG


RECOVERY_FIXTURE = r'''
import base64, json, shutil, sys
from pathlib import Path
from accounts.models import SiteSetting
data = json.load(sys.stdin)
folder = Path('/app/media') / data['folder']
assert folder.parent == Path('/app/media') and folder.name.startswith('_recovery_')
marker = data['marker']
assert marker.startswith('recovery-verification-')
if data['action'] == 'setup':
    folder.mkdir(mode=0o755)
    (folder/'original.png').write_bytes(base64.b64decode(data['image']))
    SiteSetting.objects.create(key=marker, value={'phase':'before-backup'})
elif data['action'] == 'mutate':
    SiteSetting.objects.filter(key=marker).update(value={'phase':'after-backup'})
    (folder/'original.png').unlink()
    (folder/'added-after-backup.png').write_bytes(b'added after backup')
elif data['action'] == 'check':
    assert SiteSetting.objects.get(key=marker).value == {'phase':'before-backup'}, 'Database did not recover its snapshot'
    assert (folder/'original.png').read_bytes() == base64.b64decode(data['image']), 'Original media was not restored'
    assert not (folder/'added-after-backup.png').exists(), 'Post-snapshot media survived replacement'
elif data['action'] == 'cleanup':
    SiteSetting.objects.filter(key=marker).delete()
    shutil.rmtree(folder)
else:
    raise AssertionError('Unknown recovery verification action')
'''


def verify_recovery(env_file, project):
    require_verification_project(project)
    values = read_env(env_file)
    preflight(values)
    base = compose_base(env_file, project)
    nonce = uuid.uuid4().hex
    data = {'folder': '_recovery_' + nonce, 'marker': 'recovery-verification-' + nonce,
            'image': base64.b64encode(PNG).decode('ascii')}
    destination = ROOT / '.local' / 'verification-backups' / project / nonce

    def fixture(action):
        run(base + ['exec', '-T', 'backend', 'python', 'manage.py', 'shell', '-c', RECOVERY_FIXTURE],
            input=json.dumps({**data, 'action': action}).encode(), stdout=subprocess.DEVNULL)

    fixture('setup')
    backup(base, destination, project)
    fixture('mutate')
    restore(base, destination, project, project)
    fixture('check')
    run_smoke(values)
    fixture('cleanup')
    print('[OK] Database and media backup/restore recovered the snapshot and removed later media; selected stack is healthy')
    print('[OK] Private verification backup retained under .local/verification-backups/')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--env-file', required=True)
    parser.add_argument('--project', required=True)
    args = parser.parse_args()
    verify_recovery(args.env_file, args.project)


if __name__ == '__main__':
    main()
