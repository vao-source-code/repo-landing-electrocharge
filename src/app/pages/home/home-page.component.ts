import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ChatbotWidgetService } from '../../services/chatbot-widget.service';

@Component({
  selector: 'app-home-page',
  standalone: true,
  imports: [RouterLink],
  template: `
    <main class="home-blank">
      <div class="home-card">
        <span class="pill">Base limpia · ElectroCharge AR</span>
        <h1>Landing en construcción</h1>
        <p>
          Probá el asistente desde el <strong>botón flotante</strong> de abajo a la derecha, o
          ingresá a la página dedicada de contacto.
        </p>
        <div class="home-actions">
          <button type="button" class="btn-open" (click)="widget.open()">
            💬 Abrir asistente flotante
          </button>
          <a routerLink="/contacto" class="btn-link">Ir a /contacto →</a>
        </div>
      </div>
    </main>
  `,
  styles: `
    .home-blank {
      min-height: calc(100dvh - 58px);
      display: grid;
      place-items: center;
      padding: 24px 16px 96px;
    }

    .home-card {
      max-width: 480px;
      width: 100%;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 24px 20px;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }

    .pill {
      font-size: 0.78rem;
      font-weight: 700;
      color: var(--primary);
      background: rgba(0, 245, 160, 0.1);
      border: 1px solid rgba(0, 245, 160, 0.32);
      padding: 4px 10px;
      border-radius: 999px;
    }

    h1 {
      margin: 4px 0 0;
      font-size: 1.4rem;
    }

    p {
      margin: 0;
      color: var(--text-muted);
      font-size: 0.94rem;
      line-height: 1.5;
    }

    .home-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 10px;
      margin-top: 8px;
      width: 100%;
    }

    .btn-open,
    .btn-link {
      border-radius: 12px;
      padding: 11px 16px;
      font: inherit;
      font-size: 0.92rem;
      font-weight: 600;
      cursor: pointer;
      text-decoration: none;
    }

    .btn-open {
      border: 0;
      background: linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%);
      color: var(--primary-ink);
    }

    .btn-link {
      border: 1px solid var(--border);
      background: var(--surface-2);
      color: var(--text);
    }
  `,
})
export class HomePageComponent {
  constructor(public readonly widget: ChatbotWidgetService) {}
}
