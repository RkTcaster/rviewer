// PreToolUse hook (Bash|PowerShell): bloquea las operaciones de git que hace el usuario.
// Reglas: docs/claude/git.md. Exit 2 = bloquear; stderr le llega a Claude.

const BLOCKED = [
  [/^(commit|push|merge|rebase)\b/, "commit/push/merge/rebase los hace el usuario"],
  [/^reset\b.*--hard\b/, "reset --hard descarta cambios"],
  [/^checkout\b.*(\s--(\s|$)|\s\.(\s|$))/, "checkout -- / checkout . descarta cambios"],
  [/^restore\b(?!.*--staged)/, "restore descarta cambios (solo se permite --staged)"],
  [/^clean\b.*\s-\w*f/, "clean -f borra archivos"],
  [/^branch\b.*(\s-\w*D\b|--delete\b.*--force\b|--force\b.*--delete\b)/, "branch -D borra branches"],
  [/^stash\s+(drop|clear)\b/, "stash drop/clear descarta cambios"],
];

let input = "";
for await (const chunk of process.stdin) input += chunk;

const command = JSON.parse(input || "{}")?.tool_input?.command ?? "";

for (const segment of command.split(/&&|\|\||[;|\n]/)) {
  // "git", flags globales opcionales (-C <dir>, -c k=v, --no-pager...), y el subcomando
  const m = segment.match(/(?:^|\s)git(?:\.exe)?((?:\s+(?:-[Cc]\s+\S+|--?[\w-]+(?:=\S+)?))*)\s+(.*)$/);
  if (!m) continue;
  const sub = m[2].trim();
  for (const [re, why] of BLOCKED) {
    if (re.test(sub)) {
      console.error(
        `Bloqueado por .claude/hooks/git-guard.mjs: "git ${sub}" — ${why}. ` +
          "Ver docs/claude/git.md: dejá los cambios en el working tree y avisale al usuario."
      );
      process.exit(2);
    }
  }
}
