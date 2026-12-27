import { Component } from '@angular/core';
import { ChatbotComponent } from '../../components/chatbot/chatbot.component';

@Component({
  selector: 'app-contacto-page',
  standalone: true,
  imports: [ChatbotComponent],
  template: `<app-chatbot mode="page" />`,
})
export class ContactoPageComponent {}
