"""Keeps the process small (a copy of pipeline/scans/liver/lowmem.py): one thread for the numeric libraries, and a hard
cap on the address space of the process (3 GB), so that a mistake raises MemoryError here instead of waking the
machine's out-of-memory killer."""
import os, resource
for k in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS', 'NUMEXPR_NUM_THREADS'): os.environ.setdefault(k, '1')
CAP = int(float(os.environ.get('KINOME_MEM_GB', '3.0')) * 2 ** 30)
resource.setrlimit(resource.RLIMIT_AS, (CAP, CAP))
def peak_mb(): return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024.0
