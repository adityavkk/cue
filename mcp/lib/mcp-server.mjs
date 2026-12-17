import { checkDeck, screenshotSlides } from './auditor.mjs'
import { closeAllBrowsers } from './browser.mjs'
import {
  discoverDecks,
  getOutline,
  getSlide,
  reorderSlides,
  updateNotes,
} from './deck-parser.mjs'
import {
  ALLOWED_STAGE_COMMANDS,
  getStageStatus,
  gotoStageSlide,
  sendStageControl,
} from './stage-ipc.mjs'

export const SERVER_INFO = {
  name: 'cue-mcp',
  version: '0.1.0',
}

const SUPPORTED_PROTOCOL_VERSIONS = new Set([
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
])

export const TOOL_DEFINITIONS = [
  {
    name: 'list_decks',
    description:
      'Recursively discover Cue/Longhand HTML presentation decks (containing .deck and .slide markup) under rootDir, returning paths, titles, slide counts, and whether a notes.md sidecar exists.',
    inputSchema: {
      type: 'object',
      properties: {
        rootDir: {
          type: 'string',
          description: 'Directory to search recursively (defaults to current working directory).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_outline',
    description:
      'Parse a Cue HTML deck non-destructively and return structured metadata for every slide (1-based slideNumber, dataId, title, part, chapter, appendix, fragmentCount, hasVideo, hasEmbed, merged speaker notes, and main vs appendix counts).',
    inputSchema: {
      type: 'object',
      properties: {
        deckPath: {
          type: 'string',
          description: 'Path to the Cue HTML deck file.',
        },
      },
      required: ['deckPath'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_slide',
    description:
      'Return parsed metadata, current speaker notes, and raw <section class="slide">...</section> HTML for a single slide addressed by 1-based slide number or data-id.',
    inputSchema: {
      type: 'object',
      properties: {
        deckPath: {
          type: 'string',
          description: 'Path to the Cue HTML deck file.',
        },
        slide: {
          oneOf: [{ type: 'integer', minimum: 1 }, { type: 'string', minLength: 1 }],
          description: '1-based slide number, explicit data-id, or derived slide slug.',
        },
      },
      required: ['deckPath', 'slide'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_notes',
    description:
      'Safely update speaker notes for one or more slides either in the HTML data-notes attribute (default, properly escaped) or in a sibling notes.md sidecar file without disturbing other deck markup.',
    inputSchema: {
      type: 'object',
      properties: {
        deckPath: {
          type: 'string',
          description: 'Path to the Cue HTML deck file.',
        },
        updates: {
          type: 'array',
          minItems: 1,
          items: {
            type: 'object',
            properties: {
              slide: {
                oneOf: [{ type: 'integer', minimum: 1 }, { type: 'string', minLength: 1 }],
                description: '1-based slide number, explicit data-id, or derived slide slug.',
              },
              notes: {
                type: 'string',
                description: 'New speaker notes text for the slide.',
              },
            },
            required: ['slide', 'notes'],
            additionalProperties: false,
          },
          description: 'List of slide note updates to apply atomically.',
        },
        target: {
          type: 'string',
          enum: ['html', 'sidecar'],
          default: 'html',
          description: 'Write notes into HTML data-notes attributes ("html") or sibling notes.md ("sidecar").',
        },
      },
      required: ['deckPath', 'updates'],
      additionalProperties: false,
    },
  },
  {
    name: 'reorder_slides',
    description:
      'Safely reorder <section class="slide">...</section> elements in a Cue HTML deck using a complete permutation of all slides (1-based slide numbers or data-ids) and update notes.md if present.',
    inputSchema: {
      type: 'object',
      properties: {
        deckPath: {
          type: 'string',
          description: 'Path to the Cue HTML deck file.',
        },
        order: {
          type: 'array',
          minItems: 1,
          items: {
            oneOf: [{ type: 'integer', minimum: 1 }, { type: 'string', minLength: 1 }],
          },
          description: 'New order of slides as a complete permutation of 1-based numbers or data-ids.',
        },
      },
      required: ['deckPath', 'order'],
      additionalProperties: false,
    },
  },
  {
    name: 'check_deck',
    description:
      'Launch headless Chromium over a local static server and audit every slide (and optionally every build step) for overflow, broken images, HTTP >= 400 errors, console/page errors, duplicate data-ids, missing speaker notes, and Piazzolla/Go Mono font loading.',
    inputSchema: {
      type: 'object',
      properties: {
        deckPath: {
          type: 'string',
          description: 'Path to the Cue HTML deck file.',
        },
        viewport: {
          type: 'object',
          properties: {
            width: { type: 'integer', minimum: 320, default: 1280 },
            height: { type: 'integer', minimum: 240, default: 720 },
          },
          additionalProperties: false,
          description: 'CSS viewport dimensions to test (defaults to 1280x720).',
        },
        theme: {
          type: 'string',
          enum: ['light', 'dark'],
          default: 'light',
          description: 'Color theme to audit ("light" or "dark").',
        },
        includeSteps: {
          type: 'boolean',
          default: false,
          description: 'When true, audit every fragment build step (0..fragmentCount) on every slide.',
        },
      },
      required: ['deckPath'],
      additionalProperties: false,
    },
  },
  {
    name: 'screenshot_slides',
    description:
      'Render high-DPI PNG screenshots of requested slides (or all slides) in settled state or across build steps, save them to outputDir, and optionally return inline MCP image blocks when returnImages is true and count <= 6.',
    inputSchema: {
      type: 'object',
      properties: {
        deckPath: {
          type: 'string',
          description: 'Path to the Cue HTML deck file.',
        },
        slides: {
          type: 'array',
          items: {
            oneOf: [{ type: 'integer', minimum: 1 }, { type: 'string', minLength: 1 }],
          },
          description: 'Optional list of 1-based slide numbers or data-ids to capture (defaults to all slides).',
        },
        outputDir: {
          type: 'string',
          description: 'Directory to write PNG screenshots (created if missing; defaults to a temporary directory).',
        },
        theme: {
          type: 'string',
          enum: ['light', 'dark'],
          default: 'light',
          description: 'Color theme to capture ("light" or "dark").',
        },
        width: {
          type: 'integer',
          minimum: 320,
          default: 1920,
          description: 'CSS viewport width (defaults to 1920).',
        },
        height: {
          type: 'integer',
          minimum: 240,
          default: 1080,
          description: 'CSS viewport height (defaults to 1080).',
        },
        deviceScaleFactor: {
          type: 'number',
          minimum: 1,
          maximum: 3,
          default: 2,
          description: 'Display pixel density multiplier (defaults to 2 for high-DPI retina PNGs).',
        },
        includeSteps: {
          type: 'boolean',
          default: false,
          description: 'When true, capture every fragment build step (0..fragmentCount) per slide.',
        },
        returnImages: {
          type: 'boolean',
          default: false,
          description: 'When true and captured image count <= 6, include MCP image content blocks in the response.',
        },
      },
      required: ['deckPath'],
      additionalProperties: false,
    },
  },
  {
    name: 'goto_slide',
    description:
      'Jump a running Cue.app stage window to a specific slide (and optional build step) via its local loopback IPC server.',
    inputSchema: {
      type: 'object',
      properties: {
        slide: {
          oneOf: [{ type: 'integer', minimum: 1 }, { type: 'string', minLength: 1 }],
          description: '1-based slide number or data-id to jump to.',
        },
        step: {
          type: 'integer',
          minimum: 0,
          description: 'Optional fragment build step index (0-based).',
        },
      },
      required: ['slide'],
      additionalProperties: false,
    },
  },
  {
    name: 'stage_control',
    description:
      'Send a live stage control command (navigation, reload, theme, laser, pen, highlighter, spotlight, curtain, clearInk, overview, notes) to a running Cue.app instance via its local IPC contract.',
    inputSchema: {
      type: 'object',
      properties: {
        cmd: {
          type: 'string',
          enum: Array.from(ALLOWED_STAGE_COMMANDS),
          description: 'Stage control command to execute.',
        },
        slide: {
          oneOf: [{ type: 'integer', minimum: 1 }, { type: 'string', minLength: 1 }],
          description: 'Optional slide target (for cmd="goto").',
        },
        step: {
          type: 'integer',
          minimum: 0,
          description: 'Optional build step target (for cmd="goto").',
        },
        theme: {
          type: 'string',
          enum: ['light', 'dark'],
          description: 'Optional explicit theme (for cmd="theme").',
        },
      },
      required: ['cmd'],
      additionalProperties: false,
    },
  },
  {
    name: 'stage_status',
    description:
      'Query a running Cue.app instance via local IPC for current URL, slide, step, totalSlides, theme, curtain state, and presenterOpen.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
]

function jsonResult(data, { isError = false, extraContent = [] } = {}) {
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }, ...extraContent],
    ...(isError ? { isError: true } : {}),
  }
}

export async function callTool(name, args = {}) {
  const input = args && typeof args === 'object' ? args : {}

  switch (name) {
    case 'list_decks': {
      const result = discoverDecks(input.rootDir || process.cwd())
      return jsonResult(result)
    }
    case 'get_outline': {
      const result = getOutline(input.deckPath)
      return jsonResult(result)
    }
    case 'get_slide': {
      const result = getSlide(input.deckPath, input.slide)
      return jsonResult(result)
    }
    case 'update_notes': {
      const result = updateNotes(input.deckPath, input.updates, input.target || 'html')
      return jsonResult(result)
    }
    case 'reorder_slides': {
      const result = reorderSlides(input.deckPath, input.order)
      return jsonResult(result)
    }
    case 'check_deck': {
      const result = await checkDeck({
        deckPath: input.deckPath,
        viewport: input.viewport,
        theme: input.theme,
        includeSteps: Boolean(input.includeSteps),
      })
      return jsonResult(result)
    }
    case 'screenshot_slides': {
      const result = await screenshotSlides({
        deckPath: input.deckPath,
        slides: input.slides,
        outputDir: input.outputDir,
        theme: input.theme,
        width: input.width,
        height: input.height,
        deviceScaleFactor: input.deviceScaleFactor,
        includeSteps: Boolean(input.includeSteps),
        returnImages: Boolean(input.returnImages),
      })
      const { imageBlocks, ...summary } = result
      return jsonResult(summary, { extraContent: imageBlocks })
    }
    case 'goto_slide': {
      const result = await gotoStageSlide({
        slide: input.slide,
        step: input.step,
      })
      return jsonResult(result, { isError: !result.ok && result.active === false ? false : !result.ok })
    }
    case 'stage_control': {
      const result = await sendStageControl({
        cmd: input.cmd,
        slide: input.slide,
        step: input.step,
        theme: input.theme,
      })
      return jsonResult(result, { isError: !result.ok && result.active === false ? false : !result.ok })
    }
    case 'stage_status': {
      const result = await getStageStatus()
      return jsonResult(result)
    }
    default:
      throw Object.assign(new Error(`Unknown tool: ${name}`), { rpcCode: -32602 })
  }
}

export async function handleJsonRpcMessage(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') {
    return {
      jsonrpc: '2.0',
      id: msg?.id ?? null,
      error: { code: -32600, message: 'Invalid Request: expected JSON-RPC 2.0 object.' },
    }
  }

  const isNotification = msg.id === undefined
  const { id, method, params } = msg

  if (typeof method !== 'string') {
    if (isNotification) return null
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32600, message: 'Invalid Request: missing method.' },
    }
  }

  // Notifications receive no response per JSON-RPC 2.0 / MCP spec
  if (isNotification || method.startsWith('notifications/')) {
    return null
  }

  try {
    switch (method) {
      case 'initialize': {
        const requested = params?.protocolVersion
        const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.has(requested)
          ? requested
          : '2025-03-26'
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion,
            capabilities: {
              tools: { listChanged: false },
            },
            serverInfo: SERVER_INFO,
          },
        }
      }
      case 'ping': {
        return { jsonrpc: '2.0', id, result: {} }
      }
      case 'tools/list': {
        return {
          jsonrpc: '2.0',
          id,
          result: { tools: TOOL_DEFINITIONS },
        }
      }
      case 'tools/call': {
        const toolName = params?.name
        if (!toolName || typeof toolName !== 'string') {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: 'Invalid params: missing tool name.' },
          }
        }
        if (!TOOL_DEFINITIONS.some((t) => t.name === toolName)) {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: `Unknown tool: ${toolName}` },
          }
        }
        try {
          const result = await callTool(toolName, params?.arguments)
          return { jsonrpc: '2.0', id, result }
        } catch (toolErr) {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: toolErr.message || String(toolErr) }],
              isError: true,
            },
          }
        }
      }
      default: {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Method not found: ${method}` },
        }
      }
    }
  } catch (err) {
    return {
      jsonrpc: '2.0',
      id,
      error: {
        code: Number.isInteger(err?.rpcCode) ? err.rpcCode : -32603,
        message: err?.message || 'Internal error',
      },
    }
  }
}

/**
 * Start the MCP stdio transport supporting BOTH newline-delimited JSON-RPC
 * (MCP 2024-11-05 / 2025-03-26 / 2025-06-18) and Content-Length framing.
 */
export function startStdioServer({ input = process.stdin, output = process.stdout } = {}) {
  let buffer = Buffer.alloc(0)
  let responseFraming = 'newline'
  let chain = Promise.resolve()
  let inputEnded = false

  const writeResponse = (obj) => {
    if (!obj) return
    const json = JSON.stringify(obj)
    if (responseFraming === 'content-length') {
      const byteLen = Buffer.byteLength(json, 'utf8')
      output.write(`Content-Length: ${byteLen}\r\n\r\n${json}`)
    } else {
      output.write(`${json}\n`)
    }
  }

  const enqueueRawMessage = (rawText, framing) => {
    responseFraming = framing
    chain = chain.then(async () => {
      let parsed
      try {
        parsed = JSON.parse(rawText)
      } catch (err) {
        writeResponse({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: `Parse error: ${err.message}` },
        })
        return
      }
      const reply = await handleJsonRpcMessage(parsed)
      if (reply) writeResponse(reply)
    })
  }

  const drainBuffer = () => {
    while (buffer.length > 0) {
      // Skip leading CR/LF whitespace between messages
      let skip = 0
      while (skip < buffer.length && (buffer[skip] === 0x0a || buffer[skip] === 0x0d)) {
        skip++
      }
      if (skip > 0) {
        buffer = buffer.subarray(skip)
        if (buffer.length === 0) break
      }

      // Check for Content-Length header framing
      const headPreview = buffer.subarray(0, Math.min(32, buffer.length)).toString('ascii')
      if (/^content-length\s*:/i.test(headPreview)) {
        let sepIdx = buffer.indexOf('\r\n\r\n')
        let sepLen = 4
        if (sepIdx < 0) {
          sepIdx = buffer.indexOf('\n\n')
          sepLen = 2
        }
        if (sepIdx < 0) return // Wait for complete headers

        const headerText = buffer.subarray(0, sepIdx).toString('ascii')
        const lenMatch = /content-length\s*:\s*(\d+)/i.exec(headerText)
        if (!lenMatch) {
          buffer = buffer.subarray(sepIdx + sepLen)
          continue
        }
        const contentLength = Number.parseInt(lenMatch[1], 10)
        const bodyStart = sepIdx + sepLen
        if (buffer.length < bodyStart + contentLength) return // Wait for complete body

        const body = buffer.subarray(bodyStart, bodyStart + contentLength).toString('utf8')
        buffer = buffer.subarray(bodyStart + contentLength)
        enqueueRawMessage(body, 'content-length')
        continue
      }

      // Newline-delimited JSON-RPC framing
      const nlIdx = buffer.indexOf(0x0a)
      if (nlIdx < 0) {
        if (inputEnded && buffer.length > 0) {
          const remaining = buffer.toString('utf8').trim()
          buffer = Buffer.alloc(0)
          if (remaining) enqueueRawMessage(remaining, 'newline')
        }
        return
      }

      const line = buffer.subarray(0, nlIdx).toString('utf8').trim()
      buffer = buffer.subarray(nlIdx + 1)
      if (line) enqueueRawMessage(line, 'newline')
    }
  }

  input.on('data', (chunk) => {
    const bufChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'utf8')
    buffer = Buffer.concat([buffer, bufChunk])
    drainBuffer()
  })

  const done = new Promise((resolve) => {
    input.on('end', () => {
      inputEnded = true
      drainBuffer()
      chain
        .catch(() => {})
        .finally(async () => {
          await closeAllBrowsers()
          resolve()
        })
    })
  })

  return { done }
}
