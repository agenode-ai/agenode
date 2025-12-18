import { ansi, theme } from "./tui.js"

const colors = {
  keyword: ansi.rgb(198, 120, 221),
  string: ansi.rgb(152, 195, 121),
  number: ansi.rgb(209, 154, 102),
  comment: ansi.rgb(92, 99, 112),
  function: ansi.rgb(97, 175, 239),
  operator: ansi.rgb(86, 182, 194),
  punctuation: theme.text,
  variable: ansi.rgb(224, 108, 117),
  type: ansi.rgb(229, 192, 123),
  property: ansi.rgb(152, 195, 121),
  tag: ansi.rgb(224, 108, 117),
  attribute: ansi.rgb(209, 154, 102),
  default: theme.text,
}

const KEYWORDS = {
  js: ["const", "let", "var", "function", "return", "if", "else", "for", "while", "do", "switch", "case", "break", "continue", "new", "this", "class", "extends", "import", "export", "from", "default", "async", "await", "try", "catch", "finally", "throw", "typeof", "instanceof", "in", "of", "null", "undefined", "true", "false", "void", "delete", "yield", "static", "get", "set", "super"],
  ts: ["const", "let", "var", "function", "return", "if", "else", "for", "while", "do", "switch", "case", "break", "continue", "new", "this", "class", "extends", "import", "export", "from", "default", "async", "await", "try", "catch", "finally", "throw", "typeof", "instanceof", "in", "of", "null", "undefined", "true", "false", "void", "delete", "yield", "static", "get", "set", "super", "interface", "type", "enum", "implements", "private", "public", "protected", "readonly", "as", "is", "keyof", "never", "unknown", "any", "namespace", "declare", "abstract"],
  python: ["def", "class", "if", "elif", "else", "for", "while", "return", "import", "from", "as", "try", "except", "finally", "raise", "with", "pass", "break", "continue", "and", "or", "not", "in", "is", "None", "True", "False", "lambda", "yield", "global", "nonlocal", "assert", "async", "await", "del"],
  go: ["func", "package", "import", "var", "const", "type", "struct", "interface", "map", "chan", "if", "else", "for", "range", "switch", "case", "default", "break", "continue", "return", "go", "defer", "select", "fallthrough", "nil", "true", "false", "iota", "make", "new", "len", "cap", "append", "copy", "delete"],
  rust: ["fn", "let", "mut", "const", "if", "else", "for", "while", "loop", "match", "return", "break", "continue", "struct", "enum", "impl", "trait", "pub", "mod", "use", "as", "self", "super", "crate", "where", "async", "await", "move", "ref", "static", "type", "unsafe", "extern", "dyn", "true", "false", "None", "Some", "Ok", "Err"],
  bash: ["if", "then", "else", "elif", "fi", "for", "while", "do", "done", "case", "esac", "function", "return", "exit", "export", "local", "readonly", "declare", "unset", "shift", "source", "alias", "eval", "exec", "trap", "true", "false"],
  sql: ["SELECT", "FROM", "WHERE", "AND", "OR", "NOT", "IN", "IS", "NULL", "AS", "ON", "JOIN", "LEFT", "RIGHT", "INNER", "OUTER", "FULL", "CROSS", "GROUP", "BY", "ORDER", "ASC", "DESC", "LIMIT", "OFFSET", "INSERT", "INTO", "VALUES", "UPDATE", "SET", "DELETE", "CREATE", "TABLE", "INDEX", "VIEW", "DROP", "ALTER", "ADD", "COLUMN", "PRIMARY", "KEY", "FOREIGN", "REFERENCES", "UNIQUE", "DEFAULT", "CHECK", "CONSTRAINT", "HAVING", "UNION", "ALL", "DISTINCT", "CASE", "WHEN", "THEN", "ELSE", "END", "EXISTS", "LIKE", "BETWEEN", "COUNT", "SUM", "AVG", "MIN", "MAX", "CAST", "COALESCE", "NULLIF", "TRUE", "FALSE"],
  c: ["auto", "break", "case", "char", "const", "continue", "default", "do", "double", "else", "enum", "extern", "float", "for", "goto", "if", "inline", "int", "long", "register", "restrict", "return", "short", "signed", "sizeof", "static", "struct", "switch", "typedef", "union", "unsigned", "void", "volatile", "while", "_Bool", "_Complex", "_Imaginary", "NULL", "true", "false"],
  cpp: ["auto", "break", "case", "char", "const", "continue", "default", "do", "double", "else", "enum", "extern", "float", "for", "goto", "if", "inline", "int", "long", "register", "return", "short", "signed", "sizeof", "static", "struct", "switch", "typedef", "union", "unsigned", "void", "volatile", "while", "class", "public", "private", "protected", "virtual", "override", "final", "new", "delete", "this", "friend", "namespace", "using", "template", "typename", "try", "catch", "throw", "nullptr", "true", "false", "constexpr", "noexcept", "static_cast", "dynamic_cast", "const_cast", "reinterpret_cast", "operator", "explicit", "mutable", "thread_local", "alignas", "alignof", "decltype", "concept", "requires", "co_await", "co_return", "co_yield"],
  csharp: ["abstract", "as", "base", "bool", "break", "byte", "case", "catch", "char", "checked", "class", "const", "continue", "decimal", "default", "delegate", "do", "double", "else", "enum", "event", "explicit", "extern", "false", "finally", "fixed", "float", "for", "foreach", "goto", "if", "implicit", "in", "int", "interface", "internal", "is", "lock", "long", "namespace", "new", "null", "object", "operator", "out", "override", "params", "private", "protected", "public", "readonly", "ref", "return", "sbyte", "sealed", "short", "sizeof", "stackalloc", "static", "string", "struct", "switch", "this", "throw", "true", "try", "typeof", "uint", "ulong", "unchecked", "unsafe", "ushort", "using", "virtual", "void", "volatile", "while", "async", "await", "var", "dynamic", "yield", "get", "set", "add", "remove", "partial", "where", "select", "from", "orderby", "join", "let", "on", "equals", "into", "group", "by", "ascending", "descending"],
  html: [],
  css: [],
  json: [],
}

const TYPES = {
  ts: ["string", "number", "boolean", "object", "void", "null", "undefined", "never", "unknown", "any", "Array", "Promise", "Map", "Set", "Record", "Partial", "Required", "Readonly", "Pick", "Omit"],
  go: ["string", "int", "int8", "int16", "int32", "int64", "uint", "uint8", "uint16", "uint32", "uint64", "float32", "float64", "bool", "byte", "rune", "error", "any"],
  rust: ["i8", "i16", "i32", "i64", "i128", "isize", "u8", "u16", "u32", "u64", "u128", "usize", "f32", "f64", "bool", "char", "str", "String", "Vec", "Option", "Result", "Box", "Rc", "Arc", "Cell", "RefCell"],
  c: ["int", "char", "float", "double", "void", "short", "long", "signed", "unsigned", "size_t", "ptrdiff_t", "int8_t", "int16_t", "int32_t", "int64_t", "uint8_t", "uint16_t", "uint32_t", "uint64_t", "bool", "FILE"],
  cpp: ["int", "char", "float", "double", "void", "short", "long", "signed", "unsigned", "bool", "wchar_t", "char16_t", "char32_t", "size_t", "string", "vector", "map", "set", "list", "array", "deque", "queue", "stack", "pair", "tuple", "unique_ptr", "shared_ptr", "weak_ptr", "optional", "variant", "any", "span", "string_view"],
  csharp: ["int", "string", "bool", "float", "double", "decimal", "char", "byte", "sbyte", "short", "ushort", "uint", "long", "ulong", "object", "dynamic", "var", "void", "List", "Dictionary", "HashSet", "Queue", "Stack", "Array", "Task", "Action", "Func", "IEnumerable", "ICollection", "IList"],
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function highlightJS(code) {
  let result = code
  const tokens = []
  
  const commentMatch = code.match(/\/\/.*$/)
  if (commentMatch) {
    const idx = commentMatch.index
    tokens.push({ start: idx, end: code.length, color: colors.comment, text: commentMatch[0] })
    result = code.slice(0, idx)
  }
  
  const stringRegex = /(['"`])(?:(?!\1|\\).|\\.)*\1/g
  let match
  while ((match = stringRegex.exec(result)) !== null) {
    tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.string, text: match[0] })
  }
  
  const numRegex = /\b(\d+\.?\d*|0x[0-9a-fA-F]+|0b[01]+|0o[0-7]+)\b/g
  while ((match = numRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
      tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.number, text: match[0] })
    }
  }
  
  for (const kw of KEYWORDS.js) {
    const kwRegex = new RegExp(`\\b${escapeRegex(kw)}\\b`, 'g')
    while ((match = kwRegex.exec(result)) !== null) {
      if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
        tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.keyword, text: match[0] })
      }
    }
  }
  
  const funcRegex = /\b([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(/g
  while ((match = funcRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end) && !KEYWORDS.js.includes(match[1])) {
      tokens.push({ start: match.index, end: match.index + match[1].length, color: colors.function, text: match[1] })
    }
  }
  
  return applyTokens(code, tokens)
}

function highlightTS(code) {
  let result = code
  const tokens = []
  
  const commentMatch = code.match(/\/\/.*$/)
  if (commentMatch) {
    const idx = commentMatch.index
    tokens.push({ start: idx, end: code.length, color: colors.comment, text: commentMatch[0] })
    result = code.slice(0, idx)
  }
  
  const stringRegex = /(['"`])(?:(?!\1|\\).|\\.)*\1/g
  let match
  while ((match = stringRegex.exec(result)) !== null) {
    tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.string, text: match[0] })
  }
  
  const numRegex = /\b(\d+\.?\d*|0x[0-9a-fA-F]+)\b/g
  while ((match = numRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
      tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.number, text: match[0] })
    }
  }
  
  for (const type of TYPES.ts || []) {
    const typeRegex = new RegExp(`\\b${escapeRegex(type)}\\b`, 'g')
    while ((match = typeRegex.exec(result)) !== null) {
      if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
        tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.type, text: match[0] })
      }
    }
  }
  
  for (const kw of KEYWORDS.ts) {
    const kwRegex = new RegExp(`\\b${escapeRegex(kw)}\\b`, 'g')
    while ((match = kwRegex.exec(result)) !== null) {
      if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
        tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.keyword, text: match[0] })
      }
    }
  }
  
  const funcRegex = /\b([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(/g
  while ((match = funcRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end) && !KEYWORDS.ts.includes(match[1])) {
      tokens.push({ start: match.index, end: match.index + match[1].length, color: colors.function, text: match[1] })
    }
  }
  
  return applyTokens(code, tokens)
}

function highlightPython(code) {
  const tokens = []
  let result = code
  
  const commentMatch = code.match(/#.*$/)
  if (commentMatch) {
    const idx = commentMatch.index
    tokens.push({ start: idx, end: code.length, color: colors.comment, text: commentMatch[0] })
    result = code.slice(0, idx)
  }
  
  const stringRegex = /('''[\s\S]*?'''|"""[\s\S]*?"""|'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")/g
  let match
  while ((match = stringRegex.exec(result)) !== null) {
    tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.string, text: match[0] })
  }
  
  const numRegex = /\b(\d+\.?\d*|0x[0-9a-fA-F]+|0b[01]+|0o[0-7]+)\b/g
  while ((match = numRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
      tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.number, text: match[0] })
    }
  }
  
  for (const kw of KEYWORDS.python) {
    const kwRegex = new RegExp(`\\b${escapeRegex(kw)}\\b`, 'g')
    while ((match = kwRegex.exec(result)) !== null) {
      if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
        tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.keyword, text: match[0] })
      }
    }
  }
  
  const funcRegex = /\b([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/g
  while ((match = funcRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end) && !KEYWORDS.python.includes(match[1])) {
      tokens.push({ start: match.index, end: match.index + match[1].length, color: colors.function, text: match[1] })
    }
  }
  
  return applyTokens(code, tokens)
}

function highlightBash(code) {
  const tokens = []
  let result = code
  
  const commentMatch = code.match(/#.*$/)
  if (commentMatch && !code.slice(0, commentMatch.index).includes('"') && !code.slice(0, commentMatch.index).includes("'")) {
    const idx = commentMatch.index
    tokens.push({ start: idx, end: code.length, color: colors.comment, text: commentMatch[0] })
    result = code.slice(0, idx)
  }
  
  const stringRegex = /(['"])(?:(?!\1|\\).|\\.)*\1/g
  let match
  while ((match = stringRegex.exec(result)) !== null) {
    tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.string, text: match[0] })
  }
  
  const varRegex = /\$[a-zA-Z_][a-zA-Z0-9_]*|\$\{[^}]+\}/g
  while ((match = varRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
      tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.variable, text: match[0] })
    }
  }
  
  for (const kw of KEYWORDS.bash) {
    const kwRegex = new RegExp(`\\b${escapeRegex(kw)}\\b`, 'g')
    while ((match = kwRegex.exec(result)) !== null) {
      if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
        tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.keyword, text: match[0] })
      }
    }
  }
  
  return applyTokens(code, tokens)
}

function highlightJSON(code) {
  const tokens = []
  
  const keyRegex = /"([^"]+)"\s*:/g
  let match
  while ((match = keyRegex.exec(code)) !== null) {
    tokens.push({ start: match.index, end: match.index + match[1].length + 2, color: colors.property, text: `"${match[1]}"` })
  }
  
  const stringRegex = /:\s*"([^"]*)"/g
  while ((match = stringRegex.exec(code)) !== null) {
    const strStart = match.index + match[0].indexOf('"')
    tokens.push({ start: strStart, end: strStart + match[1].length + 2, color: colors.string, text: `"${match[1]}"` })
  }
  
  const numRegex = /:\s*(-?\d+\.?\d*)/g
  while ((match = numRegex.exec(code)) !== null) {
    const numStart = match.index + match[0].indexOf(match[1])
    if (!tokens.some(t => numStart >= t.start && numStart < t.end)) {
      tokens.push({ start: numStart, end: numStart + match[1].length, color: colors.number, text: match[1] })
    }
  }
  
  const boolRegex = /\b(true|false|null)\b/g
  while ((match = boolRegex.exec(code)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
      tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.keyword, text: match[0] })
    }
  }
  
  return applyTokens(code, tokens)
}

function highlightSQL(code) {
  const tokens = []
  
  const commentMatch = code.match(/--.*$/)
  if (commentMatch) {
    tokens.push({ start: commentMatch.index, end: code.length, color: colors.comment, text: commentMatch[0] })
  }
  
  const stringRegex = /'(?:[^'\\]|\\.)*'/g
  let match
  while ((match = stringRegex.exec(code)) !== null) {
    tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.string, text: match[0] })
  }
  
  const numRegex = /\b(\d+\.?\d*)\b/g
  while ((match = numRegex.exec(code)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
      tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.number, text: match[0] })
    }
  }
  
  for (const kw of KEYWORDS.sql) {
    const kwRegex = new RegExp(`\\b${escapeRegex(kw)}\\b`, 'gi')
    while ((match = kwRegex.exec(code)) !== null) {
      if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
        tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.keyword, text: match[0] })
      }
    }
  }
  
  return applyTokens(code, tokens)
}

function highlightGo(code) {
  const tokens = []
  let result = code
  
  const commentMatch = code.match(/\/\/.*$/)
  if (commentMatch) {
    const idx = commentMatch.index
    tokens.push({ start: idx, end: code.length, color: colors.comment, text: commentMatch[0] })
    result = code.slice(0, idx)
  }
  
  const stringRegex = /(['"`])(?:(?!\1|\\).|\\.)*\1/g
  let match
  while ((match = stringRegex.exec(result)) !== null) {
    tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.string, text: match[0] })
  }
  
  const numRegex = /\b(\d+\.?\d*|0x[0-9a-fA-F]+)\b/g
  while ((match = numRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
      tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.number, text: match[0] })
    }
  }
  
  for (const type of TYPES.go || []) {
    const typeRegex = new RegExp(`\\b${escapeRegex(type)}\\b`, 'g')
    while ((match = typeRegex.exec(result)) !== null) {
      if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
        tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.type, text: match[0] })
      }
    }
  }
  
  for (const kw of KEYWORDS.go) {
    const kwRegex = new RegExp(`\\b${escapeRegex(kw)}\\b`, 'g')
    while ((match = kwRegex.exec(result)) !== null) {
      if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
        tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.keyword, text: match[0] })
      }
    }
  }
  
  const funcRegex = /\b([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/g
  while ((match = funcRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end) && !KEYWORDS.go.includes(match[1])) {
      tokens.push({ start: match.index, end: match.index + match[1].length, color: colors.function, text: match[1] })
    }
  }
  
  return applyTokens(code, tokens)
}

function highlightRust(code) {
  const tokens = []
  let result = code
  
  const commentMatch = code.match(/\/\/.*$/)
  if (commentMatch) {
    const idx = commentMatch.index
    tokens.push({ start: idx, end: code.length, color: colors.comment, text: commentMatch[0] })
    result = code.slice(0, idx)
  }
  
  const stringRegex = /"(?:[^"\\]|\\.)*"/g
  let match
  while ((match = stringRegex.exec(result)) !== null) {
    tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.string, text: match[0] })
  }
  
  const numRegex = /\b(\d+\.?\d*|0x[0-9a-fA-F]+|0b[01]+|0o[0-7]+)(_?\d+)*[iuf]?(8|16|32|64|128|size)?\b/g
  while ((match = numRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
      tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.number, text: match[0] })
    }
  }
  
  for (const type of TYPES.rust || []) {
    const typeRegex = new RegExp(`\\b${escapeRegex(type)}\\b`, 'g')
    while ((match = typeRegex.exec(result)) !== null) {
      if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
        tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.type, text: match[0] })
      }
    }
  }
  
  for (const kw of KEYWORDS.rust) {
    const kwRegex = new RegExp(`\\b${escapeRegex(kw)}\\b`, 'g')
    while ((match = kwRegex.exec(result)) !== null) {
      if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
        tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.keyword, text: match[0] })
      }
    }
  }
  
  const macroRegex = /\b([a-zA-Z_][a-zA-Z0-9_]*)!/g
  while ((match = macroRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
      tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.function, text: match[0] })
    }
  }
  
  return applyTokens(code, tokens)
}

function highlightC(code) {
  const tokens = []
  let result = code
  
  const commentMatch = code.match(/\/\/.*$/)
  if (commentMatch) {
    const idx = commentMatch.index
    tokens.push({ start: idx, end: code.length, color: colors.comment, text: commentMatch[0] })
    result = code.slice(0, idx)
  }
  
  const blockCommentMatch = code.match(/\/\*.*?\*\//)
  if (blockCommentMatch) {
    tokens.push({ start: blockCommentMatch.index, end: blockCommentMatch.index + blockCommentMatch[0].length, color: colors.comment, text: blockCommentMatch[0] })
  }
  
  const stringRegex = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g
  let match
  while ((match = stringRegex.exec(result)) !== null) {
    tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.string, text: match[0] })
  }
  
  const numRegex = /\b(\d+\.?\d*[fFlLuU]*|0x[0-9a-fA-F]+[lLuU]*|0b[01]+)\b/g
  while ((match = numRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
      tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.number, text: match[0] })
    }
  }
  
  const preprocessorRegex = /^(\s*#\s*\w+)/
  const prepMatch = code.match(preprocessorRegex)
  if (prepMatch) {
    tokens.push({ start: prepMatch.index, end: prepMatch.index + prepMatch[0].length, color: colors.keyword, text: prepMatch[0] })
  }
  
  for (const type of TYPES.c || []) {
    const typeRegex = new RegExp(`\\b${escapeRegex(type)}\\b`, 'g')
    while ((match = typeRegex.exec(result)) !== null) {
      if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
        tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.type, text: match[0] })
      }
    }
  }
  
  for (const kw of KEYWORDS.c) {
    const kwRegex = new RegExp(`\\b${escapeRegex(kw)}\\b`, 'g')
    while ((match = kwRegex.exec(result)) !== null) {
      if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
        tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.keyword, text: match[0] })
      }
    }
  }
  
  const funcRegex = /\b([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/g
  while ((match = funcRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end) && !KEYWORDS.c.includes(match[1])) {
      tokens.push({ start: match.index, end: match.index + match[1].length, color: colors.function, text: match[1] })
    }
  }
  
  return applyTokens(code, tokens)
}

function highlightCpp(code) {
  const tokens = []
  let result = code
  
  const commentMatch = code.match(/\/\/.*$/)
  if (commentMatch) {
    const idx = commentMatch.index
    tokens.push({ start: idx, end: code.length, color: colors.comment, text: commentMatch[0] })
    result = code.slice(0, idx)
  }
  
  const stringRegex = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|R"([^(]*)\([\s\S]*?\)\1"/g
  let match
  while ((match = stringRegex.exec(result)) !== null) {
    tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.string, text: match[0] })
  }
  
  const numRegex = /\b(\d+\.?\d*[fFlLuU]*|0x[0-9a-fA-F]+[lLuU]*|0b[01]+)\b/g
  while ((match = numRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
      tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.number, text: match[0] })
    }
  }
  
  const preprocessorRegex = /^(\s*#\s*\w+)/
  const prepMatch = code.match(preprocessorRegex)
  if (prepMatch) {
    tokens.push({ start: prepMatch.index, end: prepMatch.index + prepMatch[0].length, color: colors.keyword, text: prepMatch[0] })
  }
  
  for (const type of TYPES.cpp || []) {
    const typeRegex = new RegExp(`\\b${escapeRegex(type)}\\b`, 'g')
    while ((match = typeRegex.exec(result)) !== null) {
      if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
        tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.type, text: match[0] })
      }
    }
  }
  
  for (const kw of KEYWORDS.cpp) {
    const kwRegex = new RegExp(`\\b${escapeRegex(kw)}\\b`, 'g')
    while ((match = kwRegex.exec(result)) !== null) {
      if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
        tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.keyword, text: match[0] })
      }
    }
  }
  
  const templateRegex = /\b([A-Z][a-zA-Z0-9_]*)\s*</g
  while ((match = templateRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
      tokens.push({ start: match.index, end: match.index + match[1].length, color: colors.type, text: match[1] })
    }
  }
  
  const funcRegex = /\b([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/g
  while ((match = funcRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end) && !KEYWORDS.cpp.includes(match[1])) {
      tokens.push({ start: match.index, end: match.index + match[1].length, color: colors.function, text: match[1] })
    }
  }
  
  return applyTokens(code, tokens)
}

function highlightCSharp(code) {
  const tokens = []
  let result = code
  
  const commentMatch = code.match(/\/\/.*$/)
  if (commentMatch) {
    const idx = commentMatch.index
    tokens.push({ start: idx, end: code.length, color: colors.comment, text: commentMatch[0] })
    result = code.slice(0, idx)
  }
  
  const stringRegex = /@"(?:[^"]|"")*"|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\$"(?:[^"\\]|\\.)*"/g
  let match
  while ((match = stringRegex.exec(result)) !== null) {
    tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.string, text: match[0] })
  }
  
  const numRegex = /\b(\d+\.?\d*[fFdDmM]?|0x[0-9a-fA-F]+[lL]?)\b/g
  while ((match = numRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
      tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.number, text: match[0] })
    }
  }
  
  for (const type of TYPES.csharp || []) {
    const typeRegex = new RegExp(`\\b${escapeRegex(type)}\\b`, 'g')
    while ((match = typeRegex.exec(result)) !== null) {
      if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
        tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.type, text: match[0] })
      }
    }
  }
  
  for (const kw of KEYWORDS.csharp) {
    const kwRegex = new RegExp(`\\b${escapeRegex(kw)}\\b`, 'g')
    while ((match = kwRegex.exec(result)) !== null) {
      if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
        tokens.push({ start: match.index, end: match.index + match[0].length, color: colors.keyword, text: match[0] })
      }
    }
  }
  
  const genericRegex = /\b([A-Z][a-zA-Z0-9_]*)\s*</g
  while ((match = genericRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
      tokens.push({ start: match.index, end: match.index + match[1].length, color: colors.type, text: match[1] })
    }
  }
  
  const attrRegex = /\[([A-Z][a-zA-Z0-9_]*)\]/g
  while ((match = attrRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end)) {
      tokens.push({ start: match.index + 1, end: match.index + 1 + match[1].length, color: colors.attribute, text: match[1] })
    }
  }
  
  const funcRegex = /\b([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/g
  while ((match = funcRegex.exec(result)) !== null) {
    if (!tokens.some(t => match.index >= t.start && match.index < t.end) && !KEYWORDS.csharp.includes(match[1])) {
      tokens.push({ start: match.index, end: match.index + match[1].length, color: colors.function, text: match[1] })
    }
  }
  
  return applyTokens(code, tokens)
}

function applyTokens(code, tokens) {
  if (tokens.length === 0) return `${colors.default}${code}${ansi.reset}`
  
  tokens.sort((a, b) => a.start - b.start)
  
  let result = ""
  let lastEnd = 0
  
  for (const token of tokens) {
    if (token.start > lastEnd) {
      result += `${colors.default}${code.slice(lastEnd, token.start)}${ansi.reset}`
    }
    if (token.start >= lastEnd) {
      result += `${token.color}${code.slice(token.start, token.end)}${ansi.reset}`
      lastEnd = token.end
    }
  }
  
  if (lastEnd < code.length) {
    result += `${colors.default}${code.slice(lastEnd)}${ansi.reset}`
  }
  
  return result
}

export function highlight(code, language) {
  const lang = language.toLowerCase()
  
  switch (lang) {
    case "javascript":
    case "js":
    case "jsx":
      return highlightJS(code)
    case "typescript":
    case "ts":
    case "tsx":
      return highlightTS(code)
    case "python":
    case "py":
      return highlightPython(code)
    case "bash":
    case "sh":
    case "shell":
    case "zsh":
      return highlightBash(code)
    case "json":
      return highlightJSON(code)
    case "sql":
      return highlightSQL(code)
    case "go":
    case "golang":
      return highlightGo(code)
    case "rust":
    case "rs":
      return highlightRust(code)
    case "c":
    case "h":
      return highlightC(code)
    case "cpp":
    case "c++":
    case "cxx":
    case "cc":
    case "hpp":
    case "hxx":
      return highlightCpp(code)
    case "csharp":
    case "cs":
    case "c#":
      return highlightCSharp(code)
    default:
      return `${colors.default}${code}${ansi.reset}`
  }
}
