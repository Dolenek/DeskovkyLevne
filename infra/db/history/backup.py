"""Resumable, read-only snapshot export to a separate filesystem.

The source is append-only. Freeze the high water mark and the column order,
then verify each gzip stream and its count before recording a checkpoint.
Run pg_dump separately for mutable tables and schema, on the same host as
this script. No passwords in arguments, log output or the checkpoint.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import gzip
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import time
import uuid

CHUNK = 10000
TABLES = ('product_price_snapshots', 'product_price_snapshots_legacy')
ENV = dict(os.environ, PGOPTIONS='-c default_transaction_read_only=on -c lock_timeout=2000',
           PGCLIENTENCODING='UTF8', PGAPPNAME='history_backup', PGCONNECT_TIMEOUT='10')


def query(sql):
    return subprocess.check_output(
        ['psql', '-XAtq', '-w', '-v', 'ON_ERROR_STOP=1', '-c', sql], env=ENV,
        encoding='utf-8').strip()


def inventory(table, folder):
    path = folder / 'source.json'
    if path.exists():
        return json.loads(path.read_text())
    columns = query(f"""select string_agg(quote_ident(attname),',' order by attnum)
        from pg_attribute where attrelid='public.{table}'::regclass
        and attnum>0 and not attisdropped""")
    source = query(f"""select min(id),max(id),count(*) from public.{table}""")
    first, last, count = map(int, source.split('|'))
    metadata = dict(table=table, columns=columns, first=first, last=last, count=count)
    path.write_text(json.dumps(metadata), encoding='utf-8')
    return metadata


def export_chunk(folder, meta, start):
    if shutil.disk_usage(folder).free < 10 * 1024**3:
        raise RuntimeError('Less than 10 GiB of free space')
    stop = min(start + CHUNK, meta['last'] + 1)
    receipt = folder / f'{start}.json'
    if receipt.exists():
        item = json.loads(receipt.read_text())
        if digest(folder / item['file']) != item['sha256']:
            raise RuntimeError(f'Checksum failed for {receipt}')
        return item['rows']
    archive = folder / f'{start}-{uuid.uuid4().hex[:8]}.tsv.gz'
    sql = f"""copy (select {meta['columns']} from public.{meta['table']}
        where id >= {start} and id < {stop} order by id)
        to stdout with (format text, encoding 'UTF8')"""
    rows = stream_rows(sql, archive)
    with gzip.open(archive, 'rb') as result:
        if sum(1 for _ in result) != rows:
            raise RuntimeError('Archive verification failed')
    record = dict(file=archive.name, rows=rows, sha256=digest(archive))
    receipt.write_text(json.dumps(record), encoding='utf-8')
    print(meta['table'], start, stop, rows, flush=True)
    return rows


def digest(path):
    with path.open('rb') as reader:
        return hashlib.file_digest(reader, 'sha256').hexdigest()


def stream_rows(sql, archive):
    command = ['psql', '-XAtq', '-w', '-v', 'ON_ERROR_STOP=1', '-c', sql]
    count = 0
    with subprocess.Popen(command, env=ENV, stdout=subprocess.PIPE) as process:
        with gzip.open(archive, 'xb', compresslevel=4) as output:
            for line in process.stdout:
                output.write(line.removesuffix(b'\r\n') + b'\n' if line.endswith(b'\r\n') else line)
                count += 1
        if process.wait():
            raise RuntimeError(f'Incomplete stream: {archive.name}')
    return count


def retry_export(folder, meta, start):
    for attempt in range(4):
        try:
            return export_chunk(folder, meta, start)
        except (subprocess.CalledProcessError, RuntimeError):
            if attempt == 3:
                raise
            time.sleep(20 * (attempt + 1))


def backup(root):
    for table in TABLES:
        folder = root / table
        folder.mkdir(parents=True, exist_ok=True)
        meta = inventory(table, folder)
        starts = range(meta['first'], meta['last'] + 1, CHUNK)
        with ThreadPoolExecutor(max_workers=2) as workers:
            counts = workers.map(lambda start: retry_export(folder, meta, start), starts)
            if sum(counts) != meta['count']:
                raise RuntimeError('Source coverage mismatch')
    print('Snapshot coverage verified. Restore test still required.', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('destination', type=Path)
    backup(parser.parse_args().destination)
