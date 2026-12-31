import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mobilenetLoadMock = vi.fn();
const cocoLoadMock = vi.fn();
const setBackendMock = vi.fn();
const readyMock = vi.fn();
const getBackendMock = vi.fn();

vi.mock('@tensorflow-models/mobilenet', () => ({
  load: (...args: unknown[]) => mobilenetLoadMock(...args),
}));

vi.mock('@tensorflow-models/coco-ssd', () => ({
  load: (...args: unknown[]) => cocoLoadMock(...args),
}));

vi.mock('@tensorflow/tfjs', () => ({
  ready: () => readyMock(),
  getBackend: () => getBackendMock(),
  setBackend: (b: string) => setBackendMock(b),
}));

function montarDomBase(): void {
  document.body.innerHTML = `
    <div id="modelo-progresso" class="hidden">
      <div id="modelo-progresso-bar" style="width:0%"></div>
      <small id="modelo-progresso-text"></small>
    </div>
    <div id="status-modelo" class="status-loading">
      <span id="status-modelo-text">Carregando...</span>
    </div>
    <button id="btn-webcam" disabled></button>
    <button id="btn-upload" disabled></button>
  `;
}

beforeEach(() => {
  vi.resetModules();
  mobilenetLoadMock.mockReset();
  cocoLoadMock.mockReset();
  setBackendMock.mockReset().mockResolvedValue(true);
  readyMock.mockReset().mockResolvedValue(undefined);
  getBackendMock.mockReset().mockReturnValue('webgl');
  montarDomBase();
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('estado inicial e habilitarControles', () => {
  it('retorna mobilenet como padrão e modelo null antes do carregamento', async () => {
    const { getModelo, getModeloName, habilitarControles } = await import('../js/models.ts');
    expect(getModeloName()).toBe('mobilenet');
    expect(getModelo()).toBeNull();
    expect(() => habilitarControles(true)).not.toThrow();
    expect((document.getElementById('btn-webcam') as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('carregarModelo — URL direta GCS, fallback e deduplicação', () => {
  it('carrega MobileNet a partir do bucket estático GCS sem depender do redirect do tfhub.dev', async () => {
    const fakeModel = { classify: vi.fn() };
    mobilenetLoadMock.mockResolvedValueOnce(fakeModel);

    const { carregarModelo, getModelo } = await import('../js/models.ts');
    const loaded = await carregarModelo('mobilenet');

    expect(loaded).toBe(fakeModel);
    expect(getModelo()).toBe(fakeModel);
    expect(mobilenetLoadMock).toHaveBeenCalledTimes(1);
    expect(mobilenetLoadMock).toHaveBeenCalledWith(
      expect.objectContaining({
        version: 1,
        alpha: 1,
        inputRange: [0, 1],
        modelUrl: 'https://storage.googleapis.com/tfjs-models/savedmodel/mobilenet_v1_1.0_224/model.json',
      }),
    );
    expect(document.getElementById('status-modelo')?.className).toBe('status-ready');
  });

  it('faz fallback automático para MobileNet v2 no GCS quando a URL primária falha', async () => {
    const fallbackModel = { classify: vi.fn() };
    mobilenetLoadMock
      .mockRejectedValueOnce(new Error('Failed to fetch primary'))
      .mockResolvedValueOnce(fallbackModel);

    const { carregarModelo } = await import('../js/models.ts');
    const loaded = await carregarModelo('mobilenet');

    expect(loaded).toBe(fallbackModel);
    expect(mobilenetLoadMock).toHaveBeenCalledTimes(2);
    expect(mobilenetLoadMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        version: 2,
        alpha: 1,
        inputRange: [0, 1],
        modelUrl: 'https://storage.googleapis.com/tfjs-models/savedmodel/mobilenet_v2_1.0_224/model.json',
      }),
    );
  });

  it('deduplica chamadas concorrentes ao mesmo modelo sem baixar pesos duas vezes', async () => {
    const fakeModel = { classify: vi.fn() };
    let resolveLoad!: (v: unknown) => void;
    mobilenetLoadMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveLoad = resolve;
        }),
    );

    const { carregarModelo } = await import('../js/models.ts');
    const p1 = carregarModelo('mobilenet');
    const p2 = carregarModelo('mobilenet');
    await vi.waitFor(() => expect(mobilenetLoadMock).toHaveBeenCalledTimes(1));
    resolveLoad(fakeModel);

    const [m1, m2] = await Promise.all([p1, p2]);
    expect(m1).toBe(fakeModel);
    expect(m2).toBe(fakeModel);
    expect(mobilenetLoadMock).toHaveBeenCalledTimes(1);
  });

  it('preserva o modelo anterior ativo, atualiza status para erro e permite retry quando COCO-SSD falha', async () => {
    const mobileModel = { classify: vi.fn() };
    const cocoModel = { detect: vi.fn() };
    mobilenetLoadMock.mockResolvedValueOnce(mobileModel);
    cocoLoadMock
      .mockRejectedValueOnce(new Error('Network offline'))
      .mockRejectedValueOnce(new Error('CPU retry failed'))
      .mockResolvedValueOnce(cocoModel);

    const { carregarModelo, getModelo, getModeloName } = await import('../js/models.ts');
    await carregarModelo('mobilenet');

    await expect(carregarModelo('coco-ssd')).rejects.toThrow();

    // Não deve corromper o modelo já carregado nem travar o nome em coco-ssd sem instância
    expect(getModelo()).toBe(mobileModel);
    expect(getModeloName()).toBe('mobilenet');
    expect(document.getElementById('status-modelo')?.className).toBe('status-error');
    expect(document.getElementById('modelo-progresso')?.classList.contains('hidden')).toBe(true);

    // Retry subsequente deve funcionar normalmente
    const recovered = await carregarModelo('coco-ssd');
    expect(recovered).toBe(cocoModel);
    expect(getModeloName()).toBe('coco-ssd');
  });
});
