"""One-time static asset preparation. Python 3.9+, no third-party modules."""
import base64
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import shutil
import tarfile
import tempfile
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
VERSION = '4.2.3'
CORES = ('nestopia', 'fceumm', 'snes9x')


def download(url):
    with urlopen(url, timeout=120) as response:
        return response.read()


def unpack(package, version, dest):
    print('Fetching', package, version, flush=True)
    registry = 'https://registry.npmjs.org/' + package
    dist = json.loads(download(registry + '/' + version))['dist']
    if not dist['tarball'].startswith(registry + '/-/'):
        raise ValueError('Unexpected package source: ' + package)
    data = download(dist['tarball'])
    digest = base64.b64encode(hashlib.sha512(data).digest()).decode('ascii')
    if dist['integrity'] != 'sha512-' + digest:
        raise ValueError('Package integrity mismatch: ' + package)
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as archive:
        for entry in archive:
            if not entry.isfile():
                continue
            path = PurePosixPath(entry.name).relative_to('package')
            if '..' in path.parts or '\\' in entry.name or ':' in entry.name:
                raise ValueError('Invalid package path')
            target = dest.joinpath(*path.parts)
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(archive.extractfile(entry).read())


def install(root):
    assets = root / 'assets'
    data = assets / 'data'
    for name in ('emulatorjs', *('core-' + c for c in CORES)):
        pkg = root / name
        unpack('@emulatorjs/' + name, VERSION, pkg)
        if name == 'emulatorjs':
            shutil.copytree(pkg / 'data', data)
        else:
            for file in pkg.glob('*.data'):
                shutil.copy2(file, data / 'cores' / file.name)
            if (pkg / 'reports').is_dir():
                shutil.copytree(pkg / 'reports', data / 'cores/reports', dirs_exist_ok=True)
        for file in pkg.iterdir():
            if file.is_file() and not file.name.endswith('.data'):
                notices = assets / 'notices' / name
                notices.mkdir(parents=True, exist_ok=True)
                shutil.copy2(file, notices / file.name)
    unpack('@fontsource-variable/dm-sans', '5.3.1', assets / 'font')
    required = ['data/loader.js', 'data/src/emulator.js', 'data/emulator.css',
                'data/compression/extract7z.js', 'font/files/dm-sans-latin-wght-normal.woff2']
    required.extend('data/cores/' + c + '-wasm.data' for c in CORES)
    for file in required:
        if not (assets / file).is_file() or not (assets / file).stat().st_size:
            raise RuntimeError('Expected asset missing: ' + file)
    shutil.copytree(assets, ROOT / 'assets', dirs_exist_ok=True)
    print('Ready. Serve index.html and assets/ together.')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as directory:
        install(Path(directory))
