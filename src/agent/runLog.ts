import type { RunRecord } from './types'

const STORAGE_KEY = 'bianlun-agent-run-log'
const MAX_RECORDS = 20

let memory: RunRecord[] = load()

function load(): RunRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as RunRecord[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function persist(records: RunRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records))
  } catch {
    // 容量或隐私模式写入失败时仅保留内存副本，不阻断主流程
  }
}

export function getRunLog(): RunRecord[] {
  return memory
}

export function addRunRecord(record: RunRecord): void {
  memory = [record, ...memory].slice(0, MAX_RECORDS)
  persist(memory)
}

export function latestRunRecords(count = 5): RunRecord[] {
  return memory.slice(0, count)
}

export function exportRunLog(): string {
  return JSON.stringify(memory, null, 2)
}

export function clearRunLog(): void {
  memory = []
  persist(memory)
}
