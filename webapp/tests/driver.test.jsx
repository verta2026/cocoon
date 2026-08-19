import { render, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import DriverSwitch from '../src/chat/DriverSwitch.jsx'

afterEach(() => vi.unstubAllGlobals())

describe('DriverSwitch', () => {
  it('渲染当前模式高亮；409 时 toast 显示后端 detail 原文', async () => {
    vi.stubGlobal('confirm', vi.fn(() => true))
    vi.stubGlobal('fetch', vi.fn((url, opts) => {
      if (opts && opts.method === 'POST') {
        return Promise.resolve({ ok: false, status: 409, json: async () => ({ detail: 'claude正忙，等这轮说完再切' }) })
      }
      return Promise.resolve({ ok: true, json: async () => ({ mode: 'tmux', busy: true, session_id: null, last_result: null }) })
    }))
    const { container, findByText, getByText } = render(<DriverSwitch />)
    // GET /driver 落地：tmux 高亮、SDK/纯聊不亮、busy 小灰点在场
    await waitFor(() => expect(getByText('tmux').className).toContain('on'))
    expect(getByText('SDK').className).not.toContain('on')
    expect(getByText('纯聊').className).not.toContain('on')
    expect(getByText('纯聊').title).toContain('保留记忆')
    expect(container.querySelector('.drv-busy')).toBeTruthy()
    // 点 SDK → confirm → POST 409 → toast 显示 detail 原文
    fireEvent.click(getByText('SDK'))
    expect(window.confirm).toHaveBeenCalledWith('切换引擎：当前回复完成后交接对话。确定切换到 SDK？')
    await findByText('claude正忙，等这轮说完再切')
    // pending 结束后控件恢复可点，模式未变
    await waitFor(() => expect(getByText('SDK').disabled).toBe(false))
    expect(getByText('tmux').className).toContain('on')
  })

  it('可以从 SDK 直接切到纯聊档', async () => {
    let mode = 'sdk'
    vi.stubGlobal('confirm', vi.fn(() => true))
    vi.stubGlobal('fetch', vi.fn((url, opts) => {
      if (opts && opts.method === 'POST') {
        const body = JSON.parse(opts.body)
        mode = body.mode
        return Promise.resolve({
          ok: true,
          json: async () => ({ ok: true, mode, session_id: 'sid-chat' }),
        })
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ mode, busy: false, session_id: 'sid-chat' }),
      })
    }))

    const { getByText } = render(<DriverSwitch />)
    await waitFor(() => expect(getByText('SDK').className).toContain('on'))
    fireEvent.click(getByText('纯聊'))
    expect(window.confirm).toHaveBeenCalledWith(
      '切换引擎：当前回复完成后交接对话。确定切换到 纯聊？')
    await waitFor(() => expect(getByText('纯聊').className).toContain('on'))

    const post = fetch.mock.calls.find(([, opts]) => opts && opts.method === 'POST')
    expect(JSON.parse(post[1].body)).toEqual({ mode: 'chat' })
  })

  it('部署没有 driver provider 时不显示无效控件', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status: 404 })))
    const { queryByText } = render(<DriverSwitch />)
    await waitFor(() => expect(fetch).toHaveBeenCalledWith('/bridge/driver', expect.anything()))
    expect(queryByText('引擎')).toBeNull()
  })
})
