"""VPS-only executor for the user's exact cache + catalog-model approval.

Never connects to HARMAS. No SQL DDL/DML or SKU/stock update path exists.
Builds a separate copy of the latest release; old release remains rollback.
Credentials stay on the VPS: Next reads the existing private env file via symlink.
"""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import pwd
import shlex
import shutil
import signal
import socket
import subprocess
import time
import urllib.request
import zipfile

ROOT = Path('/var/www/ofissio.com')
RELEASES = ROOT / 'releases'
PATCH_SHA = '0aa43d6c4bd4cf9acbdb5d8e36ada104c560cd26a8db4a135f547369a0721338'
BUNDLE_SHA = '3e9063f92f197147f2cd561a7562846dd98160bc3a4e341f91e36edb3b770255'
LOCK_SHA = 'f085ef0a2f5a1fed02d7c82a954bff4a650111a14d536b92d4451aa994580a76'
CACHE_PATHS = [RELEASES / name / '.next/cache/webpack' for name in (
    '20261108-ofistant-sleeves-95af5fff', '20261108-ofistant-sleeves-b8f9b8c8')]
FILES = ['src/features/catalog-taxonomy/catalog-product-search.service.ts',
         'src/features/catalog-taxonomy/catalog-taxonomy.types.ts']
NODE = '/opt/ofissio-node22/bin/node'
CANDIDATE = RELEASES / '20261114-catalog-model-code-0aa43d6c'
MIN_FREE = 4 * 1024 ** 3


def digest(data):
    return hashlib.sha256(data).hexdigest()


def run(args, **kwargs):
    return subprocess.run(args, check=True, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE, **kwargs).stdout


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--execute-approved', action='store_true', required=True)
    parser.add_argument('--directory', required=True)
    args = parser.parse_args()
    assert os.geteuid() == 0 and socket.gethostname().split('.')[0] == 'srv1989643', 'VPS identity mismatch'
    folder = Path(args.directory).resolve()
    assert folder == ROOT / 'maintenance/harmas-model-code-20261114', 'Unexpected execution directory'
    approval_file = folder / 'approval.json'
    approval = json.loads(approval_file.read_text())
    assert approval['approved'] is True and approval['consumed'] is False, 'Missing/consumed approval'
    assert approval['user_confirmation'] == 'Setuju cache terbatas + rilis API Ofissio'
    assert approval['host'] == '187.53.142.187' and approval['patch_sha256'] == PATCH_SHA
    assert approval['bundle_sha256'] == BUNDLE_SHA
    assert approval['cache_paths'] == [str(p) for p in CACHE_PATHS]
    assert approval['harmas_migration_approved'] is False and approval['harmas_deployment_approved'] is False
    lock = (folder / 'execution.lock').open('a')
    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    state = {'started_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
             'harmas_modified': False, 'sql_write_executed': False, 'deployed': False}

    def status(phase, **updates):
        state.update(phase=phase, updated_at=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), **updates)
        temp = folder / 'status.tmp'
        temp.write_text(json.dumps(state, indent=2) + '\n')
        temp.chmod(0o600)
        temp.replace(folder / 'status.json')

    def same_source(base, expected):
        assert (ROOT / 'current').resolve() == base, 'Active release changed; stop before promotion'
        assert {f: digest((base / f).read_bytes()) for f in FILES} == expected, 'Source file baseline changed'

    def inventory():
        wp = ['wp', '--allow-root', '--path=/var/www/ofissio-woocommerce/public']
        prefix = run(wp + ['config', 'get', 'table_prefix'], text=True).strip()
        assert prefix and all(c.isalnum() or c == '_' for c in prefix)
        query = f"""START TRANSACTION READ ONLY;
SELECT p.ID,p.post_status,MAX(CASE WHEN m.meta_key='_sku' THEN m.meta_value END),MAX(CASE WHEN m.meta_key='ofissio_model_code' THEN m.meta_value END),MAX(CASE WHEN m.meta_key='_stock' THEN m.meta_value END),MAX(CASE WHEN m.meta_key='_manage_stock' THEN m.meta_value END)
FROM {prefix}posts p LEFT JOIN {prefix}postmeta m ON m.post_id=p.ID AND m.meta_key IN ('_sku','ofissio_model_code','_stock','_manage_stock')
WHERE p.ID=728 OR p.post_parent=728 AND p.post_type='product_variation' GROUP BY p.ID ORDER BY p.ID; COMMIT;"""
        return run(wp + ['db', 'query', query, '--batch', '--skip-column-names'], text=True)

    def api(port, query, require_model=False):
        url = f'http://127.0.0.1:{port}/api/catalog/search?q={query}'
        req = urllib.request.Request(url, headers={'Host': 'ofissio.com', 'X-Forwarded-Proto': 'https'})
        with urllib.request.urlopen(req, timeout=40) as response:
            assert response.status == 200
            result = json.load(response)
        assert result.get('ok') is True and isinstance(result.get('result', {}).get('products'), list)
        products = result['result']['products']
        if query == 'KK-013':
            product = next(p for p in products if p['id'] == 'wc-728')
            assert product['sku'] == 'OFS-5003a91c-e364-4474-b66c-1ae8b9816f04'
            if require_model:
                assert product.get('modelCode') == 'KK-013', 'Missing/wrong modelCode'
        return {p['id']: {k: p.get(k) for k in ('id', 'sku', 'name', 'slug', 'mainImage', 'material', 'regularPrice')} for p in products}

    candidate_process = None
    promoted = False
    base = None
    try:
        status('PREFLIGHT')
        bundle_file = folder / 'patch.zip'
        assert digest(bundle_file.read_bytes()) == BUNDLE_SHA, 'Bundle mismatch'
        bundle = zipfile.ZipFile(bundle_file)
        manifest = json.loads(bundle.read('manifest.json'))
        assert manifest['patch_sha256'] == PATCH_SHA and digest(bundle.read('model-code.patch')) == PATCH_SHA
        assert sorted(bundle.namelist()) == sorted(['manifest.json', 'model-code.patch'] +
            ['patched/' + f for f in FILES] + ['rollback/' + f for f in FILES])
        assert (ROOT / 'current').is_symlink()
        base = (ROOT / 'current').resolve()
        assert base.is_relative_to(RELEASES) and not CANDIDATE.exists(), 'Unsafe/existing candidate'
        original_hashes = manifest['original_sha256']
        same_source(base, original_hashes)
        assert digest((base / 'package-lock.json').read_bytes()) == LOCK_SHA
        assert run(['systemctl', 'is-active', 'ofissio.service'], text=True).strip() == 'active'
        baseline_inventory = inventory()
        baseline_api = {q: api(8000, q) for q in ('KK-013', 'KS-003', 'SN')}
        for cache in CACHE_PATHS:
            assert cache.is_dir() and cache.resolve() == cache and cache.name == 'webpack'
            assert not cache.is_relative_to(base) and not cache.is_relative_to(CANDIDATE)
            assert all(not p.is_symlink() for p in [cache, cache.parent, cache.parent.parent, cache.parent.parent.parent])
            for proc in Path('/proc').glob('[0-9]*'):
                try:
                    command = (proc / 'cmdline').read_bytes().replace(b'\0', b' ')
                    cwd = (proc / 'cwd').resolve()
                    if b'build' in command and (str(cache.parents[2]).encode() in command or cwd.is_relative_to(cache.parents[2])):
                        raise RuntimeError('An approved old release still has an active build')
                except (FileNotFoundError, PermissionError, ProcessLookupError):
                    continue
        rollback = folder / 'rollback-original'
        for file in FILES:
            dest = rollback / file
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(base / file, dest)
        status('PREFLIGHT_VERIFIED', base_release=str(base), previous_plan_base=manifest['base_release'],
               rebased_to_latest=manifest['base_release'] != str(base), inventory_before_sha256=digest(baseline_inventory.encode()))
        approval['consumed'] = True
        approval['consumed_at'] = state['updated_at']
        approval_file.write_text(json.dumps(approval, indent=2) + '\n')
        for cache in CACHE_PATHS:
            shutil.rmtree(cache)
        status('CACHES_CLEANED', removed_cache_paths=[str(p) for p in CACHE_PATHS], free_bytes=shutil.disk_usage(ROOT).free)
        assert shutil.disk_usage(ROOT).free >= MIN_FREE, 'Insufficient disk after approved cache cleanup'
        same_source(base, original_hashes)
        CANDIDATE.mkdir()
        run(['rsync', '-a', '--exclude=.next', '--exclude=node_modules', '--exclude=.env*', '--exclude=.git',
             '--exclude=*.log', '--exclude=*.tsbuildinfo', str(base) + '/', str(CANDIDATE) + '/'])
        run(['cp', '-a', '--reflink=auto', str(base / 'node_modules'), str(CANDIDATE / 'node_modules')])
        env_files = []
        for existing in base.glob('.env*'):
            if existing.is_file():
                os.symlink(existing.resolve(), CANDIDATE / existing.name)
                env_files.append(existing.name)
        assert '.env.local' in env_files, 'Expected runtime env not available'
        for file in FILES:
            data = bundle.read('patched/' + file)
            assert digest(data) == manifest['patched_sha256'][file]
            (CANDIDATE / file).write_bytes(data)
        # Prove every copied source/config/asset is identical except the two approved fields.
        changed = []
        for current_root, dirs, files in os.walk(base):
            dirs[:] = [d for d in dirs if d not in ('.next', 'node_modules', '.git')]
            for name in files:
                if name.startswith('.env') or name.endswith(('.log', '.tsbuildinfo')):
                    continue
                src = Path(current_root) / name
                rel = src.relative_to(base)
                if digest(src.read_bytes()) != digest((CANDIDATE / rel).read_bytes()):
                    changed.append(str(rel))
        assert sorted(changed) == sorted(FILES), 'Unexpected source/asset change'
        user = pwd.getpwnam('web_ofissio')
        for current_root, dirs, files in os.walk(CANDIDATE):
            os.chown(current_root, user.pw_uid, user.pw_gid)
            for name in dirs + files:
                os.lchown(Path(current_root) / name, user.pw_uid, user.pw_gid)
        assert shutil.disk_usage(ROOT).free >= MIN_FREE, 'Insufficient disk before isolated build'
        env = os.environ.copy()
        service_env = run(['systemctl', 'show', 'ofissio.service', '-p', 'Environment', '--value'], text=True)
        env.update(dict(p.split('=', 1) for p in shlex.split(service_env) if '=' in p))
        env.update(HOME=user.pw_dir, USER=user.pw_name, LOGNAME=user.pw_name,
                   PATH='/opt/ofissio-node22/bin:' + env.get('PATH', ''), NODE_ENV='production', NEXT_TELEMETRY_DISABLED='1')

        def identity():
            os.initgroups(user.pw_name, user.pw_gid)
            os.setgid(user.pw_gid)
            os.setuid(user.pw_uid)

        status('BUILD_RUNNING', candidate_release=str(CANDIDATE), changed_source_files=changed, env_values_exported=False)
        with (folder / 'build.log').open('wb') as log:
            logenv = dict(env, NODE_OPTIONS='--max-old-space-size=4096')
            built = subprocess.run(['/opt/ofissio-node22/bin/npm', 'run', 'build'], cwd=CANDIDATE,
                                   env=logenv, stdout=log, stderr=subprocess.STDOUT, preexec_fn=identity, timeout=1200)
        assert built.returncode == 0 and (CANDIDATE / '.next/BUILD_ID').is_file(), 'Linux build failed; inspect private build log'
        status('BUILD_VERIFIED', free_bytes=shutil.disk_usage(ROOT).free)
        port = 18196
        with socket.socket() as probe:
            probe.bind(('127.0.0.1', port))
        with (folder / 'candidate.log').open('wb') as log:
            candidate_process = subprocess.Popen([NODE, str(CANDIDATE / 'node_modules/next/dist/bin/next'),
                'start', '-p', str(port), '-H', '127.0.0.1'], cwd=CANDIDATE, env=env, stdout=log,
                stderr=subprocess.STDOUT, preexec_fn=identity, start_new_session=True)
        for attempt in range(30):
            assert candidate_process.poll() is None, 'Candidate exited before healthcheck'
            try:
                api(port, 'KK-013', True)
                break
            except Exception:
                if attempt == 29:
                    raise
                time.sleep(2)
        for query, original in baseline_api.items():
            assert api(port, query, True) == original, 'Candidate catalog identity/price source changed'
        status('CANDIDATE_VERIFIED', candidate_pid=candidate_process.pid, candidate_port=port, model_code='KK-013')
        same_source(base, original_hashes)
        for file in FILES:
            assert digest((CANDIDATE / file).read_bytes()) == manifest['patched_sha256'][file]
        (CANDIDATE / 'HARMAS_MODEL_CODE_RELEASE.json').write_text(json.dumps({
            'previous_release': str(base), 'patch_sha256': PATCH_SHA, 'model_code_contract': True,
            'source_files': changed, 'inventory_write': False}, indent=2) + '\n')
        status('PROMOTING')
        temporary = ROOT / 'current.harmas-model-code-tmp'
        assert not temporary.exists() and not temporary.is_symlink()
        temporary.symlink_to(CANDIDATE)
        temporary.replace(ROOT / 'current')
        promoted = True
        run(['systemctl', 'restart', 'ofissio.service'])
        for attempt in range(30):
            try:
                api(8000, 'KK-013', True)
                break
            except Exception:
                if attempt == 29:
                    raise
                time.sleep(2)
        for query, original in baseline_api.items():
            assert api(8000, query, True) == original, 'Live catalog identity changed'
        after_inventory = inventory()
        status('LIVE', deployed=True, active_release=str((ROOT / 'current').resolve()),
               inventory_after_sha256=digest(after_inventory.encode()), inventory_snapshot_unchanged=after_inventory == baseline_inventory,
               model_code='KK-013', technical_sku_preserved=True,
               rollback_release=str(base), service_active=run(['systemctl', 'is-active', 'ofissio.service'], text=True).strip() == 'active')
    except Exception as error:
        phase = state.get('phase')
        if promoted and base and (ROOT / 'current').resolve() == CANDIDATE:
            temp = ROOT / 'current.harmas-model-code-rollback'
            if not temp.exists() and not temp.is_symlink():
                temp.symlink_to(base)
                temp.replace(ROOT / 'current')
                run(['systemctl', 'restart', 'ofissio.service'])
                status('ROLLED_BACK', deployed=False, failed_phase=phase, error_type=type(error).__name__, error=str(error)[:220])
        else:
            status('STOPPED_BEFORE_PROMOTION', deployed=False, failed_phase=phase,
                   error_type=type(error).__name__, error=str(error)[:220])
        raise
    finally:
        if candidate_process and candidate_process.poll() is None:
            os.killpg(candidate_process.pid, signal.SIGTERM)
            try:
                candidate_process.wait(timeout=15)
            except subprocess.TimeoutExpired:
                os.killpg(candidate_process.pid, signal.SIGKILL)


if __name__ == '__main__':
    main()
