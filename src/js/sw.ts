/**
 * Registro e gerenciamento do Service Worker (PWA).
 * Evita abortar downloads em andamento no primeiro acesso (sem reload forçado
 * quando não havia controller prévio) e coordena atualizações explícitas via
 * mensagem SKIP_WAITING.
 */

import { els } from './ui.ts';

let registroAtual: ServiceWorkerRegistration | null = null;
let recargaSolicitadaPeloUsuario = false;
let ouvintesRegistrados = false;

/**
 * Registra o Service Worker no escopo relativo da aplicação (compatível com
 * raiz `/` e subdiretórios do GitHub Pages como `/ClassificadorImagensIA/`).
 */
export function registrarSW(): void {
  if (!('serviceWorker' in navigator)) {
    return;
  }

  const tinhaControllerInicial = Boolean(navigator.serviceWorker.controller);

  navigator.serviceWorker
    .register('./service-worker.js', { scope: './' })
    .then((registro) => {
      registroAtual = registro;

      if (registro.waiting && tinhaControllerInicial) {
        exibirBannerAtualizacao();
      }

      registro.addEventListener('updatefound', () => {
        const novoSW = registro.installing;
        if (!novoSW) {
          return;
        }
        novoSW.addEventListener('statechange', () => {
          if (
            novoSW.state === 'installed' &&
            tinhaControllerInicial &&
            Boolean(navigator.serviceWorker.controller)
          ) {
            exibirBannerAtualizacao();
          }
        });
      });
    })
    .catch((err) => {
      console.warn('[SW] Falha ao registrar Service Worker:', err);
    });
}

/**
 * Exibe o banner de nova versão disponível.
 */
function exibirBannerAtualizacao(): void {
  const swBanner = els.swBanner;
  const btnSwUpdate = els.btnSwUpdate as HTMLButtonElement | null;
  if (!swBanner || !btnSwUpdate) {
    return;
  }
  swBanner.classList.remove('hidden');
  btnSwUpdate.onclick = aplicarAtualizacaoSW;
}

/**
 * Solicita ativação imediata do Service Worker em `waiting` e aguarda o evento
 * `controllerchange` para recarregar a página com segurança.
 */
export function aplicarAtualizacaoSW(): void {
  if (!navigator.serviceWorker) {
    return;
  }

  recargaSolicitadaPeloUsuario = true;
  els.swBanner?.classList.add('hidden');

  if (registroAtual?.waiting) {
    registroAtual.waiting.postMessage({ type: 'SKIP_WAITING' });
    return;
  }

  navigator.serviceWorker.ready
    .then((reg) => {
      registroAtual = reg;
      if (reg.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      } else {
        window.location.reload();
      }
    })
    .catch(() => {
      window.location.reload();
    });
}

/**
 * Escuta mensagens do SW e eventos de `controllerchange`, recarregando apenas
 * quando uma atualização explícita foi confirmada pelo usuário.
 */
export function ouvirAtualizacaoSW(): void {
  if (!navigator.serviceWorker || ouvintesRegistrados) {
    return;
  }
  ouvintesRegistrados = true;

  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.type === 'SW_UPDATED' && navigator.serviceWorker.controller) {
      exibirBannerAtualizacao();
    }
  });

  let recarregando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!recargaSolicitadaPeloUsuario || recarregando) {
      return;
    }
    recarregando = true;
    window.location.reload();
  });
}
