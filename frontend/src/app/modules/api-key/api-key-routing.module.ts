import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { BoardComponent } from '@modules/api-key/components/board/board.component';

const routes: Routes = [
  {
    path: '',
    children: [
      // Public waiting room screen | API key validated by the backend:
      { path: 'board/:api_key/:_id', component: BoardComponent },
      { path: '**', redirectTo: '/404' },
    ]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class ApiKeyRoutingModule { }