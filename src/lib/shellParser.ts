// Tiny POSIX-ish command-line parser for the built-in terminal:
// quotes, escapes, `&&` `||` `;` chains, `|` pipelines and `<` `>` `>>` `2>` `2>&1` redirects.

export interface Stage {
  argv: string[];
  stdinFile?: string;
  stdoutFile?: string;
  appendStdout?: boolean;
  stderrFile?: string;
  mergeStderr?: boolean;
}

export interface ChainItem {
  /** Operator that connects this pipeline to the previous one. */
  op: '&&' | '||' | ';' | null;
  pipeline: Stage[];
}

type Token = { kind: 'word'; value: string } | { kind: 'op'; value: string };

const OPERATORS = ['2>&1', '&&', '||', '>>', '2>', ';', '|', '<', '>'];

export function lexShell(line: string): Token[] {
  const tokens: Token[] = [];
  let cur = '';
  let has = false;
  let quote: string | null = null;
  const push = () => {
    if (has) tokens.push({ kind: 'word', value: cur });
    cur = '';
    has = false;
  };
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === '\\' && quote === '"' && i + 1 < line.length && '"\\$`'.includes(line[i + 1])) cur += line[++i];
      else cur += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      has = true;
      continue;
    }
    if (ch === '\\' && i + 1 < line.length) {
      cur += line[++i];
      has = true;
      continue;
    }
    if (ch === '#' && !has) break; // comment
    const op = OPERATORS.find((o) => line.startsWith(o, i));
    // `2>` only counts as an operator at the start of a word.
    if (op && !(op.startsWith('2') && has)) {
      push();
      tokens.push({ kind: 'op', value: op });
      i += op.length - 1;
      continue;
    }
    if (/\s/.test(ch)) {
      push();
      continue;
    }
    cur += ch;
    has = true;
  }
  if (quote) throw new Error('syntax error: unterminated quote');
  push();
  return tokens;
}

export function parseShell(line: string): ChainItem[] {
  const tokens = lexShell(line);
  const chain: ChainItem[] = [];
  let op: ChainItem['op'] = null;
  let pipeline: Stage[] = [];
  let stage: Stage = { argv: [] };

  const endStage = () => {
    if (!stage.argv.length) throw new Error('syntax error near unexpected token');
    pipeline.push(stage);
    stage = { argv: [] };
  };
  const endPipeline = (nextOp: ChainItem['op']) => {
    endStage();
    chain.push({ op, pipeline });
    pipeline = [];
    op = nextOp;
  };

  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (t.kind === 'word') {
      stage.argv.push(t.value);
      continue;
    }
    const needTarget = () => {
      const next = tokens[i + 1];
      if (!next || next.kind !== 'word') throw new Error(`syntax error: expected a file after '${t.value}'`);
      i += 1;
      return next.value;
    };
    switch (t.value) {
      case '<':
        stage.stdinFile = needTarget();
        break;
      case '>':
        stage.stdoutFile = needTarget();
        stage.appendStdout = false;
        break;
      case '>>':
        stage.stdoutFile = needTarget();
        stage.appendStdout = true;
        break;
      case '2>':
        stage.stderrFile = needTarget();
        break;
      case '2>&1':
        stage.mergeStderr = true;
        break;
      case '|':
        endStage();
        break;
      case '&&':
      case '||':
      case ';':
        if (t.value === ';' && !stage.argv.length && !pipeline.length) break;
        endPipeline(t.value as ChainItem['op']);
        break;
      default:
        break;
    }
  }
  if (stage.argv.length || pipeline.length) endPipeline(null);
  return chain;
}

/** Normalise a path against a working directory (workspace-relative, no leading slash). */
export function resolveShellPath(cwd: string, p: string): string {
  const base = p.startsWith('/') || p.startsWith('~') ? '' : cwd;
  const parts = `${base}/${p.replace(/^~\/?/, '')}`.split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}
