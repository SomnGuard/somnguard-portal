import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { LanguageProvider, useLang } from './LanguageContext'

function LanguageProbe() {
  const { lang, setLang, t } = useLang()
  return (
    <div>
      <span data-testid="lang">{lang}</span>
      <span>{t('menu.home')}</span>
      <span>{t('prefs.language')}</span>
      <span>{t('menu.home' as never)}</span>
      <button onClick={() => setLang('en')}>English</button>
      <button onClick={() => setLang('es')}>Español</button>
    </div>
  )
}

describe('LanguageProvider', () => {
  beforeEach(() => localStorage.clear())

  it('loads the saved language and persists changes for translated labels', () => {
    localStorage.setItem('sg-lang', 'es')
    render(<LanguageProvider><LanguageProbe /></LanguageProvider>)
    expect(screen.getByTestId('lang').textContent).toBe('es')
    expect(screen.getAllByText('Inicio')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    expect(screen.getByTestId('lang').textContent).toBe('en')
    expect(screen.getAllByText('Home')).toHaveLength(2)
    expect(localStorage.getItem('sg-lang')).toBe('en')
    fireEvent.click(screen.getByRole('button', { name: 'Español' }))
    expect(localStorage.getItem('sg-lang')).toBe('es')
  })

  it('uses browser language when storage contains an unsupported value', () => {
    localStorage.setItem('sg-lang', 'fr')
    Object.defineProperty(navigator, 'language', { configurable: true, value: 'en-US' })
    render(<LanguageProvider><LanguageProbe /></LanguageProvider>)
    expect(screen.getByTestId('lang').textContent).toBe('en')
  })
})
