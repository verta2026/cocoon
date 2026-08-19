// 引擎切换：tmux 全套 / SDK 全套 / 纯聊天 SDK。纯聊天档由后端硬性
// 移除额外 system prompt、内建工具与 MCP，保留 CLAUDE.md 和记忆召回 hooks。
// 挂载（=侧栏打开）时 GET /driver 拉当前状态；点另一态先 confirm 再 POST，
// pending 期间禁点+转圈。切回 tmux 要等 TUI 启动（最长约 120s），fetch 超时给 150s。
// 409 把后端 detail 原文放 toast；网络错误统一“切换失败，稍后再试”。
// 公共 cocoon 默认不带 driver provider：GET 失败时整行不渲染。
// 参考状态：组件契约测试和生产构建已通过，但 stock Cocoon 不含 SDK driver，
// 尚未做开源仓库环境下的端到端模式交接；集成方需自行实现并验证 /driver。
import { useEffect, useRef, useState } from 'react'
import { API, HEADERS } from '../lib/api.js'

const LABEL = { tmux: 'tmux', sdk: 'SDK', chat: '纯聊' }

export default function DriverSwitch() {
  const [st, setSt] = useState(null) // {mode, busy}
  const [available, setAvailable] = useState(false)
  const [pending, setPending] = useState(false)
  const [toast, setToast] = useState('')
  const timer = useRef(null)

  function say(t) {
    setToast(t)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(''), 2600)
  }
  useEffect(() => () => clearTimeout(timer.current), [])

  function refresh() {
    return fetch(API + '/driver', { headers: HEADERS })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d && typeof d.mode === 'string') {
          setSt(d)
          setAvailable(true)
        }
      })
      .catch(() => {})
  }
  useEffect(() => { refresh() }, [])

  function switchTo(target) {
    if (pending || (st && target === st.mode)) return
    if (!window.confirm('切换引擎：当前回复完成后交接对话。确定切换到 ' + LABEL[target] + '？')) return
    setPending(true)
    const ctl = new AbortController()
    const to = setTimeout(() => ctl.abort(), 150000)
    fetch(API + '/driver', { method: 'POST', headers: HEADERS, body: JSON.stringify({ mode: target }), signal: ctl.signal })
      .then(async r => {
        const d = await r.json().catch(() => ({}))
        if (r.ok && d.ok) {
          say('已切换到 ' + (d.mode || target))
          refresh()
        } else say(d.detail || '切换失败，稍后再试')
      })
      .catch(() => say('切换失败，稍后再试'))
      .then(() => { clearTimeout(to); setPending(false) })
  }

  if (!available) return null

  return (
    <div className="sb-item drv-row">
      <span className="sb-icon">⛭</span>引擎
      {st && st.busy && <span className="drv-busy" title="claude 正忙" />}
      <span className="drv-seg">
        {['tmux', 'sdk', 'chat'].map(m => (
          <button key={m} type="button" disabled={pending}
            aria-pressed={!!(st && st.mode === m)}
            title={m === 'chat' ? '纯聊天 SDK：无额外 system prompt/tools/MCP，保留记忆' : ''}
            className={'drv-opt' + (st && st.mode === m ? ' on' : '')}
            onClick={() => switchTo(m)}>{LABEL[m]}</button>
        ))}
        {pending && <span className="drv-spin" />}
      </span>
      {toast && <div className="drv-toast">{toast}</div>}
    </div>
  )
}
