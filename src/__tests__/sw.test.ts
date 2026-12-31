import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

type SwListener = (event: unknown) => void;

function criarMockServiceWorker(initialController: object | null = null) {
  const listeners: Record<string, SwListener[]> = {};
  const waitingPostMessage = vi.fn();
  const registro = {
    scope: 'https://evertonldesouza.github.io/ClassificadorImagensIA/',
    waiting: null as null | { postMessage: typeof waitingPostMessage },
    installing: null as null | {
      state: string;
      addEventListener: (type: string, cb: () => void) => void;
    },
    addEventListener: vi.fn(),
  };

  const swContainer = {
    controller: initialController,
    register: vi.fn().mockResolvedValue(registro),
    ready: Promise.resolve(registro),
    addEventListener: vi.fn((type: string, cb: SwListener) => {
      listeners[type] = listeners[type] || [];
      listeners[type].push(cb);
    }),
    emit(type: string, event: unknown = {}) {
      (listeners[type] || []).forEach((cb) => cb(event));
    },
  };

  Object.defineProperty(navigator, 'serviceWorker', {
    value: swContainer,
    configurable: true,
  });

  return { swContainer, registro, waitingPostMessage };
}

beforeEach(() => {
  vi.resetModules();
  document.body.innerHTML = `
    <div id="sw-update-banner" class="sw-update-banner hidden">
      <span>Nova versão disponível!</span>
      <button id="btn-sw-update">Atualizar</button>
    </div>
  `;
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('Service Worker — ciclo de vida sem abortar primeiro carregamento', () => {
  it('não recarrega a página nem exibe banner falso no primeiro claim quando não havia controller prévio', async () => {
    const { swContainer } = criarMockServiceWorker(null);
    const reloadSpy = vi.fn();
    Object.defineProperty(window, 'location', {
      value: { ...window.location, reload: reloadSpy },
      configurable: true,
    });

    const { registrarSW, ouvirAtualizacaoSW } = await import('../js/sw.ts');
    registrarSW();
    ouvirAtualizacaoSW();

    // Simula o primeiro claim de um SW recém-instalado durante o download do MobileNet
    swContainer.controller = { postMessage: vi.fn() };
    swContainer.emit('controllerchange');

    expect(reloadSpy).not.toHaveBeenCalled();
    expect(document.getElementById('sw-update-banner')?.classList.contains('hidden')).toBe(true);
  });

  it('envia SKIP_WAITING para o worker em waiting e recarrega somente após controllerchange', async () => {
    const existingController = { postMessage: vi.fn() };
    const { swContainer, registro, waitingPostMessage } =
      criarMockServiceWorker(existingController);
    registro.waiting = { postMessage: waitingPostMessage };

    const reloadSpy = vi.fn();
    Object.defineProperty(window, 'location', {
      value: { ...window.location, reload: reloadSpy },
      configurable: true,
    });

    const { ouvirAtualizacaoSW, aplicarAtualizacaoSW } = await import('../js/sw.ts');
    ouvirAtualizacaoSW();
    aplicarAtualizacaoSW();

    await Promise.resolve();
    expect(waitingPostMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    // Não deve recarregar sincronamente antes da troca efetiva do controller
    expect(reloadSpy).not.toHaveBeenCalled();

    swContainer.emit('controllerchange');
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });
});

describe('service-worker.js — compatibilidade com subpath /ClassificadorImagensIA/ e Vite', () => {
  it('não referencia caminhos legados /Assets/css ou /Assets/js nem CDNs obsoletas e trata SKIP_WAITING', () => {
    const swSource = readFileSync(resolve(process.cwd(), 'service-worker.js'), 'utf-8');

    expect(swSource).not.toContain('/Assets/css/style.css');
    expect(swSource).not.toContain('/Assets/js/script.js');
    expect(swSource).not.toContain('cdn.jsdelivr.net/npm/@tensorflow');
    expect(swSource).toContain('SKIP_WAITING');
    expect(swSource).toContain('self.registration.scope');
  });
});
