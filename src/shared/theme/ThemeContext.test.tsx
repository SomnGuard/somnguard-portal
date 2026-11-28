import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { ThemeProvider, useTheme } from './ThemeContext'

function ThemeProbe() {
  const { theme, setTheme } = useTheme()
  return <div><span>{theme}</span><button onClick={() => setTheme('light')}>Light</button><button onClick={() => setTheme('dark')}>Dark</button></div>
}

describe('ThemeProvider', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.removeAttribute('data-theme')
  })

  it('restores and persists the selected theme and updates the favicon', () => {
    localStorage.setItem('sg-theme', 'light')
    render(<ThemeProvider><ThemeProbe /></ThemeProvider>)
    expect(screen.getByText('light')).toBeTruthy()
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(document.querySelector("link[rel='icon']")).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }))
    expect(localStorage.getItem('sg-theme')).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('defaults to dark when the saved value is invalid', () => {
    localStorage.setItem('sg-theme', 'blue')
    render(<ThemeProvider><ThemeProbe /></ThemeProvider>)
    expect(screen.getByText('dark')).toBeTruthy()
  })
})
