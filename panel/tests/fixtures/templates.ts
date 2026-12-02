// The status templates of workflow-implement and workflow-implement-green, placeholders unfilled.
// Regenerate with the script in panel/tests/fixtures/README.md.
export default {
  "implement": "## Implementation Status\n\n**Completed**: <date>\n**Steps completed**: <step numbers> (<X> of <Y>)\n**Blocked steps**: <comma-separated step numbers, or \"none\">\n\n### Changes Made\n- `<file path>` — <what was done>\n- `<file path>` — <what was done>\n\n### Issues Encountered\n- <issue description, if any>\n- (none if clean)\n",
  "green": "## Implement Green Status\n\n**Completed**: <date>\n**Cycles completed**: <cycle numbers> (<X> of <Y>)\n**Blocked steps**: <comma-separated cycle numbers, or \"none\">\n**All tests passing**: yes | no\n\n### Changes Made\n- `<file path>` — <what was created/modified>\n- `<file path>` — <what was created/modified>\n\n### Test Results\n- Total: <count>, Passing: <count>, Failing: <count>\n\n### Issues\n- <any problems encountered>\n- (none if clean)\n"
}
