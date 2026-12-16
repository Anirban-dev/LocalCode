import type * as Monaco from 'monaco-editor';

function getBaseName(filename: string): string {
  const slashIdx = Math.max(filename.lastIndexOf('/'), filename.lastIndexOf('\\'));
  const justName = slashIdx >= 0 ? filename.slice(slashIdx + 1) : filename;
  const dotIdx = justName.lastIndexOf('.');
  return dotIdx > 0 ? justName.slice(0, dotIdx) : justName;
}

function getExtension(filename: string): string {
  const lower = filename.toLowerCase();
  const slashIdx = Math.max(lower.lastIndexOf('/'), lower.lastIndexOf('\\'));
  const justName = slashIdx >= 0 ? lower.slice(slashIdx + 1) : lower;
  if (justName === 'dockerfile') return 'dockerfile';
  const dotIdx = justName.lastIndexOf('.');
  return dotIdx >= 0 ? justName.slice(dotIdx) : '';
}

function toJavaClassName(filename: string): string {
  const base = getBaseName(filename).replace(/[^a-zA-Z0-9_$]/g, '');
  if (!base || /^[0-9]/.test(base)) return 'Main';
  return base.charAt(0).toUpperCase() + base.slice(1);
}

function toHeaderGuard(filename: string): string {
  const slashIdx = Math.max(filename.lastIndexOf('/'), filename.lastIndexOf('\\'));
  const justName = slashIdx >= 0 ? filename.slice(slashIdx + 1) : filename;
  const sanitized = justName.toUpperCase().replace(/[^A-Z0-9]/g, '_');
  return sanitized || 'HEADER_H';
}

/**
 * Returns VS Code-style starter boilerplate for a newly created file
 * based on its filename or extension.
 */
export function getBoilerplateForFile(filename: string): string {
  const ext = getExtension(filename);
  const baseName = getBaseName(filename) || 'app';

  switch (ext) {
    case '.html':
    case '.htm':
      return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${baseName}</title>
  <style>
    body {
      font-family: system-ui, -apple-system, sans-serif;
      margin: 2rem;
      line-height: 1.5;
    }
  </style>
</head>
<body>
  <h1>Hello, ${baseName}!</h1>
  <p>Edit this HTML file and view it in the Preview tab.</p>
</body>
</html>
`;

    case '.svg':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <rect width="200" height="200" rx="24" fill="#0f172a" />
  <circle cx="100" cy="100" r="56" fill="#38bdf8" />
  <text x="100" y="106" text-anchor="middle" fill="#0f172a" font-family="sans-serif" font-size="18" font-weight="bold">SVG</text>
</svg>
`;

    case '.js':
    case '.mjs':
    case '.cjs':
      return `function main() {
  console.log("Hello from JavaScript!");
}

main();
`;

    case '.ts':
      return `interface Greeting {
  target: string;
  count: number;
}

function greet({ target, count }: Greeting): string {
  return \`Hello, \${target}! (\${count})\`;
}

console.log(greet({ target: "TypeScript", count: 1 }));
`;

    case '.tsx':
      return `import React from 'react';

interface Props {
  title?: string;
}

export default function ${toJavaClassName(filename)}({ title = 'Hello TSX' }: Props) {
  return (
    <main>
      <h1>{title}</h1>
    </main>
  );
}
`;

    case '.jsx':
      return `import React from 'react';

export default function ${toJavaClassName(filename)}() {
  return (
    <main>
      <h1>Hello JSX</h1>
    </main>
  );
}
`;

    case '.py':
      return `def main():
    print("Hello from Python!")


if __name__ == "__main__":
    main()
`;

    case '.c':
      return `#include <stdio.h>

int main(void) {
    printf("Hello from C!\\n");
    return 0;
}
`;

    case '.cpp':
    case '.cc':
      return `#include <iostream>

int main() {
    std::cout << "Hello from C++!" << std::endl;
    return 0;
}
`;

    case '.h':
    case '.hpp': {
      const guard = toHeaderGuard(filename);
      return `#ifndef ${guard}
#define ${guard}

// Declarations here

#endif // ${guard}
`;
    }

    case '.java': {
      const className = toJavaClassName(filename);
      return `public class ${className} {
    public static void main(String[] args) {
        System.out.println("Hello from Java!");
    }
}
`;
    }

    case '.rb':
      return `def main
  puts "Hello from Ruby!"
end

main
`;

    case '.php':
      return `<?php

function main(): void {
    echo "Hello from PHP!\\n";
}

main();
`;

    case '.r':
      return `main <- function() {
  values <- c(1, 2, 3, 4, 5)
  cat("Mean:", mean(values), "\\n")
}

main()
`;

    case '.lua':
      return `local function main()
  print("Hello from Lua!")
end

main()
`;

    case '.sql':
      return `CREATE TABLE items (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  quantity INTEGER NOT NULL
);

INSERT INTO items (name, quantity) VALUES
  ('Alpha', 10),
  ('Beta', 25);

SELECT * FROM items;
`;

    case '.wat':
      return `(module
  (func (export "main") (result i32)
    i32.const 42
  )
)
`;

    case '.clj':
    case '.cljs':
      return `(defn greet [name]
  (str "Hello, " name "!"))

(println (greet "Clojure"))
`;

    case '.scm':
    case '.ss':
    case '.lisp':
      return `(define (greet name)
  (string-append "Hello, " name "!"))

(display (greet "Scheme"))
(newline)
`;

    case '.pl':
    case '.pro':
      return `% Facts
greeting('Prolog').

% Query
?- greeting(X), write(X), nl.
`;

    case '.sh':
    case '.bash':
      return `#!/usr/bin/env bash
set -euo pipefail

echo "Hello from Bash!"
`;

    case '.md':
    case '.mdx':
      return `# ${baseName}

Start writing your documentation here.
`;

    case '.json':
      return `{
  "name": "${baseName}",
  "version": "1.0.0"
}
`;

    case '.yaml':
    case '.yml':
      return `name: ${baseName}
version: 1.0.0
`;

    case '.css':
    case '.scss':
      return `:root {
  --bg: #0f172a;
  --fg: #f8fafc;
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  background: var(--bg);
  color: var(--fg);
  font-family: system-ui, sans-serif;
}
`;

    case '.rs':
      return `fn main() {
    println!("Hello, Rust!");
}
`;

    case '.go':
      return `package main

import "fmt"

func main() {
\tfmt.Println("Hello, Go!")
}
`;

    case '.kt':
      return `fun main() {
    println("Hello, Kotlin!")
}
`;

    case '.cs':
      return `using System;

class ${toJavaClassName(filename)}
{
    static void Main(string[] args)
    {
        Console.WriteLine("Hello, C#!");
    }
}
`;

    case '.swift':
      return `import Foundation

func main() {
    print("Hello, Swift!")
}

main()
`;

    case '.dart':
      return `void main() {
  print('Hello, Dart!');
}
`;

    case '.ps1':
      return `function Main {
    Write-Output "Hello, PowerShell!"
}

Main
`;

    case '.cu':
      return `#include <stdio.h>

__global__ void helloKernel() {
    printf("Hello from CUDA thread %d!\\n", threadIdx.x);
}

int main() {
    helloKernel<<<1, 4>>>();
    cudaDeviceSynchronize();
    return 0;
}
`;

    case 'dockerfile':
      return `FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
CMD ["node", "index.js"]
`;

    default:
      return '';
  }
}

interface SnippetDef {
  label: string;
  detail: string;
  insertText: string;
}

const LANGUAGE_SNIPPETS: Record<string, SnippetDef[]> = {
  html: [
    {
      label: '!',
      detail: 'HTML5 Boilerplate (VS Code Emmet)',
      insertText: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>\${1:Document}</title>
</head>
<body>
  \${0}
</body>
</html>`,
    },
    {
      label: 'html:5',
      detail: 'HTML5 Boilerplate',
      insertText: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>\${1:Document}</title>
</head>
<body>
  \${0}
</body>
</html>`,
    },
    {
      label: 'link:css',
      detail: 'Stylesheet link tag',
      insertText: `<link rel="stylesheet" href="\${1:styles.css}" />`,
    },
    {
      label: 'script:src',
      detail: 'External script tag',
      insertText: `<script src="\${1:app.js}"></script>`,
    },
  ],
  xml: [
    {
      label: 'svg',
      detail: 'SVG Boilerplate',
      insertText: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 \${1:200} \${2:200}">
  \${0}
</svg>`,
    },
  ],
  javascript: [
    {
      label: 'clg',
      detail: 'console.log()',
      insertText: `console.log(\${1});\${0}`,
    },
    {
      label: 'fn',
      detail: 'Function declaration',
      insertText: `function \${1:name}(\${2:params}) {
  \${0}
}`,
    },
    {
      label: 'afn',
      detail: 'Arrow function',
      insertText: `const \${1:name} = (\${2:params}) => {
  \${0}
};`,
    },
    {
      label: 'trycatch',
      detail: 'Try / Catch block',
      insertText: `try {
  \${1}
} catch (error) {
  console.error(error);
}`,
    },
    {
      label: 'rfc',
      detail: 'React Functional Component',
      insertText: `export default function \${1:Component}() {
  return (
    <div>
      \${0}
    </div>
  );
}`,
    },
    {
      label: 'boilerplate',
      detail: 'JavaScript starter boilerplate',
      insertText: `function main() {
  console.log("\${1:Hello from JavaScript!}");
}

main();`,
    },
  ],
  typescript: [
    {
      label: 'clg',
      detail: 'console.log()',
      insertText: `console.log(\${1});\${0}`,
    },
    {
      label: 'fn',
      detail: 'Typed function',
      insertText: `function \${1:name}(\${2:arg}: \${3:string}): \${4:void} {
  \${0}
}`,
    },
    {
      label: 'interface',
      detail: 'TypeScript interface',
      insertText: `interface \${1:Name} {
  \${2:id}: \${3:string};
}`,
    },
    {
      label: 'rfc',
      detail: 'React TypeScript Component',
      insertText: `interface \${1:Component}Props {
  \${2:title}?: string;
}

export default function \${1:Component}({ \${2:title} }: \${1:Component}Props) {
  return (
    <div>
      \${0}
    </div>
  );
}`,
    },
    {
      label: 'boilerplate',
      detail: 'TypeScript starter boilerplate',
      insertText: `function main(): void {
  console.log("\${1:Hello from TypeScript!}");
}

main();`,
    },
  ],
  python: [
    {
      label: 'ifmain',
      detail: 'Python __main__ entry point',
      insertText: `def main():
    \${1:print("Hello from Python!")}


if __name__ == "__main__":
    main()`,
    },
    {
      label: 'def',
      detail: 'Function definition',
      insertText: `def \${1:func_name}(\${2:args}):
    \${0:pass}`,
    },
    {
      label: 'class',
      detail: 'Class definition',
      insertText: `class \${1:ClassName}:
    def __init__(self, \${2:value}):
        self.\${2:value} = \${2:value}`,
    },
    {
      label: 'boilerplate',
      detail: 'Python starter boilerplate',
      insertText: `def main():
    print("\${1:Hello from Python!}")


if __name__ == "__main__":
    main()`,
    },
  ],
  cpp: [
    {
      label: 'cpp',
      detail: 'C++ iostream main boilerplate',
      insertText: `#include <iostream>

int main() {
    \${1:std::cout << "Hello from C++!" << std::endl;}
    return 0;
}`,
    },
    {
      label: 'cmain',
      detail: 'C stdio main boilerplate',
      insertText: `#include <stdio.h>

int main(void) {
    \${1:printf("Hello from C!\\n");}
    return 0;
}`,
    },
    {
      label: 'cout',
      detail: 'std::cout output',
      insertText: `std::cout << \${1} << std::endl;`,
    },
    {
      label: 'for',
      detail: 'For loop',
      insertText: `for (int \${1:i} = 0; \${1:i} < \${2:n}; ++\${1:i}) {
    \${0}
}`,
    },
    {
      label: 'boilerplate',
      detail: 'C++ starter boilerplate',
      insertText: `#include <iostream>

int main() {
    std::cout << "\${1:Hello from C++!}" << std::endl;
    return 0;
}`,
    },
  ],
  java: [
    {
      label: 'psvm',
      detail: 'public static void main(String[] args)',
      insertText: `public static void main(String[] args) {
    \${0}
}`,
    },
    {
      label: 'sout',
      detail: 'System.out.println()',
      insertText: `System.out.println(\${1});`,
    },
    {
      label: 'class',
      detail: 'Java class with main()',
      insertText: `public class \${1:Main} {
    public static void main(String[] args) {
        System.out.println("\${2:Hello from Java!}");
    }
}`,
    },
    {
      label: 'boilerplate',
      detail: 'Java starter boilerplate',
      insertText: `public class \${1:Main} {
    public static void main(String[] args) {
        System.out.println("Hello from Java!");
    }
}`,
    },
  ],
  ruby: [
    {
      label: 'def',
      detail: 'Ruby method',
      insertText: `def \${1:method_name}
  \${0}
end`,
    },
    {
      label: 'boilerplate',
      detail: 'Ruby starter boilerplate',
      insertText: `def main
  puts "\${1:Hello from Ruby!}"
end

main`,
    },
  ],
  php: [
    {
      label: 'php',
      detail: 'PHP starter boilerplate',
      insertText: `<?php

function main(): void {
    echo "\${1:Hello from PHP!}\\n";
}

main();`,
    },
    {
      label: 'boilerplate',
      detail: 'PHP starter boilerplate',
      insertText: `<?php

echo "\${1:Hello from PHP!}\\n";`,
    },
  ],
  r: [
    {
      label: 'boilerplate',
      detail: 'R starter boilerplate',
      insertText: `values <- c(\${1:1, 2, 3, 4, 5})
cat("Mean:", mean(values), "\\n")`,
    },
  ],
  lua: [
    {
      label: 'fn',
      detail: 'Lua local function',
      insertText: `local function \${1:name}(\${2})
  \${0}
end`,
    },
    {
      label: 'boilerplate',
      detail: 'Lua starter boilerplate',
      insertText: `local function main()
  print("\${1:Hello from Lua!}")
end

main()`,
    },
  ],
  sql: [
    {
      label: 'select',
      detail: 'SELECT query',
      insertText: `SELECT \${1:*} FROM \${2:table_name} WHERE \${3:1 = 1};`,
    },
    {
      label: 'create',
      detail: 'CREATE TABLE',
      insertText: `CREATE TABLE \${1:items} (
  id INTEGER PRIMARY KEY,
  \${2:name} TEXT NOT NULL
);`,
    },
    {
      label: 'boilerplate',
      detail: 'SQLite starter boilerplate',
      insertText: `CREATE TABLE items (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL
);

INSERT INTO items (name) VALUES ('\${1:Sample}');
SELECT * FROM items;`,
    },
  ],
  wat: [
    {
      label: 'module',
      detail: 'WebAssembly Text module',
      insertText: `(module
  (func (export "main") (result i32)
    i32.const \${1:42}
  )
)`,
    },
    {
      label: 'boilerplate',
      detail: 'WAT starter module',
      insertText: `(module
  (func (export "main") (result i32)
    i32.const 42
  )
)`,
    },
  ],
  clojure: [
    {
      label: 'defn',
      detail: 'Clojure function',
      insertText: `(defn \${1:fn-name} [\${2:arg}]
  \${0})`,
    },
    {
      label: 'boilerplate',
      detail: 'Clojure starter boilerplate',
      insertText: `(defn greet [name]
  (str "Hello, " name "!"))

(println (greet "Clojure"))`,
    },
  ],
  scheme: [
    {
      label: 'define',
      detail: 'Scheme procedure',
      insertText: `(define (\${1:name} \${2:arg})
  \${0})`,
    },
    {
      label: 'boilerplate',
      detail: 'Scheme starter boilerplate',
      insertText: `(display "Hello from Scheme!")
(newline)`,
    },
  ],
  shell: [
    {
      label: 'bash',
      detail: 'Bash shebang + strict mode',
      insertText: `#!/usr/bin/env bash
set -euo pipefail

\${0}`,
    },
    {
      label: 'boilerplate',
      detail: 'Bash starter boilerplate',
      insertText: `#!/usr/bin/env bash
set -euo pipefail

echo "\${1:Hello from Bash!}"`,
    },
  ],
  markdown: [
    {
      label: 'code',
      detail: 'Fenced code block',
      insertText: `\`\`\`\${1:ts}
\${0}
\`\`\``,
    },
    {
      label: 'table',
      detail: 'Markdown table',
      insertText: `| \${1:Column 1} | \${2:Column 2} |
| --- | --- |
| \${3:Value 1} | \${4:Value 2} |`,
    },
  ],
  css: [
    {
      label: 'reset',
      detail: 'CSS box-sizing reset',
      insertText: `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}`,
    },
    {
      label: 'flex',
      detail: 'Flexbox center container',
      insertText: `display: flex;
align-items: center;
justify-content: center;`,
    },
  ],
  scss: [
    {
      label: 'reset',
      detail: 'SCSS box-sizing reset',
      insertText: `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}`,
    },
  ],
  rust: [
    {
      label: 'main',
      detail: 'Rust main function',
      insertText: `fn main() {
    println!("\${1:Hello, Rust!}");
}`,
    },
    {
      label: 'boilerplate',
      detail: 'Rust starter boilerplate',
      insertText: `fn main() {
    println!("Hello, Rust!");
}`,
    },
  ],
  go: [
    {
      label: 'main',
      detail: 'Go main package',
      insertText: `package main

import "fmt"

func main() {
\tfmt.Println("\${1:Hello, Go!}")
}`,
    },
    {
      label: 'boilerplate',
      detail: 'Go starter boilerplate',
      insertText: `package main

import "fmt"

func main() {
\tfmt.Println("Hello, Go!")
}`,
    },
  ],
  kotlin: [
    {
      label: 'main',
      detail: 'Kotlin main function',
      insertText: `fun main() {
    println("\${1:Hello, Kotlin!}")
}`,
    },
  ],
  csharp: [
    {
      label: 'cw',
      detail: 'Console.WriteLine()',
      insertText: `Console.WriteLine(\${1});`,
    },
    {
      label: 'main',
      detail: 'C# Program.Main boilerplate',
      insertText: `using System;

class Program
{
    static void Main(string[] args)
    {
        Console.WriteLine("\${1:Hello, C#!}");
    }
}`,
    },
  ],
  swift: [
    {
      label: 'main',
      detail: 'Swift starter boilerplate',
      insertText: `import Foundation

print("\${1:Hello, Swift!}")`,
    },
  ],
  dart: [
    {
      label: 'main',
      detail: 'Dart main function',
      insertText: `void main() {
  print('\${1:Hello, Dart!}');
}`,
    },
  ],
  powershell: [
    {
      label: 'boilerplate',
      detail: 'PowerShell starter boilerplate',
      insertText: `Write-Output "\${1:Hello, PowerShell!}"`,
    },
  ],
  plaintext: [
    {
      label: 'prolog',
      detail: 'Prolog fact + query boilerplate',
      insertText: `greeting('\${1:Prolog}').

?- greeting(X), write(X), nl.`,
    },
  ],
};

const registeredMonacoInstances = new WeakSet<typeof Monaco>();

/**
 * Registers VS Code-style Emmet & code boilerplate snippets across all
 * supported languages in the Monaco editor instance.
 */
export function registerBoilerplateSnippets(monaco: typeof Monaco): void {
  if (registeredMonacoInstances.has(monaco)) return;
  registeredMonacoInstances.add(monaco);

  for (const [languageId, snippets] of Object.entries(LANGUAGE_SNIPPETS)) {
    monaco.languages.registerCompletionItemProvider(languageId, {
      triggerCharacters: ['!'],
      provideCompletionItems(model, position) {
        const word = model.getWordUntilPosition(position);
        const linePrefix = model.getValueInRange({
          startLineNumber: position.lineNumber,
          startColumn: 1,
          endLineNumber: position.lineNumber,
          endColumn: position.column,
        });

        const hasBangPrefix = linePrefix.endsWith('!');
        const defaultRange: Monaco.IRange = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn,
        };
        const bangRange: Monaco.IRange = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: Math.max(1, position.column - 1),
          endColumn: position.column,
        };

        const suggestions: Monaco.languages.CompletionItem[] = snippets.map((snippet) => ({
          label: snippet.label,
          kind: monaco.languages.CompletionItemKind.Snippet,
          documentation: snippet.detail,
          detail: snippet.detail,
          insertText: snippet.insertText,
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range: snippet.label === '!' && hasBangPrefix ? bangRange : defaultRange,
        }));

        return { suggestions };
      },
    });
  }
}
