"""Keeps every stage small: one thread for the numeric libraries, and a hard cap on the address space of the process
(3 GB), so that a mistake raises MemoryError here instead of waking the machine's out-of-memory killer."""
import os, resource
for k in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS', 'NUMEXPR_NUM_THREADS'): os.environ.setdefault(k, '1')
CAP = int(float(os.environ.get('LIVERHUMAN_MEM_GB', '3.0')) * 2 ** 30)
resource.setrlimit(resource.RLIMIT_AS, (CAP, CAP))
def peak_mb(): return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024.0
# glibc raises its own threshold for handing memory straight back to the system each time a large array is freed (up to
# 32 MB), after which freed arrays stay in the heap and the address space only grows. Fix the threshold at 1 MB instead.
try:
    import ctypes
    _libc = ctypes.CDLL('libc.so.6'); _libc.mallopt(-3, 1 << 20)          # M_MMAP_THRESHOLD
    def trim(): _libc.malloc_trim(0)
except Exception:
    def trim(): pass
