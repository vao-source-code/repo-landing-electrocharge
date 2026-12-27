import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { FloatingChatbotComponent } from './components/floating-chatbot/floating-chatbot.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FloatingChatbotComponent],
  template: `
    <nav class="top-nav" aria-label="Navegación principal">
      <div class="top-nav-inner">
        <a routerLink="/" class="brand">ElectroCharge</a>
        <div class="nav-links">
          <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">
            Inicio
          </a>
          <a routerLink="/contacto" routerLinkActive="active">Contacto</a>
        </div>
      </div>
    </nav>

    <router-outlet />
    <app-floating-chatbot />
  `,
  styles: `
    .top-nav {
      position: sticky;
      top: 0;
      z-index: 40;
      height: 58px;
      background: rgba(11, 17, 32, 0.9);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--border);
    }

    .top-nav-inner {
      max-width: 960px;
      height: 100%;
      margin: 0 auto;
      padding: 0 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .brand {
      color: var(--text);
      font-weight: 700;
      font-size: 1rem;
      text-decoration: none;
    }

    .nav-links {
      display: flex;
      gap: 8px;
    }

    .nav-links a {
      color: var(--text-muted);
      text-decoration: none;
      font-size: 0.9rem;
      font-weight: 600;
      padding: 6px 12px;
      border-radius: 8px;
      transition: color 0.15s ease, background 0.15s ease;
    }

    .nav-links a:hover,
    .nav-links a.active {
      color: var(--text);
      background: var(--surface-2);
    }
  `,
})
export class AppComponent {}
