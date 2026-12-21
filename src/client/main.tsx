import '@fontsource/pixelify-sans/400.css'
import '@fontsource/pixelify-sans/600.css'
import './ui/style.css'
import { createRoot } from 'react-dom/client'
import { net } from './net'
import { setUi, toast } from './store'
import { App } from './ui/App'

net.onStatus = (connected) => setUi({ connected })
net.on((m) => {
  switch (m.t) {
    case 'hello':
      setUi((s) => ({ chars: m.chars, ai: m.ai, online: m.online, screen: s.screen === 'game' ? 'game' : 'title' }))
      break
    case 'joined':
      setUi({ me: m.me, company: m.company, board: m.board, news: m.news, chatter: m.chatter ?? [], screen: 'game', error: null })
      break
    case 'me':
      setUi({ me: m.me })
      if (m.me.dead) setUi({ panel: { kind: 'gameover', reason: m.me.deathReason ?? 'Out of money.' } })
      break
    case 'co':
      setUi({ company: m.company })
      break
    case 'board':
      setUi({ board: m.rows })
      break
    case 'news':
      setUi((s) => ({ news: [...s.news.slice(-40), m.item] }))
      if (m.item.kind === 'ipo' || m.item.kind === 'raise') toast(`📰 ${m.item.text}`, 'info')
      break
    case 'chatter':
      setUi({ chatter: m.lines })
      break
    case 'chat':
      setUi((s) => ({ chat: [...s.chat.slice(-60), { from: m.from, name: m.name, ch: m.ch, text: m.text, at: m.at }] }))
      break
    case 'toast':
      toast(m.text, m.kind)
      break
    case 'time':
      setUi({ online: m.online })
      break
    case 'err':
      setUi({ error: m.msg })
      toast(m.msg, 'bad')
      break
  }
})
net.connect()
createRoot(document.getElementById('app')!).render(<App />)
