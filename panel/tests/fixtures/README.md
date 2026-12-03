`dw2.ts`, `dw3.ts` and `dw4.ts` are real archived scratchpads, kept so the parser is tested
against formats the skills actually wrote. `.workflow/` itself is never committed, so contact
details and hostnames are replaced before they land here. To regenerate from the repo root:

```bash
python3 - <<'PY'
import json
REPL = [('mitasych@gmail.com', 'author@example.com'),
        ('<work email>', 'author@example.com'),
        ('git@<work git host>', 'git@git.example.com'),
        ('<work git host>', 'git.example.com')]
for key, name in [('DW-2', 'dw2'), ('DW-3', 'dw3'), ('DW-4', 'dw4')]:
    body = open(f'.workflow/{key}-issue.md').read()
    for old, new in REPL:
        body = body.replace(old, new)
    head = (f'// .workflow/{key}-issue.md with contact details and hosts replaced, for parser tests.\n'
            '// Regenerate with the script in panel/tests/fixtures/README.md.\n')
    open(f'panel/tests/fixtures/{name}.ts', 'w').write(head + 'export default ' + json.dumps(body) + '\n')
PY
```

`mid.ts` and `tdd.ts` are hand-written.

`templates.ts` holds the status blocks exactly as `skills/workflow-implement/SKILL.md`,
`skills/workflow-implement-green/SKILL.md` and `skills/workflow-review/SKILL.md` (its `## Code Review`
block) print them, placeholders unfilled, so a test can fill them the way a skill would and check the
parser reads the result. `claude plugin test` cannot read a `SKILL.md`, so this copy goes stale
silently: **regenerate it whenever one of the templates changes**.

```bash
python3 - <<'PY'
import json, re
def block(path, heading):
    md = open(path).read()
    for m in re.finditer(r'```markdown\n(.*?)```', md, re.S):
        if m.group(1).startswith(heading):
            return m.group(1)
    raise SystemExit(f'no {heading} block in {path}')
out = {'implement': block('skills/workflow-implement/SKILL.md', '## Implementation Status'),
       'green': block('skills/workflow-implement-green/SKILL.md', '## Implement Green Status'),
       'review': block('skills/workflow-review/SKILL.md', '## Code Review')}
head = ('// The status templates of workflow-implement, workflow-implement-green and workflow-review, placeholders unfilled.\n'
        '// Regenerate with the script in panel/tests/fixtures/README.md.\n')
open('panel/tests/fixtures/templates.ts', 'w').write(head + 'export default ' + json.dumps(out, indent=2, ensure_ascii=False) + '\n')
PY
```
