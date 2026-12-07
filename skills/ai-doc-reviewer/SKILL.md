---
name: ai-doc-reviewer
description: Open a local Markdown file or directory in the ai-doc-reviewer annotation UI and return the clickable URL. Use when the user wants to review, annotate, or leave comments on a Markdown document.
---

# ai-doc-reviewer

Open a local Markdown document or directory in the ai-doc-reviewer web UI. The tool is read-only: it never modifies the document.

## Workflow

1. Confirm the target path exists and is a directory or a `.md` / `.markdown` / `.mdown` / `.txt` file. Do not read, edit, or rewrite the document.
2. Confirm the CLI is available:
   ```bash
   command -v ai-doc-reviewer
   ```
   If missing, ask the user to install it with `npm i -g ai-doc-reviewer` and stop.
3. Optionally check freshness:
   ```bash
   ai-doc-reviewer --version
   npm view ai-doc-reviewer version
   ```
   Skip the npm check when offline. If the installed version is older, mention the upgrade command; do not upgrade without asking.
4. Run exactly one target:
   ```bash
   ai-doc-reviewer open "<path>" --json
   ```
   Do not pass `--no-open` unless the user asks for no browser window. Do not pass more than one path.
5. Parse the JSON envelope:
   - On `{"ok": true}`, return `data.url` to the user as a clickable link.
   - On `{"ok": false}`, report `error.code` and `error.message`.
6. **Never construct, modify, or guess the URL.** Always use `data.url` exactly as returned.
7. Do not parse or summarize the document, and do not modify it. Human reviewers add annotations in the browser.

## Output

Return the URL exactly once, with a short sentence:

> 已在 ai-doc-reviewer 中打开：<data.url>

## Errors

| code | action |
|---|---|
| `FILE_NOT_FOUND` | Ask the user to check the path |
| `NOT_MARKDOWN` | Explain that only Markdown / text files are supported |
| `TOO_LARGE` | Explain the 8MB limit |
| `NOT_UTF8` | Explain that the file must be valid UTF-8 |
| `SERVER_START_FAILED` | Ask the user to run `ai-doc-reviewer doctor` |
| `INSTANCE_CONFLICT` | Ask the user to run `ai-doc-reviewer restart` |
| `INVALID_ARGS` | Re-check that exactly one path was passed |
