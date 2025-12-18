const c = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  italic: "\x1b[3m",
  
  primary: "\x1b[38;2;250;178;131m",
  secondary: "\x1b[38;2;122;162;247m", 
  success: "\x1b[38;2;158;206;106m",
  warning: "\x1b[38;2;224;175;104m",
  error: "\x1b[38;2;247;118;142m",
  text: "\x1b[38;2;192;202;245m",
  muted: "\x1b[38;2;86;95;137m",
  
  bgPanel: "\x1b[48;2;36;40;59m",
}

const LOGO = [
  ["█▀▀█ █▀▀▀ █▀▀▀ ", "█▀▀▄ █▀▀█ █▀▀▄ █▀▀▀"],
  ["█▄▄█ █░▀█ █▀▀▀ ", "█░░█ █░░█ █░░█ █▀▀▀"],
  ["▀░░▀ ▀▀▀▀ ▀▀▀▀ ", "▀  ▀ ▀▀▀▀ ▀▀▀▀ ▀▀▀▀"],
]

function write(text) {
  process.stdout.write(text)
}

function writeln(text = "") {
  console.log(text)
}

function logo() {
  let l = ",".repeat(5).split(",");
  for (const [left, right] of LOGO) {
    l.push(`${c.muted}${left}${c.reset}${c.text}${c.bold}${right}${c.reset}`)
  }
  l.push(`${c.text}AI coding agent build by the ${c.primary}frointer${c.text}, for coding.`);
  l.push(`${c.muted}Tip:${c.text} Type better ${c.primary}context${c.text} for better results!`);
  
  return l.join("\n");
}

function userMsg(text) {
  writeln()
  writeln(`${c.secondary}${c.bold}You:${c.reset}`)
  writeln(`  ${c.text}${text}${c.reset}`)
}

function assistantStart() {
  writeln()
  writeln(`${c.primary}${c.bold}Assistant:${c.reset}`)
}

function assistantChunk(text) {
  write(`${c.text}${text}${c.reset}`)
}

function assistantEnd() {
  writeln()
}

function toolStart(name) {
  writeln(`  ${c.success}▶ ${c.bold}${name}${c.reset}${c.muted} running...${c.reset}`)
}

function toolDone(name, output) {
  write(`\x1b[1A\x1b[2K`)
  writeln(`  ${c.success}✓ ${c.bold}${name}${c.reset}`)
  if (output) {
    const truncated = output.length > 400 ? output.slice(0, 400) + "..." : output
    const lines = truncated.split("\n").slice(0, 8)
    for (const line of lines) {
      writeln(`    ${c.muted}${line}${c.reset}`)
    }
  }
}

export const ui = {
  logo,
  userMsg,
  assistantStart,
  assistantChunk,
  assistantEnd,
  toolStart,
  toolDone
}
