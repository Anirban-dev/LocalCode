// CRuby 4.0 (WASI) worker. Runs off the main thread so long programs never freeze the UI
// and "Stop" can terminate them. The compiled Wasm module is cached; each run gets a fresh VM
// (clean global state) instantiated from it, which is much cheaper than recompiling.
const RUBY_UMD = 'https://cdn.jsdelivr.net/npm/@ruby/wasm-wasi@2.10.1/dist/browser.umd.js';
const RUBY_WASM = 'https://cdn.jsdelivr.net/npm/@ruby/4.0-wasm-wasi@2.10.1/dist/ruby+stdlib.wasm';

importScripts('./stdin.js');

let modulePromise = null;

function createStream(maxChars = 4000000) {
  let pending = [];
  let last = 0;
  let total = 0;
  let cut = false;
  let timer = 0;
  const flush = () => {
    if (timer) {
      clearTimeout(timer);
      timer = 0;
    }
    if (pending.length) {
      self.postMessage({ type: 'stream', chunks: pending });
      pending = [];
    }
    last = performance.now();
  };
  const write = (level, text) => {
    if (cut || !text) return;
    if (total + text.length > maxChars) {
      text = `${text.slice(0, Math.max(0, maxChars - total))}\n[Output truncated after ${maxChars / 1e6}M characters]\n`;
      cut = true;
    }
    total += text.length;
    const tail = pending[pending.length - 1];
    if (tail && tail.level === level) tail.text += text;
    else pending.push({ level, text });
    if (performance.now() - last > 50) flush();
    else if (!timer) timer = setTimeout(flush, 50);
  };
  return { write, flush };
}

function getRubyModule() {
  if (!modulePromise) {
    modulePromise = (async () => {
      self.postMessage({ type: 'status', message: 'Downloading CRuby 4.0 WASI runtime (~18 MB, cached after first use)...' });
      importScripts(RUBY_UMD);
      const lib = self['ruby-wasm-wasi'];
      if (!lib || !lib.DefaultRubyVM) throw new Error('Ruby WASI runtime failed to initialize.');
      const mod = await WebAssembly.compileStreaming(fetch(RUBY_WASM));
      return { lib, mod };
    })().catch((err) => {
      modulePromise = null;
      throw err;
    });
  }
  return modulePromise;
}

const PRELUDE = `
require 'js'
require 'stringio'
class LocalCodeIO
  def initialize(level) = @level = level
  def write(*args)
    s = args.map(&:to_s).join
    JS.global.call(:__lcWrite, @level, s) unless s.empty?
    s.bytesize
  end
  def <<(obj) = (write(obj); self)
  def print(*args) = (write(*args); nil)
  def flush = self
  def sync = true
  def sync=(_v); end
  def fsync = 0
  def fileno = (@level == 'stdout' ? 1 : 2)
  def tty? = false
  def isatty = false
  def external_encoding = Encoding::UTF_8
end
$stdout = LocalCodeIO.new('stdout')
$stderr = LocalCodeIO.new('stderr')
# Standard input: piped text first, then lines typed in the terminal (interactive runs).
class LocalCodeIn
  include Enumerable
  def initialize = @buf = +''
  def __fill
    return true unless @buf.empty?
    s = JS.global.call(:__lcReadLine).to_s
    return false if s.empty?
    @buf = s.dup.force_encoding(Encoding::UTF_8)
    true
  end
  def gets(sep = $/, limit = nil, chomp: false)
    sep, limit = $/, sep if sep.is_a?(Integer)
    return nil unless __fill
    i = sep.nil? ? nil : @buf.index(sep)
    line = i ? @buf.slice!(0, i + sep.length) : (sep.nil? ? read : @buf.slice!(0..))
    $_ = chomp ? line.chomp : line
  end
  def readline(*a, **k) = gets(*a, **k) || raise(EOFError, 'end of file reached')
  def each_line(*a, **k)
    return enum_for(:each_line, *a, **k) unless block_given?
    while (l = gets(*a, **k)) do yield l end
    self
  end
  alias each each_line
  def readlines(*a, **k) = each_line(*a, **k).to_a
  def read(len = nil, outbuf = nil)
    out = +''
    while (len.nil? || out.bytesize < len) && __fill
      take = len ? [len - out.bytesize, @buf.bytesize].min : @buf.bytesize
      out << @buf.byteslice(0, take)
      @buf = @buf.byteslice(take..) || +''
    end
    return nil if len && len.positive? && out.empty?
    outbuf ? outbuf.replace(out) : out
  end
  def getc = (__fill ? @buf.slice!(0) : nil)
  def readchar = getc || raise(EOFError, 'end of file reached')
  def eof? = !__fill
  alias eof eof?
  def fileno = 0
  def tty? = JS.global[:__lcInteractive] == true
  alias isatty tty?
  def sync = true
  def sync=(_v); end
  def external_encoding = Encoding::UTF_8
  def set_encoding(*) = self
  def binmode = self
  def close; end
  def closed? = false
end
$stdin = LocalCodeIn.new
Object.send(:remove_const, :STDIN)
Object.const_set(:STDIN, $stdin)

# Mirror workspace files into the VM's in-memory filesystem so require/require_relative work.
require 'fileutils'
__lc_files = JS.global[:__lcFiles]
__lc_files[:length].to_i.times do |i|
  entry = __lc_files[i]
  full = File.join('/workspace', entry[0].to_s)
  FileUtils.mkdir_p(File.dirname(full))
  File.write(full, entry[1].to_s)
end
__lc_entry_dir = File.dirname(File.join('/workspace', JS.global[:__lcFile].to_s))
['/workspace/lib', '/workspace', __lc_entry_dir].uniq.each { |d| $LOAD_PATH.unshift(d) if Dir.exist?(d) }
begin; Dir.chdir(__lc_entry_dir); rescue StandardError; end
__lc_argv = JS.global[:__lcArgs]
ARGV.replace((0...__lc_argv[:length].to_i).map { |i| __lc_argv[i].to_s })
`;

self.onmessage = async (event) => {
  const { code, fileName = 'main.rb', path, stdin = '', stdinSab = null, files = [], args = [] } = event.data;
  let exitCode = 0;
  const start = performance.now();
  const stream = createStream();
  let ok = true;
  self.__lcWrite = (level, text) => stream.write(String(level), String(text));
  const reader = self.LocalCodeStdin.createReader({ initial: stdin, sab: stdinSab, beforeWait: () => stream.flush() });
  // One line with its newline, or '' at end of input.
  self.__lcReadLine = () => {
    const line = reader.readLine();
    return line === null ? '' : `${line}\n`;
  };
  self.__lcInteractive = !!stdinSab;
  self.__lcCode = code;
  self.__lcFile = path || fileName;
  self.__lcFiles = files.map((f) => [f.path, f.content]);
  self.__lcArgs = args.map(String);

  try {
    const { lib, mod } = await getRubyModule();
    const { vm } = await lib.DefaultRubyVM(mod, { consolePrint: false });
    vm.eval(PRELUDE);
    const wrapped = `
begin
  eval(JS.global[:__lcCode].to_s, TOPLEVEL_BINDING, File.join('/workspace', JS.global[:__lcFile].to_s), 1)
  nil
rescue SystemExit => e
  e.status == 0 ? nil : "__exit:#{e.status}"
rescue Exception => e
  bt = (e.backtrace || []).select { |l| l.start_with?('/workspace/') }.map { |l| l.delete_prefix('/workspace/') }
  first = e.full_message(highlight: false, order: :top).lines.first.chomp.gsub('/workspace/', '')
  hint = e.is_a?(LoadError) ? "\\n(RubyGems cannot be downloaded inside the browser sandbox. Put pure-Ruby library files in your workspace, e.g. lib/<name>.rb, and require them.)" : ''
  ([first] + bt.drop(1).map { |l| "\\tfrom #{l}" }).join("\\n") + hint
end
`;
    const res = vm.eval(wrapped);
    const err = res.toString();
    if (err.startsWith('__exit:')) {
      ok = false;
      exitCode = Number(err.slice(7)) || 1;
    } else if (err) {
      ok = false;
      exitCode = 1;
      stream.write('stderr', `${err}\n`);
    }
  } catch (err) {
    ok = false;
    stream.write('stderr', `${err instanceof Error ? err.message : String(err)}\n`);
  }
  stream.flush();
  self.postMessage({
    type: 'result',
    ok,
    exitCode: ok ? 0 : exitCode || 1,
    runtimeLabel: 'Ruby 4.0 WASI',
    durationMs: Math.round(performance.now() - start),
  });
};
