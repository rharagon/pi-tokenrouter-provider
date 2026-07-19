# Pi TokenRouter Provider

A fork of [`token-router`](https://github.com/sleeplesshan/token-router) adapted to add [tokenrouter.com](https://www.tokenrouter.com/) as a model provider for [pi](https://pi.dev).

It keeps the original lossless local line-routing Python router (`scripts/router.py`) and adds a TypeScript extension that lets you use tokenrouter.com models directly from pi.

## Installation

From npm (appears in the [Pi package gallery](https://pi.dev/packages)):

```bash
pi install npm:pi-tokenrouter-provider
```

From GitHub:

```bash
pi install git:github.com/rharagon/pi-tokenrouter-provider
```

Or with a local path for development:

```bash
pi -e ./pi-tokenrouter-provider
```

## Authentication

Get an API key from your [tokenrouter.com](https://www.tokenrouter.com/) dashboard.

Then set it as an environment variable:

```bash
export TOKENROUTER_API_KEY=sk-...
```

On Windows PowerShell:

```powershell
$env:TOKENROUTER_API_KEY="sk-..."
```

Or authenticate interactively in pi:

```
/login tokenrouter
```

and paste the API key when prompted.

## Usage

Select a model:

```
/model tokenrouter
```

or start pi directly with:

```bash
pi --provider tokenrouter --model gpt-4o
```

Model discovery runs at startup and is cached. If the catalog is unreachable, the cached list is used as a fallback.

Refresh the model list:

```
/tokenrouter-refresh
```

## Original token-router

The router still works as a standalone Python tool. See `scripts/router.py` and the original docs in `docs/token-router/`. A Pi skill is also included under `skills/token-router/`.

## License

MIT
