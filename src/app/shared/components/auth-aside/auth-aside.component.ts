import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

// Volet gauche des pages de connexion et d'inscription (maquette V3) : photo d'équipe sous un voile bleu nuit,
// logo et promesse « Un seul compte ». Ordinateur seulement ; sur mobile, le formulaire prend toute la largeur.
@Component({
  selector: 'app-auth-aside',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'relative hidden overflow-hidden bg-primary text-white lg:block' },
  template: `
    <img src="/assets/images/v3/team.webp" alt="" class="absolute inset-0 h-full w-full object-cover opacity-35" aria-hidden="true">
    <div class="absolute inset-0 bg-gradient-to-b from-primary/40 via-primary/70 to-primary/90" aria-hidden="true"></div>
    <div class="sticky top-0 flex h-screen flex-col justify-between p-14">
      <a routerLink="/" class="flex items-center gap-2.5" aria-label="Foundeel, accueil">
        <span class="brand-logo-mark h-9 w-9"><img src="/assets/images/foundeel-logo-256.png" alt="" class="h-full w-full object-contain"></span>
        <span class="font-display text-2xl font-extrabold">Found<span class="text-[#0BD2B1]">eel</span></span>
      </a>
      <div>
        <p class="text-xs font-bold uppercase tracking-[0.13em] text-[#9DB6FF]">La suite commence par une rencontre</p>
        <p class="mt-6 max-w-[26rem] text-[length:calc(3.6rem*var(--text-scale,1)*var(--title-scale,1))] font-extrabold leading-[1.05] tracking-[-0.045em]">Un seul compte. Plusieurs façons d'entreprendre</p>
        <p class="mt-5 max-w-[26rem] text-lg leading-relaxed text-white/75">Une entreprise à reprendre, un projet à construire ou des compétences à partager</p>
      </div>
      <p class="text-sm text-white/60">Inscription gratuite, sans engagement</p>
    </div>
  `,
})
export class AuthAsideComponent {}
