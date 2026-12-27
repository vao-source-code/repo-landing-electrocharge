import { CommonModule } from '@angular/common';
import { Component, effect, HostListener, OnDestroy, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { ChatbotWidgetService } from '../../services/chatbot-widget.service';
import { ChatbotComponent } from '../chatbot/chatbot.component';

@Component({
  selector: 'app-floating-chatbot',
  standalone: true,
  imports: [CommonModule, ChatbotComponent],
  templateUrl: './floating-chatbot.component.html',
  styleUrl: './floating-chatbot.component.css',
})
export class FloatingChatbotComponent implements OnDestroy {
  readonly isHiddenRoute = signal(false);
  readonly hasMounted = signal(false);
  private readonly sub: Subscription;

  constructor(
    public readonly widget: ChatbotWidgetService,
    private readonly router: Router
  ) {
    this.syncRoute(this.router.url);

    this.sub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => this.syncRoute(e.urlAfterRedirects));

    effect(
      () => {
        if (this.widget.isOpen()) {
          this.hasMounted.set(true);
        }
      },
      { allowSignalWrites: true }
    );
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.widget.isOpen()) {
      this.widget.close();
    }
  }

  private syncRoute(url: string): void {
    const clean = url.split('?')[0].split('#')[0];
    const onContacto = clean === '/contacto' || clean.startsWith('/contacto/');
    this.isHiddenRoute.set(onContacto);
    if (onContacto && this.widget.isOpen()) {
      this.widget.close();
    }
  }
}
