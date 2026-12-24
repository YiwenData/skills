# python:3.12-slim-bookworm. Build only from the verified local bundle.
FROM python@sha256:632b142d1919e68b62ff253ce73cec78dc0ea7ae7809f096f50e36311ac3d0b2
WORKDIR /opt/embedding
COPY LICENSE.model assets.lock ./
# The tokenizer reads a local JSON file only; no Hugging Face Hub client.
RUN --network=none --mount=type=bind,source=assets,target=/assets \
    python - <<'PY'
import hashlib, pathlib, platform, shutil, subprocess, sys
wheels = []
for line in pathlib.Path('assets.lock').read_text().splitlines():
    digest, url = line.split()
    path = pathlib.Path('/assets', url.split('/')[-1])
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        sys.exit('Checksum mismatch: ' + path.name)
    if path.suffix != '.whl':
        shutil.copyfile(path, path.name)
    elif path.name.endswith(('any.whl', platform.machine() + '.whl')):
        wheels.append(str(path))
subprocess.run([sys.executable, '-m', 'pip', 'install', '--disable-pip-version-check', '--no-cache-dir', '--no-deps', '--no-index', *wheels], check=True)
PY
ENV OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 TOKENIZERS_PARALLELISM=false PYTHONDONTWRITEBYTECODE=1
USER 10001:10001
COPY server.py ./
RUN --network=none python server.py --check
HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --retries=4 \
  CMD ["python","-c","from urllib.request import urlopen; urlopen('http://127.0.0.1:8080/health', timeout=4).close()"]
CMD ["python", "-u", "server.py"]
