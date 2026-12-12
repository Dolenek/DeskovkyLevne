"""Restore verified chunks on an isolated local cluster only."""
import argparse
import gzip
import json
import os
from pathlib import Path
import subprocess
import time

from backup import CHUNK, TABLES, digest


def read_chunk(folder, start, columns):
    item = json.loads((folder / f'{start}.json').read_text())
    archive = (folder / item['file']).resolve()
    if archive.parent != folder.resolve() or digest(archive) != item['sha256']:
        raise ValueError(f'Untrusted or corrupt archive at {start}')
    with gzip.open(archive, 'rb') as stream:
        content = stream.read()
    rows = content.split(b'\n')
    if rows[-1] or len(rows) - 1 != item['rows']:
        raise ValueError('Incorrect row count')
    for line in rows[:-1]:
        fields = line.split(b'\t')
        if len(fields) != len(columns) or not start <= int(fields[0]) < start + CHUNK:
            raise ValueError(f'Invalid record in {archive.name}')
    return content


def wait_for_file(path, follow):
    deadline = time.monotonic() + 3600
    while follow and not path.exists():
        if time.monotonic() > deadline:
            raise TimeoutError(f'No backup checkpoint for one hour at {path}')
        time.sleep(20)


def import_table(folder, table, verify_first, follow):
    wait_for_file(folder / 'source.json', follow)
    source = json.loads((folder / 'source.json').read_text())
    columns = source['columns'].split(',')
    if source['table'] != table or columns[0] != 'id' or not all(c.isidentifier() for c in columns):
        raise ValueError('Invalid source manifest')
    total = 0
    for start in range(source['first'], source['last'] + 1, CHUNK):
        if verify_first and start >= source['first'] + verify_first * CHUNK:
            break
        wait_for_file(folder / f'{start}.json', follow)
        content = read_chunk(folder, start, columns)
        target = 'pg_temp.check_copy' if follow else f'public.{table}'
        copy = f"COPY {target} ({','.join(columns)}) FROM STDIN WITH (FORMAT text, ENCODING 'UTF8')"
        command = ['psql', '-Xw', '-v', 'ON_ERROR_STOP=1', '-c', 'begin']
        if follow:
            command.extend(['-c', f'create temp table check_copy (like public.{table} including constraints)'])
        command.extend(['-c', copy, '-c', 'rollback' if verify_first or follow else 'commit'])
        subprocess.run(command, input=content, check=True)
        total += content.count(b'\n')
    if not verify_first and total != source['count']:
        raise ValueError('Incomplete table')
    print(table, total, 'verified rows')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    parser.add_argument('--verify-first', type=int, default=0,
                        help='Roll back each test chunk of active snapshots')
    parser.add_argument('--follow', action='store_true',
                        help='Validate arriving chunks using temporary tables only')
    args = parser.parse_args()
    if os.getenv('PGHOST') != '127.0.0.1' or os.getenv('PGPORT') != '54947':
        raise RuntimeError('Expected isolated local instance on port 54947')
    for name in TABLES[:1] if args.verify_first else TABLES:
        import_table(args.source / name, name, args.verify_first, args.follow)
