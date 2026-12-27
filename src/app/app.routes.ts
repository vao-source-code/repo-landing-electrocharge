import { Routes } from '@angular/router';
import { ContactoPageComponent } from './pages/contacto/contacto-page.component';
import { HomePageComponent } from './pages/home/home-page.component';

export const routes: Routes = [
  {
    path: '',
    component: HomePageComponent,
    title: 'ElectroCharge AR — Instalación de Cargadores Eléctricos',
  },
  {
    path: 'contacto',
    component: ContactoPageComponent,
    title: 'Contacto — Asistente de Instalación | ElectroCharge AR',
  },
  {
    path: '**',
    redirectTo: '',
  },
];
