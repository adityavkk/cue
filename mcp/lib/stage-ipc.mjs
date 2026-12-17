import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const ALLOWED_STAGE_COMMANDS = new Set([
  'goto',
  'next',
  'prev',
  'reload',
  'theme',
  'laser',
  'pen',
  'highlighter',
  'spotlight',
  'curtain',
  'clearInk',
  'overview',
  'notes',
])

export function getStageInfoPath() {
  if (process.env.CUE_STAGE_INFO_PATH) {
    return path.resolve(process.env.CUE_STAGE_INFO_PATH)
  }
  return path.join(os.homedir(), 'Library', 'Caches', 'Cue', 'stage.json')
}

function displayStageInfoPath() {
  if (process.env.CUE_STAGE_INFO_PATH) return process.env.CUE_STAGE_INFO_PATH
  return '~/Library/Caches/Cue/stage.json'
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    // EPERM means the process exists under another user/permission boundary
    return err?.code === 'EPERM'
  }
}

export function readStageSession() {
  const filePath = getStageInfoPath()
  const labelPath = displayStageInfoPath()

  if (!fs.existsSync(filePath)) {
    return {
      active: false,
      reason: 'missing',
      stageInfoPath: filePath,
      message: `No active Cue stage session found in ${labelPath}`,
    }
  }

  let info
  try {
    info = JSON.parse(fs.readFileSync(filePath, 'utf8'))
  } catch (err) {
    return {
      active: false,
      reason: 'invalid-json',
      stageInfoPath: filePath,
      message: `Invalid Cue stage session metadata in ${labelPath}: ${err.message}`,
    }
  }

  const pid = Number(info?.pid)
  const port = Number(info?.port)
  const token = typeof info?.token === 'string' ? info.token : ''

  if (!Number.isInteger(pid) || !Number.isInteger(port) || port < 1 || port > 65535 || !token) {
    return {
      active: false,
      reason: 'incomplete',
      stageInfoPath: filePath,
      message: `Incomplete Cue stage session metadata in ${labelPath} (expected pid, port, token).`,
    }
  }

  if (!isPidAlive(pid)) {
    return {
      active: false,
      reason: 'stale-pid',
      stageInfoPath: filePath,
      pid,
      message: `No active Cue stage session found in ${labelPath} (stale PID ${pid} is no longer running).`,
    }
  }

  return {
    active: true,
    stageInfoPath: filePath,
    pid,
    port,
    token,
    url: info.url || null,
    presenter: Boolean(info.presenter),
  }
}

async function requestStage(session, method, endpoint, body = null) {
  const url = `http://127.0.0.1:${session.port}${endpoint}`
  const headers = {
    Authorization: `Bearer ${session.token}`,
  }
  const init = {
    method,
    headers,
    signal: AbortSignal.timeout(4000),
  }
  if (body !== null) {
    headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(body)
  }

  let res
  try {
    res = await fetch(url, init)
  } catch (err) {
    return {
      ok: false,
      active: false,
      message: `No active Cue stage session reachable at 127.0.0.1:${session.port} (${err.message}).`,
    }
  }

  const text = await res.text()
  let data = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = { raw: text }
    }
  }

  if (!res.ok) {
    return {
      ok: false,
      active: true,
      status: res.status,
      message: `Cue stage rejected ${method} ${endpoint} with HTTP ${res.status}${data?.error ? `: ${data.error}` : ''}`,
      data,
    }
  }

  return {
    ok: true,
    active: true,
    status: res.status,
    data,
  }
}

export async function getStageStatus() {
  const session = readStageSession()
  if (!session.active) {
    return {
      active: false,
      message: session.message,
      reason: session.reason,
      stageInfoPath: session.stageInfoPath,
    }
  }

  const res = await requestStage(session, 'GET', '/status')
  if (!res.ok) {
    return {
      active: res.active,
      error: res.message,
      status: res.status,
      pid: session.pid,
      port: session.port,
    }
  }

  return {
    active: true,
    pid: session.pid,
    port: session.port,
    stageUrl: session.url,
    ...(res.data && typeof res.data === 'object' ? res.data : { raw: res.data }),
  }
}

export async function sendStageControl({ cmd, slide, step, theme } = {}) {
  if (!cmd || typeof cmd !== 'string' || !ALLOWED_STAGE_COMMANDS.has(cmd)) {
    throw new Error(
      `Invalid stage command "${cmd}". Allowed commands: ${Array.from(ALLOWED_STAGE_COMMANDS).join(', ')}`,
    )
  }

  const session = readStageSession()
  if (!session.active) {
    return {
      ok: false,
      active: false,
      message: session.message,
      reason: session.reason,
      stageInfoPath: session.stageInfoPath,
    }
  }

  const payload = { cmd }
  if (slide !== undefined) payload.slide = slide
  if (step !== undefined) payload.step = step
  if (theme !== undefined) payload.theme = theme

  const res = await requestStage(session, 'POST', '/command', payload)
  if (!res.ok) {
    return {
      ok: false,
      active: res.active,
      status: res.status,
      message: res.message,
      data: res.data || null,
    }
  }

  return {
    ok: true,
    active: true,
    cmd,
    pid: session.pid,
    port: session.port,
    response: res.data,
  }
}

export async function gotoStageSlide({ slide, step } = {}) {
  if (slide === undefined || slide === null || slide === '') {
    throw new Error('slide is required (1-based slide number or data-id).')
  }
  return sendStageControl({ cmd: 'goto', slide, ...(step !== undefined ? { step } : {}) })
}
