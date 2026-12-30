// Runs the learner's Python off the page's own thread, so an endless loop can be stopped by terminating the worker.
self.window = self;
importScripts('brython.min.js', 'stdlib.js');

const RUNNER = `
import sys, builtins
from browser import self as w
class Out:
    encoding = 'utf-8'
    def write(self, s):
        w.pyOut(str(s))
        return len(str(s))
    def flush(self): pass
def read(prompt=''):
    if prompt != '': w.pyOut(str(prompt))
    if not w.pyHas(): raise EOFError('input() 已经没有数据可读了')
    return w.pyIn()
class In:
    def readline(self):
        return w.pyIn() + '\\n' if w.pyHas() else ''
    def read(self): return ''.join(self)
    def readlines(self): return list(self)
    def __iter__(self): return self
    def __next__(self):
        if not w.pyHas(): raise StopIteration
        return w.pyIn() + '\\n'
sys.stdout = Out()
sys.stdin = In()
builtins.input = read
w.pyErr = ''
try:
    exec(compile(w.pyCode, 'main.py', 'exec'), {'__name__': '__main__'})
except SystemExit:
    pass
except BaseException as e:
    line = getattr(e, 'lineno', None)
    t = getattr(e, '__traceback__', None)
    if line is None:
        while t is not None:
            if t.tb_frame.f_code.co_filename == 'main.py': line = t.tb_lineno
            t = t.tb_next
    w.pyErr = (('第 ' + str(line) + ' 行  ') if line else '') + type(e).__name__ + ': ' + str(getattr(e, 'msg', None) or e)
`;

self.onmessage = ev => {
  const { code, stdin, id } = ev.data;
  let out = '';
  const lines = stdin === '' ? [] : stdin.replace(/\n$/, '').split('\n');
  self.pyCode = code;
  self.pyHas = () => lines.length > 0;
  self.pyIn = () => lines.shift();
  self.pyOut = s => {
    out += s;
    if (out.length > 200000) throw new Error('output too long');
  };
  self.pyErr = '';
  try {
    __BRYTHON__.runPythonSource(RUNNER, 'runner_' + id);
  } catch (e) {
    self.pyErr = self.pyErr || String(e && (e.message || e.__class__) || e);
  }
  postMessage({ id, out, err: self.pyErr || '' });
};
postMessage({ ready: true });
