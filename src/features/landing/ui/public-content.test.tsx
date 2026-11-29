import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { Hero } from './Hero';
import { Header } from '../../../shared/ui/Header';
import { Footer } from '../../../shared/ui/Footer';
import { TermsPage } from '../../legal/ui/TermsPage';
import { PrivacyPage } from '../../legal/ui/PrivacyPage';
import { LegalNote } from '../../legal/ui/LegalNote';

const mocks = vi.hoisted(() => ({
  lang: 'es' as 'es' | 'en',
  theme: 'dark' as 'dark' | 'light',
  setTheme: vi.fn(),
}));

vi.mock('../../../shared/i18n/LanguageContext', () => ({
  useLang: () => ({ lang: mocks.lang, t: (key: string) => key }),
}));
vi.mock('../../../shared/theme/ThemeContext', () => ({
  useTheme: () => ({ theme: mocks.theme, setTheme: mocks.setTheme }),
}));
vi.mock('../../../shared/ui/SomnguardLogo', () => ({
  SomnguardLogoStatic: () => <span data-testid="static-logo" />,
  SomnguardLogoSync: () => <span data-testid="animated-logo" />,
}));

describe('public content components', () => {
  it('shows the landing message and Android download target', () => {
    render(<Hero />);
    expect(screen.getByRole('heading', { name: /Tu seguridad al volante\s*empieza aquí/i })).toBeTruthy();
    expect(screen.getByTestId('animated-logo')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Descargar SomnGuard para Android desde Expo' }).getAttribute('href'))
      .toBe('https://download.somnguard.tech/SomnGuard.apk');
  });

  it('opens the selected auth flow from the public header', () => {
    const onOpen = vi.fn();
    const onLogout = vi.fn();
    const { rerender } = render(<Header isAuthenticated={false} onOpen={onOpen} onLogout={onLogout} />);
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    fireEvent.click(screen.getByRole('button', { name: 'Registrarse' }));
    expect(onOpen.mock.calls).toEqual([['login'], ['register']]);

    rerender(<Header isAuthenticated onOpen={onOpen} onLogout={onLogout} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(onLogout).toHaveBeenCalledOnce();
  });

  it('links to legal pages and toggles the selected theme from the footer', () => {
    mocks.theme = 'dark';
    mocks.setTheme.mockClear();
    render(<MemoryRouter><Footer /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'foot.privacy' }).getAttribute('href')).toBe('/privacidad');
    expect(screen.getByRole('link', { name: 'foot.terms' }).getAttribute('href')).toBe('/terminos');
    fireEvent.click(screen.getByRole('button', { name: 'foot.light' }));
    expect(mocks.setTheme).toHaveBeenCalledWith('light');
  });

  it('renders the draft legal notice and terms sections', () => {
    render(<TermsPage />);
    expect(screen.getByRole('heading', { name: /Términos y Condiciones de uso/i })).toBeTruthy();
    expect(screen.getByText(/pendiente de revisión legal/i)).toBeTruthy();
    expect(screen.getByRole('heading', { name: '4. Monitoreo, video y detección' })).toBeTruthy();
  });

  it('renders privacy rights and only shows the English note in English', () => {
    const { rerender } = render(<><PrivacyPage /><LegalNote /></>);
    expect(screen.getByRole('heading', { name: /Política de Privacidad y Tratamiento de Datos/i })).toBeTruthy();
    expect(screen.getByRole('heading', { name: '5. Sus derechos' })).toBeTruthy();
    expect(screen.queryByText(/Official version in Spanish/i)).toBeNull();

    mocks.lang = 'en';
    rerender(<LegalNote />);
    expect(screen.getByText(/Official version in Spanish/i)).toBeTruthy();
    mocks.lang = 'es';
  });
});
