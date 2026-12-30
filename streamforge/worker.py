"""Run exactly one worker separately from the API: python -m streamforge.worker."""
import logging
import threading
import time
from . import store
from .encoder import encode, probe, validate_variant

logging.basicConfig(level=logging.INFO,format='%(asctime)s %(levelname)s %(message)s')


def process_one():
    job_id = store.claim()
    if not job_id:
        return False
    source, dest = store.INPUTS/(job_id+'.mp4'), store.OUTPUTS/job_id
    start = time.monotonic()
    try:
        if (dest/'master.m3u8').is_file():
            for h in (360,720): validate_variant(dest/str(h))
            duration = probe(source)
        else:
            duration = encode(source,dest)
    except Exception as exc:
        logging.exception('Job %s failed',job_id)
        store.finish(job_id,error=str(exc)[:1200] or type(exc).__name__,encode_seconds=round(time.monotonic()-start,2))
    else:
        store.finish(job_id,duration=duration,encode_seconds=round(time.monotonic()-start,2))
        logging.info('Published %s',job_id)
    return True


def report_health(stop):
    while not stop.wait(3):
        try:
            store.heartbeat()
        except Exception:
            logging.exception('Worker heartbeat failed')


def main():
    store.init()
    with store.worker_guard() as check_guard:
        store.recover_interrupted()
        store.heartbeat()
        stop = threading.Event()
        reporter=threading.Thread(target=report_health,args=(stop,),daemon=True)
        reporter.start()
        try:
            while True:
                check_guard()
                if not process_one():
                    time.sleep(.5)
        finally:
            stop.set()
            reporter.join(timeout=6)

if __name__ == '__main__':
    main()
